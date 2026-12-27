import { Emitter } from "./emitter";
import type { EngineError, EngineId, EngineState, EngineStatus, InteractionEvent } from "./types";

export interface EngineEvents {
  status: EngineStatus;
  event: InteractionEvent;
}

/**
 * Shared lifecycle for every engine: init → start → pause/resume → stop → dispose.
 * Subclasses implement the protected hooks; this class owns state transitions and status reporting.
 */
export abstract class BaseEngine<TConfig extends object, TExtra extends Record<string, unknown> = Record<string, never>> {
  protected readonly emitter = new Emitter<EngineEvents & TExtra>();
  protected state: EngineState = "idle";
  protected error?: EngineError;
  protected config!: TConfig;

  constructor(readonly id: EngineId) {}

  // ---- hooks ----
  protected abstract onInit(config: TConfig): Promise<void>;
  protected abstract onStart(): Promise<void>;
  protected abstract onStop(): Promise<void>;
  protected onPause(): void {}
  protected onResume(): void {}
  protected async onDispose(): Promise<void> {}
  protected statusDetail(): Partial<EngineStatus> {
    return {};
  }

  // ---- lifecycle ----
  async init(config: TConfig): Promise<void> {
    if (this.state !== "idle" && this.state !== "error" && this.state !== "stopped") return;
    this.config = config;
    this.setState("initializing");
    try {
      await this.onInit(config);
      this.initialized = true;
      this.setState("ready");
    } catch (err) {
      this.fail(err);
      throw err;
    }
  }

  /** True once onInit has succeeded; lets start() retry after a runtime error. */
  private initialized = false;

  async start(): Promise<void> {
    if (this.state === "running") return;
    // Recover from an error (e.g. camera timed out) so "Try again" works without a reload.
    if (this.state === "error") {
      if (!this.initialized && this.config) await this.init(this.config);
      else if (this.initialized) this.setState("stopped");
    }
    if (this.state !== "ready" && this.state !== "stopped" && this.state !== "paused") {
      throw new Error(`[frha] ${this.id}: cannot start from state "${this.state}"`);
    }
    try {
      await this.onStart();
      this.error = undefined;
      this.setState("running");
    } catch (err) {
      this.fail(err);
      throw err;
    }
  }

  pause(): void {
    if (this.state !== "running") return;
    this.onPause();
    this.setState("paused");
  }

  resume(): void {
    if (this.state !== "paused") return;
    this.onResume();
    this.setState("running");
  }

  async stop(): Promise<void> {
    if (this.state !== "running" && this.state !== "paused") return;
    await this.onStop();
    this.setState("stopped");
  }

  async dispose(): Promise<void> {
    await this.stop().catch(() => {});
    await this.onDispose();
    this.emitter.clear();
    this.state = "idle";
  }

  updateConfig(patch: Partial<TConfig>): void {
    this.config = { ...this.config, ...patch };
  }

  getStatus(): EngineStatus {
    return { id: this.id, state: this.state, error: this.error, ...this.statusDetail() };
  }

  onStatus(fn: (s: EngineStatus) => void): () => void {
    return this.emitter.on("status", fn as never);
  }

  onEvent(fn: (e: InteractionEvent) => void): () => void {
    return this.emitter.on("event", fn as never);
  }

  // ---- helpers ----
  protected setState(state: EngineState) {
    this.state = state;
    this.emitStatus();
  }

  protected emitStatus() {
    this.emitter.emit("status", this.getStatus() as never);
  }

  protected fail(err: unknown) {
    this.error = toEngineError(err);
    this.setState("error");
  }
}

export function toEngineError(err: unknown): EngineError {
  if (isEngineError(err)) return err;
  if (err instanceof Error) return { code: err.name || "Error", message: err.message, recoverable: true };
  return { code: "Unknown", message: String(err), recoverable: true };
}

function isEngineError(e: unknown): e is EngineError {
  return typeof e === "object" && e !== null && "code" in e && "message" in e && "recoverable" in e;
}

let counter = 0;
export function eventId(): string {
  counter = (counter + 1) % 1_000_000;
  return `${Date.now().toString(36)}-${counter.toString(36)}`;
}
