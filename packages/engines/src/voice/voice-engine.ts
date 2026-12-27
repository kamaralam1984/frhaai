import { BaseEngine, eventId, type EngineError } from "../core";
import { decide, matchIntent, type IntentMatch } from "./commands";
import type { ProviderError, ProviderState, SpeechProvider, VoiceLang } from "./providers";

export interface VoiceEngineConfig {
  provider: SpeechProvider;
  lang: VoiceLang;
  /** Matches below this confidence ask for confirmation (default 0.75) */
  threshold?: number;
  /** How long a "did you mean …?" question waits for yes/no */
  confirmTimeoutMs?: number;
}

export interface VoiceTranscript {
  text: string;
  isFinal: boolean;
  confidence: number;
}

export interface VoiceCommand {
  match: IntentMatch;
  decision: "execute" | "confirm" | "ignore" | "confirmed" | "cancelled" | "expired";
  transcript: string;
}

type Extra = { transcript: VoiceTranscript; command: VoiceCommand; listening: ProviderState };

/**
 * Listens through a provider, matches Hindi/English commands, and asks before acting on
 * uncertain or sensitive commands. "Stop" is always executed immediately.
 */
export class VoiceEngine extends BaseEngine<VoiceEngineConfig, Extra> {
  private pending: { match: IntentMatch; transcript: string; until: number } | null = null;
  private providerState: ProviderState = "idle";
  private wired = new WeakSet<SpeechProvider>();

  constructor() {
    super("voice");
  }

  protected override async onInit(c: VoiceEngineConfig) {
    this.wire(c.provider);
  }

  protected override async onStart() {
    const p = this.config.provider;
    if (!p.isSupported()) throw voiceError("unsupported", "Speech recognition isn't available in this browser. Try Chrome or Edge, or the offline engine.");
    await p.start(this.config.lang);
  }

  protected override async onStop() {
    this.config.provider.stop();
    this.pending = null;
  }

  protected override onPause() {
    this.config.provider.stop();
  }

  protected override onResume() {
    void this.config.provider.start(this.config.lang);
  }

  protected override async onDispose() {
    this.config.provider.stop();
  }

  protected override statusDetail() {
    return {
      detail: {
        provider: this.config?.provider.name ?? "",
        processing: this.config?.provider.processing ?? "",
        lang: this.config?.lang ?? "",
        listening: this.providerState,
        awaitingConfirmation: !!this.pending,
      },
    };
  }

  async setProvider(p: SpeechProvider) {
    const wasRunning = this.state === "running";
    this.config.provider.stop();
    this.config = { ...this.config, provider: p };
    this.wire(p);
    if (wasRunning) await p.start(this.config.lang);
    this.emitStatus();
  }

  async setLang(lang: VoiceLang) {
    this.config = { ...this.config, lang };
    if (this.state === "running") await this.config.provider.start(lang);
    this.emitStatus();
  }

  onTranscript(fn: (t: VoiceTranscript) => void) {
    return this.emitter.on("transcript", fn as never);
  }

  onCommand(fn: (c: VoiceCommand) => void) {
    return this.emitter.on("command", fn as never);
  }

  /** Feed text directly (used by tests and the "type a command" fallback). */
  handleText(text: string, confidence = 1) {
    this.onFinal(text, confidence);
  }

  private wire(p: SpeechProvider) {
    if (this.wired.has(p)) return;
    this.wired.add(p);
    p.onState((s) => {
      if (p !== this.config?.provider) return;
      this.providerState = s;
      this.emitter.emit("listening", s as never);
      this.emitStatus();
    });
    p.onError((e: ProviderError) => {
      if (p !== this.config?.provider) return;
      this.fail(voiceError(e.code, e.message));
    });
    p.onResult((r) => {
      if (p !== this.config?.provider || this.state !== "running") return;
      this.emitter.emit("transcript", { text: r.transcript, isFinal: r.isFinal, confidence: r.confidence } as never);
      if (r.isFinal) this.onFinal(r.transcript, r.confidence);
    });
  }

  private onFinal(text: string, confidence: number) {
    const now = Date.now();
    const m = matchIntent(text, confidence);
    if (this.pending && now > this.pending.until) {
      this.emitter.emit("command", { match: this.pending.match, decision: "expired", transcript: this.pending.transcript } as never);
      this.pending = null;
    }
    if (this.pending && m && (m.intent === "yes" || m.intent === "no")) {
      const p = this.pending;
      this.pending = null;
      if (m.intent === "yes") {
        this.emitter.emit("command", { match: p.match, decision: "confirmed", transcript: p.transcript } as never);
        this.fire(p.match);
      } else {
        this.emitter.emit("command", { match: p.match, decision: "cancelled", transcript: p.transcript } as never);
      }
      return;
    }
    const d = decide(m, this.config.threshold ?? 0.75);
    if (!m || m.intent === "yes" || m.intent === "no") return;
    this.emitter.emit("command", { match: m, decision: d, transcript: text } as never);
    if (d === "execute") this.fire(m);
    else if (d === "confirm") this.pending = { match: m, transcript: text, until: now + (this.config.confirmTimeoutMs ?? 6000) };
    this.emitStatus();
  }

  private fire(m: IntentMatch) {
    this.emitter.emit("event", {
      id: eventId(),
      source: "voice",
      action: m.intent,
      confidence: m.confidence,
      timestamp: performance.now(),
      metadata: { phrase: m.phrase, query: m.query, lang: this.config.lang, processing: this.config.provider.processing },
    } as never);
  }
}

function voiceError(code: string, message: string): EngineError {
  return { code, message, recoverable: true };
}
