import { defineConfig } from "wxt";

export default defineConfig({
  srcDir: ".",
  outDir: ".output",
  manifest: {
    name: "Frha AI — hands-free control",
    short_name: "Frha AI",
    description: "Control any website with your eyes and blinks using your webcam. Processing stays on your device.",
    version: "0.9.2",
    permissions: ["storage", "offscreen", "tabs", "activeTab", "power", "tts", "clipboardWrite"],
    host_permissions: ["<all_urls>"],
    // MediaPipe needs WebAssembly in extension pages.
    content_security_policy: { extension_pages: "script-src 'self' 'wasm-unsafe-eval'; object-src 'self'; connect-src 'self' data: blob:" },
    commands: {
      "emergency-stop": { suggested_key: { default: "Alt+Shift+S" }, description: "Stop all tracking immediately" },
      "toggle-tracking": { suggested_key: { default: "Alt+Shift+E" }, description: "Start or stop eye control" },
    },
    action: { default_title: "Frha AI" },
  },
});
