/**
 * Real, permission-free capability checks for the visitor's device.
 * Nothing here requests camera/microphone access and nothing is sent anywhere.
 */
export type CheckState = "ok" | "partial" | "missing";

export interface CheckResult {
  id: string;
  label: string;
  state: CheckState;
  detail: string;
  /** Which features depend on this capability */
  neededFor: string;
}

function getSpeechVoices(timeoutMs = 1500): Promise<SpeechSynthesisVoice[]> {
  return new Promise((resolve) => {
    if (typeof window === "undefined" || !("speechSynthesis" in window)) return resolve([]);
    const synth = window.speechSynthesis;
    const now = synth.getVoices();
    if (now.length) return resolve(now);
    const done = () => {
      synth.removeEventListener("voiceschanged", done);
      resolve(synth.getVoices());
    };
    synth.addEventListener("voiceschanged", done);
    setTimeout(done, timeoutMs);
  });
}

function hasWebGL2(): boolean {
  try {
    const c = document.createElement("canvas");
    return !!c.getContext("webgl2");
  } catch {
    return false;
  }
}

export async function runDeviceCheck(): Promise<CheckResult[]> {
  const results: CheckResult[] = [];
  const nav = navigator as Navigator & { gpu?: unknown };

  // 1. Secure context — browsers only expose the camera on HTTPS or localhost.
  results.push({
    id: "secure",
    label: "Secure connection",
    state: window.isSecureContext ? "ok" : "missing",
    detail: window.isSecureContext
      ? "Camera and microphone can be requested on this page."
      : "This page is not served over HTTPS, so browsers will block the camera.",
    neededFor: "Camera, microphone",
  });

  // 2. Cameras + microphones (no permission prompt; labels stay hidden until permission).
  const hasMediaApi = !!navigator.mediaDevices?.getUserMedia;
  let cams = 0;
  let mics = 0;
  if (hasMediaApi && navigator.mediaDevices.enumerateDevices) {
    try {
      const devices = await navigator.mediaDevices.enumerateDevices();
      cams = devices.filter((d) => d.kind === "videoinput").length;
      mics = devices.filter((d) => d.kind === "audioinput").length;
    } catch {
      /* treated as unknown below */
    }
  }
  results.push({
    id: "camera",
    label: "Camera",
    state: !hasMediaApi ? "missing" : cams > 0 ? "ok" : "partial",
    detail: !hasMediaApi
      ? "This browser does not support camera access."
      : cams > 0
        ? `${cams} camera${cams > 1 ? "s" : ""} detected. Names stay hidden until you grant permission.`
        : "No camera reported yet. Some browsers only list cameras after permission is granted.",
    neededFor: "Eye tracking, blink, face and hand gestures",
  });
  results.push({
    id: "microphone",
    label: "Microphone",
    state: !hasMediaApi ? "missing" : mics > 0 ? "ok" : "partial",
    detail: !hasMediaApi
      ? "This browser does not support microphone access."
      : mics > 0
        ? `${mics} microphone${mics > 1 ? "s" : ""} detected.`
        : "No microphone reported yet. It may appear after permission is granted.",
    neededFor: "Voice commands, voice typing",
  });

  // 3. Speech recognition (browser engine — usually cloud-based, not offline).
  const SR =
    (window as unknown as { SpeechRecognition?: unknown }).SpeechRecognition ??
    (window as unknown as { webkitSpeechRecognition?: unknown }).webkitSpeechRecognition;
  results.push({
    id: "speech-recognition",
    label: "Browser speech recognition",
    state: SR ? "ok" : "partial",
    detail: SR
      ? "Available. In Chrome and Edge, audio is processed by the browser vendor's servers, so it is not offline."
      : "Not available in this browser. An offline voice engine is planned as a fallback.",
    neededFor: "Voice commands",
  });

  // 4. Text-to-speech voices, including Hindi.
  const voices = await getSpeechVoices();
  const hindi = voices.filter((v) => v.lang.toLowerCase().startsWith("hi"));
  results.push({
    id: "tts",
    label: "Text-to-speech",
    state: voices.length === 0 ? "missing" : hindi.length > 0 ? "ok" : "partial",
    detail:
      voices.length === 0
        ? "No speech voices found in this browser."
        : `${voices.length} voice${voices.length > 1 ? "s" : ""} available${
            hindi.length > 0 ? `, including ${hindi.length} Hindi` : ". No Hindi voice installed on this device"
          }.`,
    neededFor: "Read aloud, communication board, eye keyboard",
  });

  // 5. Graphics acceleration for on-device vision models.
  const webgl2 = hasWebGL2();
  results.push({
    id: "webgl",
    label: "Graphics acceleration (WebGL 2)",
    state: webgl2 ? "ok" : "partial",
    detail: webgl2
      ? "Available. Vision models can use your graphics chip."
      : "Not available. Tracking can still run on the processor, but more slowly.",
    neededFor: "Smooth face and hand tracking",
  });

  // 6. Background processing.
  const workers = typeof Worker !== "undefined";
  const offscreen = typeof OffscreenCanvas !== "undefined";
  results.push({
    id: "workers",
    label: "Background processing",
    state: workers && offscreen ? "ok" : workers ? "partial" : "missing",
    detail:
      workers && offscreen
        ? "Web Workers and OffscreenCanvas are supported."
        : workers
          ? "Web Workers supported; OffscreenCanvas missing, so some work stays on the main thread."
          : "Web Workers are not supported.",
    neededFor: "Keeping the page responsive while tracking",
  });

  // 7. Processor.
  const cores = navigator.hardwareConcurrency || 0;
  results.push({
    id: "cpu",
    label: "Processor",
    state: cores >= 4 ? "ok" : cores > 0 ? "partial" : "partial",
    detail:
      cores > 0
        ? `${cores} logical cores reported.${cores < 4 ? " Running several trackers at once may be slow; low-power mode will help." : ""}`
        : "Core count not reported by this browser.",
    neededFor: "Running several trackers together",
  });

  // 8. WebGPU (optional, for on-device AI later).
  results.push({
    id: "webgpu",
    label: "WebGPU (optional)",
    state: nav.gpu ? "ok" : "partial",
    detail: nav.gpu
      ? "Supported. Useful for optional on-device AI features."
      : "Not supported. Only needed for optional on-device AI features.",
    neededFor: "Optional local AI assistant",
  });

  return results;
}
