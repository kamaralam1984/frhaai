import type { FaceLandmarker, FaceLandmarkerResult } from "@mediapipe/tasks-vision";
import { BaseEngine, RateMeter, type EngineError } from "../core";

export interface FaceEngineConfig {
  /** URL of the folder containing MediaPipe's wasm files (served locally — no CDN). */
  wasmBaseUrl: string;
  /** URL of face_landmarker.task (served locally). */
  modelUrl: string;
  /** Video element showing the camera stream. */
  video: HTMLVideoElement;
  /** Preferred delegate; falls back to CPU automatically if GPU init fails. */
  delegate?: "GPU" | "CPU";
  /** Cap on inference rate to save CPU (default 30). */
  maxFps?: number;
  numFaces?: number;
  /**
   * "raf" (default) uses requestAnimationFrame. "timer" uses setTimeout, required in
   * documents that are never rendered. "external": the caller drives processing by calling step()
   * (e.g. from a Web Worker timer, because hidden documents throttle their own timers to ~1 Hz).
   */
  loop?: "raf" | "timer" | "external";
}

export interface Point3 {
  x: number;
  y: number;
  z: number;
}

/** One processed frame. Coordinates are normalised 0..1 in the (unmirrored) video frame. */
export interface FaceFrame {
  timestamp: number;
  faceDetected: boolean;
  landmarks: Point3[];
  /** MediaPipe blendshapes by name, 0..1 (e.g. eyeBlinkLeft, jawOpen, mouthSmileLeft) */
  blendshapes: Record<string, number>;
  /** 4x4 column-major facial transformation matrix (head pose), if available */
  matrix?: number[];
  videoWidth: number;
  videoHeight: number;
}

type FaceExtra = { frame: FaceFrame; presence: boolean };

/**
 * Wraps MediaPipe Face Landmarker. Runs on the main thread with requestAnimationFrame
 * and reports measured FPS and latency.
 * All processing is local; frames never leave the device.
 */
export class FaceEngine extends BaseEngine<FaceEngineConfig, FaceExtra> {
  private landmarker: FaceLandmarker | null = null;
  private delegate: "GPU" | "CPU" = "GPU";
  private rafId: number | null = null;
  private lastVideoTime = -1;
  private lastRun = 0;
  private meter = new RateMeter(1500);
  private present = false;
  private lastStatusEmit = 0;

  constructor() {
    super("face");
  }

  protected override async onInit(config: FaceEngineConfig): Promise<void> {
    const vision = await import("@mediapipe/tasks-vision");
    let fileset;
    try {
      fileset = await vision.FilesetResolver.forVisionTasks(config.wasmBaseUrl);
    } catch (err) {
      throw faceError("WasmLoadFailed", `Could not load the vision runtime (${(err as Error).message}).`);
    }
    const create = (delegate: "GPU" | "CPU") =>
      vision.FaceLandmarker.createFromOptions(fileset, {
        baseOptions: { modelAssetPath: config.modelUrl, delegate },
        runningMode: "VIDEO",
        numFaces: config.numFaces ?? 1,
        outputFaceBlendshapes: true,
        outputFacialTransformationMatrixes: true,
      });
    const preferred = config.delegate ?? "GPU";
    try {
      this.landmarker = await create(preferred);
      this.delegate = preferred;
    } catch (err) {
      if (preferred === "GPU") {
        try {
          this.landmarker = await create("CPU");
          this.delegate = "CPU";
        } catch (err2) {
          throw faceError("ModelLoadFailed", `The face model could not be loaded (${(err2 as Error).message}).`);
        }
      } else {
        throw faceError("ModelLoadFailed", `The face model could not be loaded (${(err as Error).message}).`);
      }
    }
  }

  protected override async onStart(): Promise<void> {
    if (!this.landmarker) throw faceError("NotInitialised", "Face engine is not initialised.");
    this.meter.reset();
    this.lastVideoTime = -1;
    this.schedule();
  }

  protected override async onStop(): Promise<void> {
    this.cancel();
    this.setPresence(false);
  }

  protected override onPause(): void {
    this.cancel();
  }

  protected override onResume(): void {
    this.schedule();
  }

  protected override async onDispose(): Promise<void> {
    this.cancel();
    this.landmarker?.close();
    this.landmarker = null;
  }

  protected override statusDetail() {
    return {
      fps: this.state === "running" ? this.meter.fps : undefined,
      latencyMs: this.state === "running" ? this.meter.latencyMs : undefined,
      detail: { delegate: this.delegate, faceDetected: this.present },
    };
  }

  onFrame(fn: (f: FaceFrame) => void) {
    return this.emitter.on("frame", fn as never);
  }

  onPresence(fn: (present: boolean) => void) {
    return this.emitter.on("presence", fn as never);
  }

  getDelegate() {
    return this.delegate;
  }

  // ---- loop ----
  // requestAnimationFrame is used (not requestVideoFrameCallback) because the inference video
  // may be visually hidden, and some browsers skip video-frame callbacks for hidden elements.
  private timerId: ReturnType<typeof setTimeout> | null = null;

  /** Process the latest video frame now (for loop: "external"). */
  step() {
    if (this.config.loop === "external") this.tick();
  }

  private schedule() {
    if (this.config.loop === "external") return;
    if (this.config.loop === "timer") {
      this.timerId = setTimeout(() => this.tick(), Math.max(5, Math.floor(1000 / (this.config.maxFps ?? 30) / 2)));
    } else {
      this.rafId = requestAnimationFrame(() => this.tick());
    }
  }

  private cancel() {
    if (this.rafId !== null) cancelAnimationFrame(this.rafId);
    if (this.timerId !== null) clearTimeout(this.timerId);
    this.rafId = null;
    this.timerId = null;
  }

  private tick() {
    if (this.state !== "running" || !this.landmarker) return;
    const video = this.config.video;
    const now = performance.now();
    // Screen refreshes and camera frames don't line up: waiting the full interval would skip every other
    // frame whenever one arrives a moment early, and the pointer would stutter.
    const minGap = 700 / (this.config.maxFps ?? 30);

    if (video.readyState >= 2 && video.currentTime !== this.lastVideoTime && now - this.lastRun >= minGap) {
      this.lastVideoTime = video.currentTime;
      this.lastRun = now;
      let result: FaceLandmarkerResult | undefined;
      const t0 = performance.now();
      try {
        result = this.landmarker.detectForVideo(video, now);
      } catch (err) {
        this.fail(faceError("InferenceFailed", (err as Error).message));
        return;
      }
      const dt = performance.now() - t0;
      this.meter.tick(now, dt);
      this.handleResult(result, now, video);
      if (now - this.lastStatusEmit > 500) {
        this.lastStatusEmit = now;
        this.emitStatus();
      }
    }
    this.schedule();
  }

  private handleResult(result: FaceLandmarkerResult, timestamp: number, video: HTMLVideoElement) {
    const lm = result.faceLandmarks?.[0];
    const detected = !!lm && lm.length > 0;
    const blend: Record<string, number> = {};
    for (const c of result.faceBlendshapes?.[0]?.categories ?? []) blend[c.categoryName] = c.score;
    const frame: FaceFrame = {
      timestamp,
      faceDetected: detected,
      landmarks: detected ? lm.map((p) => ({ x: p.x, y: p.y, z: p.z })) : [],
      blendshapes: blend,
      matrix: result.facialTransformationMatrixes?.[0]?.data ? Array.from(result.facialTransformationMatrixes[0].data) : undefined,
      videoWidth: video.videoWidth,
      videoHeight: video.videoHeight,
    };
    this.setPresence(detected);
    this.emitter.emit("frame", frame as never);
  }

  private setPresence(p: boolean) {
    if (p === this.present) return;
    this.present = p;
    this.emitter.emit("presence", p as never);
    this.emitStatus();
  }
}

function faceError(code: string, message: string): EngineError {
  return { code, message, recoverable: true };
}
