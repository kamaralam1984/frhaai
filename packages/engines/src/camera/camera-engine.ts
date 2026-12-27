import { BaseEngine, type EngineError } from "../core";

export interface CameraConfig {
  /** Preferred device; falls back to the default camera if it disappears. */
  deviceId?: string;
  width?: number;
  height?: number;
  frameRate?: number;
  facingMode?: "user" | "environment";
  /**
   * getUserMedia can hang forever when the OS hasn't granted the browser camera access
   * (e.g. macOS waiting on a system prompt) or another app holds the camera. Fail after this long.
   */
  timeoutMs?: number;
}

class CameraTimeout extends Error {
  constructor() {
    super("The camera did not respond.");
    this.name = "CameraTimeout";
  }
}

function withTimeout(p: Promise<MediaStream>, ms: number): Promise<MediaStream> {
  return new Promise<MediaStream>((resolve, reject) => {
    let timedOut = false;
    const t = setTimeout(() => {
      timedOut = true;
      reject(new CameraTimeout());
    }, ms);
    p.then(
      (stream) => {
        clearTimeout(t);
        // Arrived after we gave up: release it so the camera light turns off.
        if (timedOut) stream.getTracks().forEach((tr) => tr.stop());
        else resolve(stream);
      },
      (e) => {
        clearTimeout(t);
        if (!timedOut) reject(e);
      },
    );
  });
}

export interface CameraDevice {
  deviceId: string;
  label: string;
}

type CameraExtra = {
  devices: CameraDevice[];
  stream: MediaStream | null;
};

/**
 * Production camera service.
 * - Requests permission only when start() is called (never on init).
 * - Maps browser errors to clear, user-facing messages.
 * - Detects disconnection (track "ended") and device list changes.
 * - Always releases tracks on stop/dispose.
 * Video frames stay in the browser; nothing is uploaded.
 */
export class CameraEngine extends BaseEngine<CameraConfig, CameraExtra> {
  private stream: MediaStream | null = null;
  private devices: CameraDevice[] = [];
  private activeDeviceId?: string;
  private onDeviceChange = () => void this.refreshDevices();

  constructor() {
    super("camera");
  }

  protected override async onInit(): Promise<void> {
    if (typeof navigator === "undefined" || !navigator.mediaDevices?.getUserMedia) {
      throw cameraError("Unsupported", "This browser does not support camera access.", false);
    }
    if (typeof window !== "undefined" && !window.isSecureContext) {
      throw cameraError("InsecureContext", "The camera only works on HTTPS or localhost.", false);
    }
    navigator.mediaDevices.addEventListener?.("devicechange", this.onDeviceChange);
    await this.refreshDevices();
  }

  protected override async onStart(): Promise<void> {
    const { deviceId, width = 1280, height = 720, frameRate = 30, facingMode = "user" } = this.config;
    const video: MediaTrackConstraints = {
      width: { ideal: width },
      height: { ideal: height },
      frameRate: { ideal: frameRate },
      ...(deviceId ? { deviceId: { exact: deviceId } } : { facingMode }),
    };
    try {
      this.stream = await withTimeout(navigator.mediaDevices.getUserMedia({ video, audio: false }), this.config.timeoutMs ?? 15000);
    } catch (err) {
      // A remembered device may have been unplugged — retry with the default camera once.
      if (deviceId && (err as DOMException)?.name === "OverconstrainedError") {
        this.config = { ...this.config, deviceId: undefined };
        this.stream = await navigator.mediaDevices.getUserMedia({ video: { facingMode }, audio: false }).catch((e) => {
          throw mapGetUserMediaError(e);
        });
      } else {
        throw mapGetUserMediaError(err);
      }
    }
    const track = this.stream.getVideoTracks()[0];
    this.activeDeviceId = track?.getSettings().deviceId;
    track?.addEventListener("ended", this.handleEnded);
    // Labels become available after permission is granted.
    await this.refreshDevices();
    this.emitter.emit("stream", this.stream);
  }

  protected override async onStop(): Promise<void> {
    this.releaseStream();
  }

  protected override onPause(): void {
    this.stream?.getVideoTracks().forEach((t) => (t.enabled = false));
  }

  protected override onResume(): void {
    this.stream?.getVideoTracks().forEach((t) => (t.enabled = true));
  }

  protected override async onDispose(): Promise<void> {
    this.releaseStream();
    navigator.mediaDevices?.removeEventListener?.("devicechange", this.onDeviceChange);
  }

  protected override statusDetail() {
    const s = this.stream?.getVideoTracks()[0]?.getSettings();
    return s
      ? { detail: { width: s.width ?? 0, height: s.height ?? 0, frameRate: Math.round(s.frameRate ?? 0), device: this.labelFor(s.deviceId) } }
      : {};
  }

  /** Switch to another camera while running. */
  async selectDevice(deviceId: string): Promise<void> {
    this.config = { ...this.config, deviceId };
    if (this.state === "running" || this.state === "paused") {
      this.releaseStream();
      this.state = "ready";
      await this.start();
    }
  }

  getStream(): MediaStream | null {
    return this.stream;
  }

  getDevices(): CameraDevice[] {
    return this.devices;
  }

  getActiveDeviceId(): string | undefined {
    return this.activeDeviceId;
  }

  onDevices(fn: (d: CameraDevice[]) => void) {
    return this.emitter.on("devices", fn as never);
  }

  onStream(fn: (s: MediaStream | null) => void) {
    return this.emitter.on("stream", fn as never);
  }

  private handleEnded = () => {
    // Camera unplugged, taken by another app, or permission revoked mid-session.
    this.releaseStream();
    this.fail(cameraError("Disconnected", "The camera was disconnected or is being used by another app.", true));
  };

  private releaseStream() {
    if (!this.stream) return;
    for (const t of this.stream.getTracks()) {
      t.removeEventListener("ended", this.handleEnded);
      t.stop();
    }
    this.stream = null;
    this.activeDeviceId = undefined;
    this.emitter.emit("stream", null);
  }

  private async refreshDevices() {
    try {
      const all = await navigator.mediaDevices.enumerateDevices();
      this.devices = all
        .filter((d) => d.kind === "videoinput")
        .map((d, i) => ({ deviceId: d.deviceId, label: d.label || `Camera ${i + 1}` }));
      this.emitter.emit("devices", this.devices);
    } catch {
      /* enumeration can fail in some privacy modes; selection simply isn't offered */
    }
  }

  private labelFor(id?: string) {
    return this.devices.find((d) => d.deviceId === id)?.label ?? "Camera";
  }
}

function cameraError(code: string, message: string, recoverable: boolean): EngineError {
  return { code, message, recoverable };
}

export function mapGetUserMediaError(err: unknown): EngineError {
  const name = (err as DOMException)?.name;
  switch (name) {
    case "NotAllowedError":
    case "SecurityError":
      return cameraError(
        "PermissionDenied",
        "Camera permission was denied. Allow camera access in your browser's site settings, then try again.",
        true,
      );
    case "NotFoundError":
    case "DevicesNotFoundError":
      return cameraError("NoCamera", "No camera was found. Connect a webcam and try again.", true);
    case "NotReadableError":
    case "TrackStartError":
      return cameraError("CameraBusy", "The camera is in use by another app or could not be started. Close other apps using it and try again.", true);
    case "OverconstrainedError":
      return cameraError("Overconstrained", "The selected camera doesn't support the requested settings.", true);
    case "CameraTimeout":
      return cameraError(
        "CameraTimeout",
        "The camera didn't respond. Your computer may not have given this browser camera access yet, or another app is using the camera.",
        true,
      );
    case "AbortError":
      return cameraError("Aborted", "Starting the camera was interrupted. Please try again.", true);
    default:
      return cameraError(name || "CameraError", (err as Error)?.message || "The camera could not be started.", true);
  }
}
