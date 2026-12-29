// Copies MediaPipe wasm + models into public/ so the extension works fully offline (no CDN).
import { cpSync, existsSync, mkdirSync, readdirSync, realpathSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

const here = dirname(fileURLToPath(import.meta.url));
const root = join(here, "..");
const mp = realpathSync(join(root, "..", "..", "packages", "engines", "node_modules", "@mediapipe", "tasks-vision"));
const wasmOut = join(root, "public", "mediapipe", "wasm");
mkdirSync(wasmOut, { recursive: true });
for (const f of readdirSync(join(mp, "wasm")).filter((n) => n.startsWith("vision_"))) cpSync(join(mp, "wasm", f), join(wasmOut, f));
const modelsSrc = join(root, "..", "web", "public", "models");
const modelsOut = join(root, "public", "models");
mkdirSync(modelsOut, { recursive: true });
for (const f of ["face_landmarker.task", "face_recognition_sface.onnx"]) {
  if (!existsSync(join(modelsSrc, f))) throw new Error(`missing model ${f}`);
  cpSync(join(modelsSrc, f), join(modelsOut, f));
}
console.log("[extension] assets ready");
