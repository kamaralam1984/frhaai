"use client";

import { useEffect, useRef, useState } from "react";
import type { HandFrame, HandGestureEmit, HandMapping } from "@frha/engines/hand-gesture";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { CameraErrorNote } from "@/components/camera/camera-error-note";
import { ACTION_LABELS } from "@/lib/engines/input-settings";
import { useTracking } from "@/lib/engines/tracking-provider";
import { cn } from "@/lib/utils";

const labels: Record<keyof HandMapping, string> = {
  "open-palm": "✋ Open palm",
  "closed-fist": "✊ Closed fist",
  "pointing-up": "☝️ Pointing up",
  "thumb-up": "👍 Thumbs up",
  "thumb-down": "👎 Thumbs down",
  victory: "✌️ Two fingers",
  "i-love-you": "🤟 I-love-you",
  "swipe-left": "👈 Swipe left",
  "swipe-right": "👉 Swipe right",
};

const actions = ["none", "click", "back", "forward", "scroll-down", "scroll-up", "pause-tracking", "stop"] as const;
const BONES = [[0, 1], [1, 2], [2, 3], [3, 4], [0, 5], [5, 6], [6, 7], [7, 8], [5, 9], [9, 10], [10, 11], [11, 12], [9, 13], [13, 14], [14, 15], [15, 16], [13, 17], [17, 18], [18, 19], [19, 20], [0, 17]];

export function HandTest() {
  const t = useTracking();
  const videoRef = useRef<HTMLVideoElement>(null);
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const [now, setNow] = useState<{ label?: string; score?: number; hand: boolean }>({ hand: false });
  const [log, setLog] = useState<(HandGestureEmit & { id: number })[]>([]);
  const last = useRef(0);

  useEffect(() => {
    const v = videoRef.current;
    if (!v) return;
    v.srcObject = t.stream;
    if (t.stream) void v.play().catch(() => {});
  }, [t.stream]);

  useEffect(() => {
    const draw = (f: HandFrame) => {
      const c = canvasRef.current;
      if (!c) return;
      const ctx = c.getContext("2d");
      if (!ctx) return;
      c.width = c.clientWidth;
      c.height = c.clientHeight;
      ctx.clearRect(0, 0, c.width, c.height);
      if (!f.landmarks.length) return;
      ctx.strokeStyle = getComputedStyle(document.documentElement).getPropertyValue("--accent");
      ctx.lineWidth = 3;
      for (const [a, b] of BONES) {
        const p = f.landmarks[a!]!, q = f.landmarks[b!]!;
        ctx.beginPath();
        ctx.moveTo(p.x * c.width, p.y * c.height);
        ctx.lineTo(q.x * c.width, q.y * c.height);
        ctx.stroke();
      }
      ctx.fillStyle = "#fff";
      for (const p of f.landmarks) {
        ctx.beginPath();
        ctx.arc(p.x * c.width, p.y * c.height, 3.5, 0, Math.PI * 2);
        ctx.fill();
      }
    };
    const a = t.subscribeHandFrame((f) => {
      draw(f);
      const n = performance.now();
      if (n - last.current > 150) {
        last.current = n;
        setNow({ label: f.label, score: f.score, hand: f.hand });
      }
    });
    let id = 0;
    const b = t.subscribeHandGesture((g) => setLog((l) => [{ ...g, id: ++id }, ...l].slice(0, 10)));
    return () => {
      a();
      b();
    };
  }, [t]);

  const h = t.inputs.hand;
  const set = (fn: (p: typeof h) => typeof h) => t.updateInputs((prev) => ({ ...prev, hand: fn(prev.hand) }));
  const running = t.phase === "running";

  return (
    <div className="grid gap-6 lg:grid-cols-[1.2fr_1fr]">
      <section aria-labelledby="live" className="overflow-hidden rounded-[var(--radius-card)] border border-line bg-surface">
        <div className="relative aspect-video bg-[#0b0f14]">
          <video ref={videoRef} playsInline muted aria-label="Live camera preview" className={cn("absolute inset-0 size-full -scale-x-100 object-cover", running ? "" : "opacity-0")} />
          <canvas ref={canvasRef} aria-hidden className="pointer-events-none absolute inset-0 size-full -scale-x-100" />
          {!running && <p className="absolute inset-0 flex items-center justify-center text-white/80">Camera is off</p>}
          {running && !h.enabled && <p className="absolute inset-x-0 bottom-0 bg-black/60 p-3 text-center text-sm text-white">Turn on hand gestures (right) to start hand recognition.</p>}
        </div>
        <div className="p-5">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <h2 id="live" className="font-display font-semibold text-fg">Live hand</h2>
            {!running && <Button size="sm" onClick={() => void t.start()} loading={t.phase === "starting"}>{t.phase === "error" ? "Try again" : "Start camera"}</Button>}
            {running && h.enabled && (
              <Badge tone={now.hand ? "success" : "neutral"}>
                {now.hand ? `Hand seen${now.label && now.label !== "None" ? ` · ${now.label.replace("_", " ")} ${Math.round((now.score ?? 0) * 100)}%` : ""}` : "No hand"}
              </Badge>
            )}
          </div>
          <CameraErrorNote className="mt-3" />
          {t.handStatus?.fps ? <p className="mt-2 text-xs text-muted">Hand tracking: {t.handStatus.fps} fps · {String(t.handStatus.detail?.delegate ?? "")} · {t.handStatus.latencyMs ?? "?"} ms</p> : null}
          <h3 className="mt-5 text-sm font-semibold text-fg">Detected gestures</h3>
          <ol className="mt-2 grid gap-1 text-sm" aria-live="polite">
            {log.length === 0 && <li className="text-muted">Show a gesture clearly, about an arm&apos;s length from the camera.</li>}
            {log.map((g) => (
              <li key={g.id} className="flex justify-between">
                <span className="font-medium text-fg">{labels[g.gesture]}</span>
                <span className="text-muted">{h.enabled ? ACTION_LABELS[h.mapping[g.gesture]] : "—"}</span>
              </li>
            ))}
          </ol>
        </div>
      </section>

      <section aria-labelledby="cfg" className="rounded-[var(--radius-card)] border border-line bg-surface p-5">
        <h2 id="cfg" className="font-display font-semibold text-fg">Hand gesture actions</h2>
        <label className="mt-4 flex items-start gap-3 rounded-lg border border-line p-3">
          <input type="checkbox" className="mt-1 size-4 accent-[var(--accent)]" checked={h.enabled} onChange={(e) => set((p) => ({ ...p, enabled: e.target.checked }))} />
          <span>
            <span className="font-medium text-fg">Turn on hand gestures</span>
            <span className="block text-sm text-muted">Loads an extra 8 MB model and uses more processor. Runs at a lower frame rate to stay smooth.</span>
          </span>
        </label>
        <ul className="mt-5 grid gap-3">
          {(Object.keys(h.mapping) as (keyof HandMapping)[]).map((g) => (
            <li key={g} className="grid grid-cols-[auto_minmax(0,1fr)_minmax(0,1.3fr)] items-center gap-3 text-sm">
              <input type="checkbox" aria-label={`Enable ${labels[g]}`} className="size-4 accent-[var(--accent)]" checked={h.config.enabled[g]} onChange={(e) => set((p) => ({ ...p, config: { ...p.config, enabled: { ...p.config.enabled, [g]: e.target.checked } } }))} />
              <span className={cn("font-medium", h.config.enabled[g] ? "text-fg" : "text-muted")}>{labels[g]}</span>
              <select aria-label={`Action for ${labels[g]}`} disabled={!h.config.enabled[g]} className="h-9 w-full min-w-0 rounded-[var(--radius-control)] border border-line-strong bg-surface px-2 text-fg disabled:opacity-50" value={h.mapping[g]} onChange={(e) => set((p) => ({ ...p, mapping: { ...p.mapping, [g]: e.target.value as (typeof actions)[number] } }))}>
                {actions.map((a) => <option key={a} value={a}>{ACTION_LABELS[a]}</option>)}
              </select>
            </li>
          ))}
        </ul>
        <div className="mt-6 grid gap-4">
          {[
            { k: "minScore" as const, label: "Minimum confidence", min: 0.4, max: 0.95, step: 0.05, fmt: (v: number) => `${Math.round(v * 100)}%` },
            { k: "stableFrames" as const, label: "Stable frames required", min: 2, max: 8, step: 1, fmt: (v: number) => String(v) },
            { k: "cooldownMs" as const, label: "Cooldown", min: 300, max: 3000, step: 100, fmt: (v: number) => `${v} ms` },
          ].map((s) => (
            <div key={s.k} className="grid gap-1">
              <div className="flex justify-between text-sm">
                <label htmlFor={`h-${s.k}`} className="font-medium text-fg">{s.label}</label>
                <span className="tabular-nums text-muted">{s.fmt(h.config[s.k])}</span>
              </div>
              <input id={`h-${s.k}`} type="range" min={s.min} max={s.max} step={s.step} value={h.config[s.k]} onChange={(e) => set((p) => ({ ...p, config: { ...p.config, [s.k]: Number(e.target.value) } }))} className="accent-[var(--accent)]" />
            </div>
          ))}
        </div>
      </section>
    </div>
  );
}
