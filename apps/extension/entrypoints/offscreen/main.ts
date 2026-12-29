import "../../src/quiet-logs";
import { BlinkEngine } from "@frha/engines/blink";
import { CameraEngine } from "@frha/engines/camera";
import { EyeTrackingEngine, recenter, type CalibrationSample } from "@frha/engines/eye-tracking";
import { FaceEngine } from "@frha/engines/face";
import { FaceMovementEngine } from "@frha/engines/face-movement";
import type { Msg } from "../../src/messages";

/**
 * Offscreen document: runs the camera and vision engines in the background.
 * Only chrome.runtime messaging is available here. Nothing leaves the device.
 */
const video = document.createElement("video");
video.muted = true;
video.playsInline = true;
document.body.append(video);

let camera: CameraEngine | null = null;
let face: FaceEngine | null = null;
let eye: EyeTrackingEngine | null = null;
let blink: BlinkEngine | null = null;
let head: FaceMovementEngine | null = null;
let lastSent = 0;
let measuring: { at: { x: number; y: number }; samples: CalibrationSample[] } | null = null;
let nudges = 0;
const ticker = new Worker(chrome.runtime.getURL("/tick-worker.js"));
ticker.onmessage = () => face?.step();

const send = (m: Msg) => chrome.runtime.sendMessage(m).catch(() => {});

async function start(msg: Extract<Msg, { type: "offscreen:start" }>) {
  const stage = (s: string) => send({ type: "offscreen:status", status: { stage: s } });
  try {
    stage("camera");
    camera ??= new CameraEngine();
    if (camera.getStatus().state === "idle") {
      camera.onStatus((s) => {
        if (s.state === "error") send({ type: "offscreen:status", status: { state: "error", error: s.error?.message } });
      });
      await camera.init({ width: 1280, height: 720, frameRate: 30 });
    }
    if (msg.camera && camera.getActiveDeviceId() !== msg.camera.id) {
      await camera.stop();
      camera.updateConfig({ deviceId: msg.camera.id });
    }
    await camera.start();
    // Without the chosen camera the browser gives another one, and the pointer would be wrong everywhere.
    if (msg.camera && camera.getActiveDeviceId() !== msg.camera.id) {
      await camera.stop();
      throw new Error(`The camera you calibrated with (${msg.camera.label}) isn't connected. Connect it, or calibrate again with another camera.`);
    }
    stage("video");
    video.srcObject = camera.getStream();
    // play() may never resolve in a document that isn't rendered; wait for frame data instead.
    void video.play().catch(() => {});
    await new Promise<void>((resolve, reject) => {
      if (video.readyState >= 2) return resolve();
      const t = setTimeout(() => reject(new Error("The camera stream didn't deliver frames.")), 8000);
      video.addEventListener("loadeddata", () => { clearTimeout(t); resolve(); }, { once: true });
    });
    stage("face-model");

    face ??= new FaceEngine();
    if (face.getStatus().state === "idle") {
      face.onPresence((p) => send({ type: "offscreen:status", status: { facePresent: p } }));
      face.onOwner((owner) => send({ type: "offscreen:status", status: { owner } }));
      face.onStatus((s) => s.fps && send({ type: "offscreen:status", status: { fps: s.fps } }));
      await face.init({ wasmBaseUrl: chrome.runtime.getURL("/mediapipe/wasm"), modelUrl: chrome.runtime.getURL("/models/face_landmarker.task"), video, maxFps: 30, loop: "external", identity: { model: chrome.runtime.getURL("/models/face_recognition_sface.onnx") } });
    }
    stage("face-lock");
    await face.setOwner((msg.settings.ownerOnly && msg.model?.owner) || null);
    await face.start();
    ticker.postMessage("start");
    stage("eye");

    eye ??= new EyeTrackingEngine();
    if (eye.getStatus().state === "idle") {
      eye.onFeatures((f) => measuring?.samples.push({ target: measuring.at, features: f }));
      eye.onGaze((g) => {
        const now = performance.now();
        if (now - lastSent < 30) return; // ~30 Hz to the page
        lastSent = now;
        const m = eye!.getModel();
        send({ type: "offscreen:gaze", ...(m?.place ? { x: g.freeX, y: g.freeY, place: m.place } : { x: g.x, y: g.y }), confidence: g.confidence, screenW: m?.screen.width ?? 1, screenH: m?.screen.height ?? 1 });
      });
      await eye.init({ face, model: msg.model, responsiveness: msg.settings.responsiveness });
    } else {
      eye.setModel(msg.model);
      eye.setResponsiveness(msg.settings.responsiveness);
    }
    await eye.start();

    blink ??= new BlinkEngine();
    if (blink.getStatus().state === "idle") {
      blink.onGesture((g) => {
        if (g.gesture !== "natural-blink") send({ type: "offscreen:gesture", source: "blink", gesture: g.gesture, ago: g.startedAt === undefined ? undefined : g.t - g.startedAt });
      });
      await blink.init({ face });
    }
    await blink.start();

    // Head & face gestures (nod, turn, smile…) — only forwarded; the page decides what they do.
    head ??= new FaceMovementEngine();
    if (head.getStatus().state === "idle") {
      head.onGesture((g) => {
        if (g.gesture !== "face-lost" && g.gesture !== "face-found") send({ type: "offscreen:gesture", source: "head", gesture: g.gesture });
      });
      await head.init({
        face,
        detector: { enabled: { "head-up": true, "head-down": true, "head-left": true, "head-right": true, "tilt-left": true, "tilt-right": true, "mouth-open": true, smile: true } },
      });
    }
    await head.start();
    send({ type: "offscreen:status", status: { state: "running", error: undefined } });
  } catch (err) {
    const e = err as { code?: string; message?: string };
    const msgText = e.code === "PermissionDenied" ? "Camera permission is needed. Open Calibrate and allow the camera." : (e.message ?? "Could not start the camera.");
    send({ type: "offscreen:status", status: { state: "error", error: msgText } });
  }
}

async function stop() {
  ticker.postMessage("stop");
  await head?.stop();
  await blink?.stop();
  await eye?.stop();
  await face?.stop();
  await camera?.stop();
  video.srcObject = null;
}

/** The person looks at one point for a moment; shift the pointer to match. */
async function fixCentre(at?: { x: number; y: number }): Promise<{ ok: boolean; message: string }> {
  const model = eye?.getModel();
  if (!eye || !model || eye.getStatus().state !== "running") return { ok: false, message: "Start eye control first." };
  measuring = { at: at ?? { x: model.screen.width / 2, y: model.screen.height / 2 }, samples: [] };
  await new Promise((r) => setTimeout(r, 1300));
  const { samples } = measuring;
  measuring = null;
  try {
    const next = recenter(model, samples);
    eye.setModel(next);
    void send({ type: "calibration:update", model: next });
    return { ok: true, message: "Pointer re-centred · ठीक हो गया" };
  } catch (err) {
    return { ok: false, message: (err as Error).message };
  }
}

chrome.runtime.onMessage.addListener((msg: Msg, _sender, reply) => {
  if (msg.type === "content:recenter") {
    void fixCentre(msg.at).then(reply);
    return true;
  }
  if (msg.type === "content:confirmed") {
    const model = eye?.nudge(msg.dx, msg.dy);
    if (model && ++nudges % 5 === 0) void send({ type: "calibration:update", model });
  }
  if (msg.type === "offscreen:start") void start(msg);
  if (msg.type === "offscreen:stop") void stop();
  if (msg.type === "offscreen:settings") {
    eye?.setResponsiveness(msg.settings.responsiveness);
    // Settings change often (sliders); touching the lock each time would make the person prove who they are again.
    const owner = (msg.settings.ownerOnly && eye?.getModel()?.owner) || null;
    if (face && !!owner !== (face.getStatus().detail?.owner !== "off")) face.setOwner(owner).catch((err) => send({ type: "offscreen:status", status: { state: "error", error: (err as Error).message } }));
  }
});

// Tell the service worker we are listening.
void send({ type: "offscreen:ready" });
