export type EngineId = "camera" | "face" | "eye" | "blink" | "face-move" | "hand" | "voice" | "fusion";

export type EngineState = "idle" | "initializing" | "ready" | "running" | "paused" | "stopped" | "error";

export interface EngineError {
  code: string;
  message: string;
  recoverable: boolean;
}

export interface EngineStatus {
  id: EngineId;
  state: EngineState;
  /** Measured frames (or results) per second. Never estimated. */
  fps?: number;
  /** Measured average processing time per frame in ms. */
  latencyMs?: number;
  lastResultAt?: number;
  error?: EngineError;
  /** Engine-specific extra info, e.g. { delegate: "GPU" } */
  detail?: Record<string, string | number | boolean>;
}

export type InteractionSource = "eye" | "blink" | "face" | "hand" | "voice" | "keyboard" | "touch";

export interface InteractionEvent {
  id: string;
  source: InteractionSource;
  action: string;
  /** 0..1, from the engine's real output */
  confidence: number;
  /** performance.now() */
  timestamp: number;
  target?: { x: number; y: number } | { elementId: string };
  metadata?: Record<string, unknown>;
}
