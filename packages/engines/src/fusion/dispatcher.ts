import type { InteractionEvent, InteractionSource } from "../core/types";

/**
 * Central action dispatcher. Every input engine sends InteractionEvents here.
 * Pipeline: emergency stop → rest/pause gate → confidence → enabled sources →
 * cooldown → conflict resolution → confirmation for dangerous actions → execute → log.
 */

export type DispatchResult =
  | { status: "executed"; action: string }
  | { status: "needs-confirmation"; action: string }
  | { status: "rejected"; action: string; reason: "paused" | "low-confidence" | "source-disabled" | "cooldown" | "conflict" | "unknown-action" | "declined" };

export interface DispatcherConfig {
  /** Minimum confidence per source (0..1) */
  minConfidence: Record<InteractionSource, number>;
  enabledSources: Record<InteractionSource, boolean>;
  /** Default cooldown per action (ms); overridable per action */
  cooldownMs: number;
  actionCooldownMs: Partial<Record<string, number>>;
  /** Events within this window are checked for conflicts */
  conflictWindowMs: number;
  /** Actions that must be confirmed before running */
  dangerous: string[];
  /** Higher wins when two sources request conflicting actions */
  priority: Record<InteractionSource, number>;
}

export const defaultDispatcherConfig: DispatcherConfig = {
  minConfidence: { keyboard: 0, touch: 0, voice: 0.5, hand: 0.6, face: 0.5, blink: 0.5, eye: 0.35 },
  enabledSources: { keyboard: true, touch: true, voice: true, hand: true, face: true, blink: true, eye: true },
  cooldownMs: 600,
  actionCooldownMs: {
    "scroll-down": 400,
    "scroll-up": 400,
    click: 500,
    // A second like within this window would un-like; keep reactions and media toggles calm.
    like: 1500, love: 1500, "react-laugh": 1500, "react-wow": 1500, "react-sad": 1500, "react-angry": 1500, "react-care": 1500, clap: 1200, fire: 1200, save: 1500,
    "play-pause": 900, mute: 900, fullscreen: 1200, "next-item": 800, "previous-item": 800, "volume-up": 250, "volume-down": 250,
    "mic-toggle": 1200, "camera-toggle": 1200, "raise-hand": 1200, captions: 1200, "open-chat": 1200, "react-party": 1200, "leave-call": 700,
  },
  conflictWindowMs: 250,
  dangerous: ["sos"],
  priority: { keyboard: 100, touch: 90, voice: 80, hand: 60, face: 50, blink: 40, eye: 30 },
};

/** Pairs that cancel each other if requested together. */
const OPPOSITES: [string, string][] = [
  ["scroll-up", "scroll-down"],
  ["back", "forward"],
  ["next-item", "previous-item"],
  ["volume-up", "volume-down"],
  ["start-tracking", "stop"],
];

const ALWAYS_ALLOWED = new Set(["stop", "emergency-stop"]);
const PAUSE_TOGGLES = new Set(["pause-tracking", "resume-tracking"]);

export interface LogEntry {
  t: number;
  source: InteractionSource;
  action: string;
  confidence: number;
  result: DispatchResult["status"];
  reason?: string;
  /** Gesture name or intent — never transcripts, images or coordinates */
  via?: string;
}

export type Executor = (action: string, event: InteractionEvent) => void;

export class ActionDispatcher {
  private lastRun = new Map<string, number>();
  private recent: { e: InteractionEvent; at: number }[] = [];
  private log: LogEntry[] = [];
  private listeners = new Set<(l: LogEntry) => void>();
  paused = false;

  constructor(
    private execute: Executor,
    public cfg: DispatcherConfig = defaultDispatcherConfig,
    private now: () => number = () => performance.now(),
  ) {}

  onLog(fn: (l: LogEntry) => void) {
    this.listeners.add(fn);
    return () => this.listeners.delete(fn);
  }

  getLog() {
    return [...this.log];
  }

  clearLog() {
    this.log = [];
  }

  private record(e: InteractionEvent, r: DispatchResult) {
    const entry: LogEntry = {
      t: Date.now(),
      source: e.source,
      action: e.action,
      confidence: Math.round(e.confidence * 100) / 100,
      result: r.status,
      reason: r.status === "rejected" ? r.reason : undefined,
      via: typeof e.metadata?.gesture === "string" ? e.metadata.gesture : typeof e.metadata?.phrase === "string" ? "voice command" : undefined,
    };
    this.log.unshift(entry);
    if (this.log.length > 200) this.log.length = 200;
    this.listeners.forEach((fn) => fn(entry));
    return r;
  }

  /** Run an action the user explicitly confirmed (e.g. after a dangerous-action prompt). */
  confirm(e: InteractionEvent): DispatchResult {
    this.lastRun.set(e.action, this.now());
    this.execute(e.action, e);
    return this.record(e, { status: "executed", action: e.action });
  }

  decline(e: InteractionEvent): DispatchResult {
    return this.record(e, { status: "rejected", action: e.action, reason: "declined" });
  }

  dispatch(e: InteractionEvent): DispatchResult {
    const t = this.now();
    const c = this.cfg;

    // 1. Emergency stop always wins, from any source, even when paused.
    if (ALWAYS_ALLOWED.has(e.action)) {
      this.recent = [];
      this.execute(e.action, e);
      return this.record(e, { status: "executed", action: e.action });
    }
    // 2. Rest mode: only pause/resume toggles get through.
    if (this.paused && !PAUSE_TOGGLES.has(e.action)) return this.record(e, { status: "rejected", action: e.action, reason: "paused" });
    // 3. Source enabled + confidence
    if (!c.enabledSources[e.source]) return this.record(e, { status: "rejected", action: e.action, reason: "source-disabled" });
    if (e.confidence < (c.minConfidence[e.source] ?? 0.5)) return this.record(e, { status: "rejected", action: e.action, reason: "low-confidence" });
    // 4. Cooldown per action
    const cd = c.actionCooldownMs[e.action] ?? c.cooldownMs;
    const last = this.lastRun.get(e.action) ?? -Infinity;
    if (t - last < cd) return this.record(e, { status: "rejected", action: e.action, reason: "cooldown" });
    // 5. Conflicts: an opposite action from a higher-or-equal priority source moments ago blocks this one.
    this.recent = this.recent.filter((r) => t - r.at <= c.conflictWindowMs);
    const opp = OPPOSITES.find(([a, b]) => a === e.action || b === e.action);
    if (opp) {
      const other = opp[0] === e.action ? opp[1] : opp[0];
      const clash = this.recent.find((r) => r.e.action === other);
      if (clash && c.priority[clash.e.source] >= c.priority[e.source]) {
        return this.record(e, { status: "rejected", action: e.action, reason: "conflict" });
      }
    }
    // Same action from several sources at once runs only once.
    if (this.recent.some((r) => r.e.action === e.action)) return this.record(e, { status: "rejected", action: e.action, reason: "cooldown" });
    // 6. Dangerous actions need explicit confirmation
    if (c.dangerous.includes(e.action)) return this.record(e, { status: "needs-confirmation", action: e.action });
    // 7. Execute
    this.recent.push({ e, at: t });
    this.lastRun.set(e.action, t);
    if (e.action === "pause-tracking") this.paused = true;
    if (e.action === "resume-tracking") this.paused = false;
    this.execute(e.action, e);
    return this.record(e, { status: "executed", action: e.action });
  }
}
