// Copies MediaPipe's WebAssembly runtime into public/ so it is served from our own origin (no CDN).
import { cpSync, existsSync, mkdirSync, readdirSync, realpathSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

const here = dirname(fileURLToPath(import.meta.url));
// The package has an "exports" map without package.json, so resolve via the workspace symlink.
const pkgDir = realpathSync(join(here, "..", "..", "..", "packages", "engines", "node_modules", "@mediapipe", "tasks-vision"));
const src = join(pkgDir, "wasm");
const dest = join(here, "..", "public", "mediapipe", "wasm");
if (!existsSync(src)) {
  console.error("[copy-mediapipe] wasm folder not found at", src);
  process.exit(1);
}
mkdirSync(dest, { recursive: true });
// Only the vision runtime is needed (mask_tracker files are for an unrelated task).
for (const f of readdirSync(src).filter((n) => n.startsWith("vision_"))) cpSync(join(src, f), join(dest, f));
console.log("[copy-mediapipe] copied", readdirSync(dest).length, "files to public/mediapipe/wasm");
