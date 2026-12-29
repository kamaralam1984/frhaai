import "../../src/quiet-logs";
import "../../src/ui.css";
import { CameraEngine } from "@frha/engines/camera";
import { EyeTrackingEngine, evaluate, fitCalibration, thirteenPointGrid, validationPoints, viewportPlace, type CalibrationSample, type GazeFeatures } from "@frha/engines/eye-tracking";
import { FaceEngine } from "@frha/engines/face";
import type { Msg } from "../../src/messages";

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
let collecting: { target: { x: number; y: number }; buf: CalibrationSample[]; headMove?: boolean } | null = null;

eye.onFeatures((f: GazeFeatures) => collecting?.buf.push({ target: collecting.target, features: f, ...(collecting.headMove ? { headMove: true } : {}) }));
face.onPresence((p) => {
  $("face").textContent = p ? "Detected" : "Not detected";
  $("face").className = `badge ${p ? "on" : "err"}`;
});

$("start").onclick = async () => {
  try {
    $("cam").textContent = "Starting…";
    await camera.init({ width: 1280, height: 720 });
    await camera.start();
    video.srcObject = camera.getStream();
    await video.play();
    // Calibrating again reuses the loaded model instead of loading another copy.
    if (face.getStatus().state === "idle") await face.init({ wasmBaseUrl: chrome.runtime.getURL("/mediapipe/wasm"), modelUrl: chrome.runtime.getURL("/models/face_landmarker.task"), video, identity: { model: chrome.runtime.getURL("/models/face_recognition_sface.onnx") } });
    await face.start();
    await eye.init({ face, model: null });
    await eye.start();
    $("cam").textContent = "On";
    $("cam").className = "badge on";
    $("start").hidden = true;
    showStart(true);
  } catch (err) {
    $("cam").textContent = "Error";
    $("cam").className = "badge err";
    $("result").textContent = (err as Error).message;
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

async function calibrate(onlyMe: boolean) {
  $("intro").hidden = true;
  $("stage").hidden = false;
  const W = innerWidth, H = innerHeight;
  try {
    if (onlyMe) {
      $("step").textContent = "Preparing…";
      await face.learnFace();
    }
    const calib = await collect(thirteenPointGrid(W, H), "Calibrating");
    const middle = [{ x: Math.round(W / 2), y: Math.round(H / 2) }];
    calib.push(...(await collect(middle, "Keep looking at the dot and slowly turn your head left, right, up and down. If you can't, just keep looking.", true)));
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
    await chrome.storage.local.set({ model });
    await chrome.runtime.sendMessage({ type: "calibration:saved" } satisfies Msg).catch(() => {});
    $("result").textContent = `Saved. Accuracy: ${validation.rating} (average error ${validation.meanErrorPx}px, ${validation.errorPctDiag}% of screen). ${onlyMe ? "🔒 Only your face can control now. " : ""}Close this tab and press Start in the Frha AI popup.`;
  } catch (err) {
    $("result").textContent = `Calibration didn't finish: ${(err as Error).message}`;
  } finally {
    $("stage").hidden = true;
    $("intro").hidden = false;
    face.learnedFace(); // forget looks from an unfinished run
    await eye.stop();
    await face.stop();
    await camera.stop();
    $("cam").textContent = "Off";
    $("cam").className = "badge";
    $("start").hidden = false;
    showStart(false);
  }
}

addEventListener("keydown", (e) => {
  if (e.key === "Escape") location.reload();
});
