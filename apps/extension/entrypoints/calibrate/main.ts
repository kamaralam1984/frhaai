import "../../src/quiet-logs";
import "../../src/ui.css";
import { CameraEngine } from "@frha/engines/camera";
import { EyeTrackingEngine, evaluate, fitCalibration, ninePointGrid, validationPoints, type CalibrationSample, type GazeFeatures } from "@frha/engines/eye-tracking";
import { FaceEngine } from "@frha/engines/face";
import type { Msg } from "../../src/messages";

/**
 * Visible extension page: grants camera permission to the extension (so the offscreen
 * document can use it later) and runs a 9-point calibration with held-out validation.
 */
const $ = <T extends HTMLElement>(id: string) => document.getElementById(id) as T;
const video = document.createElement("video");
video.muted = true;
video.playsInline = true;
const camera = new CameraEngine();
const face = new FaceEngine();
const eye = new EyeTrackingEngine();
let collecting: { target: { x: number; y: number }; buf: CalibrationSample[] } | null = null;

eye.onFeatures((f: GazeFeatures) => collecting?.buf.push({ target: collecting.target, features: f }));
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
    if (face.getStatus().state === "idle") await face.init({ wasmBaseUrl: chrome.runtime.getURL("/mediapipe/wasm"), modelUrl: chrome.runtime.getURL("/models/face_landmarker.task"), video });
    await face.start();
    await eye.init({ face, model: null });
    await eye.start();
    $("cam").textContent = "On";
    $("cam").className = "badge on";
    $("start").hidden = true;
    $("go").hidden = false;
  } catch (err) {
    $("cam").textContent = "Error";
    $("cam").className = "badge err";
    $("result").textContent = (err as Error).message;
  }
};

const wait = (ms: number) => new Promise((r) => setTimeout(r, ms));

async function collect(points: { x: number; y: number }[], label: string) {
  const out: CalibrationSample[] = [];
  const dot = $("dot");
  for (let i = 0; i < points.length; i++) {
    const p = points[i]!;
    $("step").textContent = `${label}: point ${i + 1} of ${points.length}`;
    dot.style.left = `${p.x}px`;
    dot.style.top = `${p.y}px`;
    dot.style.transform = "scale(1)";
    await wait(650);
    collecting = { target: p, buf: [] };
    dot.style.transform = "scale(0.5)";
    await wait(1100);
    out.push(...collecting.buf);
    collecting = null;
  }
  return out;
}

$("go").onclick = async () => {
  $("intro").hidden = true;
  $("stage").hidden = false;
  const W = innerWidth, H = innerHeight;
  try {
    const calib = await collect(ninePointGrid(W, H), "Calibrating");
    const model = fitCalibration(calib, { width: W, height: H, dpr: devicePixelRatio });
    const val = await collect(validationPoints(W, H), "Checking accuracy");
    if (innerWidth !== W || innerHeight !== H) throw new Error("The window size changed. Keep it the same while calibrating.");
    model.validation = evaluate(model, val);
    await chrome.storage.local.set({ model });
    await chrome.runtime.sendMessage({ type: "calibration:saved" } satisfies Msg).catch(() => {});
    $("result").textContent = `Saved. Accuracy: ${model.validation.rating} (average error ${model.validation.meanErrorPx}px, ${model.validation.errorPctDiag}% of screen). Close this tab and press Start in the Frha AI popup.`;
  } catch (err) {
    $("result").textContent = `Calibration didn't finish: ${(err as Error).message}`;
  } finally {
    $("stage").hidden = true;
    $("intro").hidden = false;
    $("go").textContent = "Calibrate again";
    await eye.stop();
    await face.stop();
    await camera.stop();
    $("cam").textContent = "Off";
    $("cam").className = "badge";
    $("start").hidden = false;
    $("go").hidden = true;
  }
};

addEventListener("keydown", (e) => {
  if (e.key === "Escape") location.reload();
});
