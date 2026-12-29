import "../../src/quiet-logs";
import "../../src/ui.css";
import { CameraEngine } from "@frha/engines/camera";
import { EyeTrackingEngine, evaluate, fitCalibration, thirteenPointGrid, validationPoints, viewportPlace, type CalibrationModel, type CalibrationSample, type GazeFeatures } from "@frha/engines/eye-tracking";
import { FaceEngine } from "@frha/engines/face";
import { getCamera, getModel, type CameraChoice, type ExtStatus, type Msg } from "../../src/messages";

/**
 * Visible extension page: grants camera permission to the extension (so the offscreen
 * document can use it later) and runs a 13-point calibration with held-out validation.
 */
const $ = <T extends HTMLElement>(id: string) => document.getElementById(id) as T;
const video = document.createElement("video");
video.muted = true;
video.playsInline = true;
const camera = new CameraEngine();
const face = new FaceEngine();
const eye = new EyeTrackingEngine();
video.style.cssText = "width:100%;height:100%;object-fit:contain;transform:scaleX(-1)"; // like a mirror
$("view").append(video);

/** The camera in use, by name, or none if the browser doesn't say. */
function chosen(): CameraChoice | undefined {
  const id = camera.getActiveDeviceId();
  return id ? { id, label: camera.getDevices().find((d) => d.deviceId === id)?.label ?? "Camera" } : undefined;
}

const pick = $<HTMLSelectElement>("pick");
function listCameras() {
  pick.replaceChildren(...camera.getDevices().map((d) => new Option(d.label, d.deviceId)));
  pick.value = camera.getActiveDeviceId() ?? "";
}
camera.onDevices(listCameras); // also when one is plugged in or out
camera.onStatus((s) => {
  if (s.state === "error" && s.error) showError(s.error.message);
});
pick.onchange = async () => {
  showStart(false);
  try {
    await camera.selectDevice(pick.value);
    await showCamera();
    showStart(true);
  } catch (err) {
    showError((err as Error).message);
  }
};

async function showCamera() {
  video.srcObject = camera.getStream();
  await video.play();
  listCameras();
  $("cam").textContent = "On";
  $("cam").className = "badge on";
  $("result").textContent = "";
}

function showError(message: string) {
  $("cam").textContent = "Error";
  $("cam").className = "badge err";
  $("result").textContent = message;
  showStart(false);
  $("start").hidden = false;
}

let collecting: { target: { x: number; y: number }; buf: CalibrationSample[]; headMove?: boolean } | null = null;

eye.onFeatures((f: GazeFeatures) => collecting?.buf.push({ target: collecting.target, features: f, ...(collecting.headMove ? { headMove: true } : {}) }));
face.onPresence((p) => {
  $("face").textContent = p ? "Detected" : "Not detected";
  $("face").className = `badge ${p ? "on" : "err"}`;
});

$("start").onclick = async () => {
  showDone(false);
  try {
    $("cam").textContent = "Starting…";
    if (camera.getStatus().state === "idle") await camera.init({ width: 1280, height: 720, deviceId: (await getCamera())?.id });
    await camera.start();
    for (const id of ["view", "pickrow", "pickhint"]) $(id).hidden = false;
    await showCamera();
    // Calibrating again reuses the loaded model instead of loading another copy.
    if (face.getStatus().state === "idle") await face.init({ wasmBaseUrl: chrome.runtime.getURL("/mediapipe/wasm"), modelUrl: chrome.runtime.getURL("/models/face_landmarker.task"), video, identity: { model: chrome.runtime.getURL("/models/face_recognition_sface.onnx") } });
    await face.start();
    if (eye.getStatus().state === "idle") await eye.init({ face, model: null });
    await eye.start();
    $("start").hidden = true;
    showStart(true);
  } catch (err) {
    showError((err as Error).message);
  }
};

const wait = (ms: number) => new Promise((r) => setTimeout(r, ms));

async function collect(points: { x: number; y: number }[], label: string, headMove = false) {
  const out: CalibrationSample[] = [];
  const dot = $("dot");
  for (let i = 0; i < points.length; i++) {
    const p = points[i]!;
    $("step").textContent = headMove ? label : `${label}: point ${i + 1} of ${points.length}`;
    dot.style.left = `${p.x}px`;
    dot.style.top = `${p.y}px`;
    dot.style.transform = "scale(1)";
    await wait(650);
    const c = { target: p, buf: [] as CalibrationSample[], headMove };
    collecting = c;
    dot.style.transform = "scale(0.5)";
    const began = performance.now();
    await wait(headMove ? 6000 : 1100);
    // Blinks or a slow camera: wait a little longer for enough usable frames.
    while (c.buf.filter((s) => s.features.blink < 0.5).length < 12 && performance.now() - began < 3000) await wait(100);
    out.push(...c.buf);
    collecting = null;
  }
  return out;
}

function showStart(on: boolean) {
  for (const id of ["go", "goany", "why"]) $(id).hidden = !on;
}
$("go").onclick = () => void calibrate(true);
$("goany").onclick = () => void calibrate(false);

/** The finished screen instead of the camera's (which is off again and would look like nothing happened). */
function showDone(on: boolean) {
  $("done").hidden = !on;
  for (const id of ["how", "camcard", "start"]) $(id).hidden = on;
}
$("again").onclick = () => $("start").click();
$("startnow").onclick = async () => {
  $("result").textContent = "Starting…";
  const s = (await chrome.runtime.sendMessage({ type: "popup:start" } satisfies Msg)) as ExtStatus;
  $("result").textContent = s.state === "error" ? (s.error ?? "Could not start.") : "Started. Now open any website: the pointer appears there, not on this page. · अब कोई भी वेबसाइट खोलें।";
};

async function save(model: CalibrationModel, used: CameraChoice | undefined) {
  await chrome.storage.local.set({ model, ...(used ? { camera: used } : {}) });
  await chrome.runtime.sendMessage({ type: "calibration:saved" } satisfies Msg).catch(() => {});
}

/** Say how it went, and keep an earlier calibration that was clearly better than a poor new one. */
async function finish(model: CalibrationModel, used: CameraChoice | undefined, fps: number) {
  const q = model.validation!;
  const old = await getModel();
  const oldQ = old?.validation;
  const same = !!old && (await getCamera())?.id === used?.id && !!old.owner === !!model.owner && old.screen.width === model.screen.width;
  const keep = q.rating === "poor" && same && !!oldQ && oldQ.meanErrorPx < q.meanErrorPx * 0.8;
  if (!keep) await save(model, used);
  $("donetitle").textContent = keep ? "Your earlier calibration was better, so it is kept" : q.rating === "poor" ? "⚠️ Saved, but not accurate yet" : "✅ Calibration saved · हो गया";
  $("donetext").textContent = `${keep ? `This time the pointer missed by ${q.meanErrorPx} px on average, earlier by ${oldQ!.meanErrorPx} px.` : `Accuracy: ${q.rating}. The pointer misses by ${q.meanErrorPx} px on average.`} ${model.owner ? "🔒 Only your face can control. " : ""}To click: look at a button, then close both eyes twice.`;
  const tips: string[] = [];
  if (fps < 15) tips.push(`The camera gave only ${Math.round(fps)} pictures a second because the computer is busy. Close other heavy programs and tabs first.`);
  if (q.rating === "poor") {
    tips.push("Light on your face from the front, no bright window behind you. · रोशनी सामने से हो।");
    tips.push("Sit 50–70 cm from the screen, and look at each dot until it has shrunk and moved on. · हर बिंदु को छोटा होने तक देखें।");
    tips.push("Without glasses reflections if you can; tilt the lamp or the screen a little.");
  }
  $("tips").replaceChildren(...tips.map((t) => Object.assign(document.createElement("li"), { textContent: t })));
  $("usenew").hidden = !keep;
  $("usenew").onclick = async () => {
    await save(model, used);
    $("usenew").hidden = true;
    $("result").textContent = "The new calibration is used now.";
  };
}

async function calibrate(onlyMe: boolean) {
  let ok = false;
  $("intro").hidden = true;
  $("stage").hidden = false;
  const W = innerWidth, H = innerHeight;
  try {
    if (onlyMe) {
      $("step").textContent = "Preparing…";
      await face.learnFace();
    }
    let frames = 0;
    const began = performance.now();
    const off = face.onFrame(() => frames++);
    const calib = await collect(thirteenPointGrid(W, H), "Calibrating");
    const middle = [{ x: Math.round(W / 2), y: Math.round(H / 2) }];
    calib.push(...(await collect(middle, "Keep looking at the dot and slowly turn your head left, right, up and down. If you can't, just keep looking.", true)));
    off();
    const fps = (frames * 1000) / (performance.now() - began);
    const screen = { width: W, height: H, dpr: devicePixelRatio };
    const measured = fitCalibration(calib, screen);
    const val = await collect(validationPoints(W, H), "Checking accuracy");
    if (innerWidth !== W || innerHeight !== H) throw new Error("The window size changed. Keep it the same while calibrating.");
    const validation = evaluate(measured, val);
    // Measured on dots it had not seen; now learn from those too, so the pointer knows more places.
    const model = fitCalibration([...calib, ...val], screen);
    model.validation = validation;
    model.place = viewportPlace(await chrome.tabs.getZoom());
    if (onlyMe) {
      const owner = face.learnedFace();
      if (!owner) throw new Error("Your face couldn't be recognised clearly. Sit alone in front of the camera in good light and try again.");
      model.owner = owner;
    }
    await finish(model, chosen(), fps);
    ok = true;
  } catch (err) {
    $("result").textContent = `Calibration didn't finish: ${(err as Error).message}`;
  } finally {
    $("stage").hidden = true;
    $("intro").hidden = false;
    face.learnedFace(); // forget looks from an unfinished run
    await eye.stop();
    await face.stop();
    await camera.stop();
    for (const id of ["view", "pickrow", "pickhint"]) $(id).hidden = true;
    $("cam").textContent = "Off";
    $("cam").className = "badge";
    $("face").textContent = "—";
    $("face").className = "badge";
    showStart(false);
    showDone(ok);
  }
}

addEventListener("keydown", (e) => {
  if (e.key === "Escape") location.reload();
});
