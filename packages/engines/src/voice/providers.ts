/**
 * Speech recognition provider adapters. Each provider declares honestly whether audio
 * leaves the device ("cloud") or not ("offline").
 */

export type VoiceLang = "en-IN" | "hi-IN" | "en-US";

export interface SpeechResult {
  transcript: string;
  confidence: number;
  isFinal: boolean;
}

export type ProviderState = "idle" | "starting" | "listening" | "error" | "unsupported";

export interface ProviderError {
  code: "not-allowed" | "no-microphone" | "network" | "unsupported" | "aborted" | "no-speech" | "model-missing" | "unknown";
  message: string;
}

export interface SpeechProvider {
  readonly id: string;
  readonly name: string;
  /** "cloud": audio processed by a remote service (e.g. the browser vendor). "offline": stays on device. */
  readonly processing: "cloud" | "offline";
  isSupported(): boolean;
  start(lang: VoiceLang): Promise<void>;
  stop(): void;
  onResult(fn: (r: SpeechResult) => void): void;
  onError(fn: (e: ProviderError) => void): void;
  onState(fn: (s: ProviderState) => void): void;
}

type SR = {
  lang: string;
  continuous: boolean;
  interimResults: boolean;
  maxAlternatives: number;
  start(): void;
  stop(): void;
  abort(): void;
  onresult: ((e: { resultIndex: number; results: ArrayLike<{ isFinal: boolean; 0: { transcript: string; confidence: number } }> }) => void) | null;
  onerror: ((e: { error: string; message?: string }) => void) | null;
  onend: (() => void) | null;
  onstart: (() => void) | null;
};

function getSR(): (new () => SR) | null {
  if (typeof window === "undefined") return null;
  const w = window as unknown as { SpeechRecognition?: new () => SR; webkitSpeechRecognition?: new () => SR };
  return w.SpeechRecognition ?? w.webkitSpeechRecognition ?? null;
}

/** Browser Web Speech API. In Chrome and Edge audio is sent to the vendor's servers. */
export class WebSpeechProvider implements SpeechProvider {
  readonly id = "web-speech";
  readonly name = "Browser speech recognition";
  readonly processing = "cloud" as const;
  private rec: SR | null = null;
  private wanted = false;
  private resultFns: ((r: SpeechResult) => void)[] = [];
  private errorFns: ((e: ProviderError) => void)[] = [];
  private stateFns: ((s: ProviderState) => void)[] = [];
  /** Sessions in a row that ended almost at once (a real problem, unlike ending after silence). */
  private quickEnds = 0;
  private startedAt = 0;
  private timer: ReturnType<typeof setTimeout> | null = null;

  isSupported() {
    return !!getSR();
  }
  onResult(fn: (r: SpeechResult) => void) {
    this.resultFns.push(fn);
  }
  onError(fn: (e: ProviderError) => void) {
    this.errorFns.push(fn);
  }
  onState(fn: (s: ProviderState) => void) {
    this.stateFns.push(fn);
  }
  private state(s: ProviderState) {
    this.stateFns.forEach((f) => f(s));
  }
  private error(e: ProviderError) {
    this.errorFns.forEach((f) => f(e));
  }

  async start(lang: VoiceLang) {
    const Ctor = getSR();
    if (!Ctor) {
      this.state("unsupported");
      this.error({ code: "unsupported", message: "This browser doesn't offer speech recognition. Try Chrome or Edge, or use the offline engine." });
      return;
    }
    this.stop();
    this.wanted = true;
    this.quickEnds = 0;
    const rec = new Ctor();
    rec.lang = lang;
    rec.continuous = true;
    rec.interimResults = true;
    rec.maxAlternatives = 1;
    rec.onstart = () => {
      this.startedAt = Date.now();
      this.state("listening");
    };
    rec.onresult = (e) => {
      for (let i = e.resultIndex; i < e.results.length; i++) {
        const r = e.results[i]!;
        this.resultFns.forEach((f) => f({ transcript: r[0].transcript, confidence: r[0].confidence, isFinal: r.isFinal }));
      }
    };
    rec.onerror = (e) => {
      const map: Record<string, ProviderError["code"]> = { "not-allowed": "not-allowed", "service-not-allowed": "not-allowed", "audio-capture": "no-microphone", network: "network", aborted: "aborted", "no-speech": "no-speech" };
      const code = map[e.error] ?? "unknown";
      if (code === "no-speech" || code === "aborted") return; // normal pauses
      this.wanted = false;
      this.state("error");
      const messages: Record<string, string> = {
        "not-allowed": "Microphone permission was denied. Allow the microphone in your browser's site settings.",
        "no-microphone": "No microphone was found or it is in use by another app.",
        network: "Speech recognition needs an internet connection in this browser.",
        unknown: `Speech recognition error: ${e.error}`,
      };
      this.error({ code, message: messages[code] ?? messages.unknown! });
    };
    rec.onend = () => {
      // Browsers end sessions after silence; keep listening for as long as the user wants, however
      // quiet the room is. Give up only when sessions keep ending immediately.
      this.quickEnds = Date.now() - this.startedAt < 1500 ? this.quickEnds + 1 : 0;
      if (!this.wanted) return this.state("idle");
      if (this.quickEnds > 20) {
        this.wanted = false;
        this.state("error");
        this.error({ code: "unknown", message: "Speech recognition keeps stopping. Press Start listening to try again." });
        return;
      }
      this.timer = setTimeout(() => {
        if (!this.wanted || this.rec !== rec) return;
        try {
          rec.start();
        } catch {
          /* already starting */
        }
      }, Math.min(this.quickEnds * 250, 3000));
    };
    this.rec = rec;
    this.state("starting");
    try {
      rec.start();
    } catch (err) {
      this.state("error");
      this.error({ code: "unknown", message: (err as Error).message });
    }
  }

  stop() {
    this.wanted = false;
    if (this.timer) clearTimeout(this.timer);
    this.timer = null;
    if (this.rec) {
      this.rec.onend = null;
      try {
        this.rec.abort();
      } catch {}
      this.rec = null;
    }
    this.state("idle");
  }
}

/**
 * Offline recognition with Vosk (WebAssembly). Optional: requires the `vosk-browser`
 * package and a language model under /models/vosk/<lang>/ (see scripts/fetch-vosk-models.mjs).
 * If either is missing, start() reports "model-missing" instead of pretending to work.
 */
export class VoskProvider implements SpeechProvider {
  readonly id = "vosk";
  readonly name = "Offline (Vosk)";
  readonly processing = "offline" as const;
  private resultFns: ((r: SpeechResult) => void)[] = [];
  private errorFns: ((e: ProviderError) => void)[] = [];
  private stateFns: ((s: ProviderState) => void)[] = [];
  private cleanup: (() => void) | null = null;
  /** Changes on every start/stop, so loading that finishes after "stop" never opens the microphone. */
  private run = 0;

  constructor(private modelBaseUrl = "/models/vosk") {}

  isSupported() {
    return typeof window !== "undefined" && typeof WebAssembly !== "undefined" && !!navigator.mediaDevices?.getUserMedia && typeof AudioContext !== "undefined";
  }
  onResult(fn: (r: SpeechResult) => void) {
    this.resultFns.push(fn);
  }
  onError(fn: (e: ProviderError) => void) {
    this.errorFns.push(fn);
  }
  onState(fn: (s: ProviderState) => void) {
    this.stateFns.push(fn);
  }
  private state(s: ProviderState) {
    this.stateFns.forEach((f) => f(s));
  }
  private error(e: ProviderError) {
    this.errorFns.forEach((f) => f(e));
  }

  async start(lang: VoiceLang) {
    this.stop();
    const run = this.run;
    this.state("starting");
    const modelUrl = `${this.modelBaseUrl}/${lang.startsWith("hi") ? "hi" : "en"}/model.tar.gz`;
    const head = await fetch(modelUrl, { method: "HEAD" }).catch(() => null);
    if (run !== this.run) return;
    if (!head?.ok) {
      this.state("error");
      this.error({ code: "model-missing", message: "The offline speech model isn't installed on this server yet." });
      return;
    }
    let vosk: { createModel(url: string): Promise<{ KaldiRecognizer: new (rate: number) => { on(ev: string, fn: (m: { result: { text?: string; partial?: string } }) => void): void; acceptWaveform(b: AudioBuffer): void }; terminate(): void }> };
    try {
      // Optional dependency; resolved only when installed.
      vosk = (await import(/* webpackIgnore: true */ "vosk-browser" as string)) as typeof vosk;
    } catch {
      this.state("error");
      this.error({ code: "model-missing", message: "The offline speech engine (vosk-browser) isn't installed." });
      return;
    }
    try {
      const model = await vosk.createModel(modelUrl);
      if (run !== this.run) return model.terminate();
      const stream = await navigator.mediaDevices.getUserMedia({ audio: { echoCancellation: true, noiseSuppression: true, channelCount: 1 } });
      if (run !== this.run) {
        stream.getTracks().forEach((t) => t.stop());
        return model.terminate();
      }
      const ctx = new AudioContext();
      const rec = new model.KaldiRecognizer(ctx.sampleRate);
      rec.on("result", (m) => m.result.text && this.resultFns.forEach((f) => f({ transcript: m.result.text!, confidence: 0.85, isFinal: true })));
      rec.on("partialresult", (m) => m.result.partial && this.resultFns.forEach((f) => f({ transcript: m.result.partial!, confidence: 0.5, isFinal: false })));
      const src = ctx.createMediaStreamSource(stream);
      // ScriptProcessor is deprecated but universally supported and fine for 16k mono speech.
      const proc = ctx.createScriptProcessor(4096, 1, 1);
      proc.onaudioprocess = (e) => {
        try {
          rec.acceptWaveform(e.inputBuffer);
        } catch {}
      };
      src.connect(proc);
      proc.connect(ctx.destination);
      this.cleanup = () => {
        proc.disconnect();
        src.disconnect();
        stream.getTracks().forEach((t) => t.stop());
        void ctx.close();
        model.terminate();
      };
      this.state("listening");
    } catch (err) {
      this.state("error");
      const name = (err as DOMException)?.name;
      this.error(name === "NotAllowedError" ? { code: "not-allowed", message: "Microphone permission was denied." } : { code: "unknown", message: (err as Error).message });
    }
  }

  stop() {
    this.run++;
    this.cleanup?.();
    this.cleanup = null;
    this.state("idle");
  }
}
