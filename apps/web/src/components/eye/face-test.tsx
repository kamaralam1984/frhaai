"use client";

import { useEffect, useRef, useState } from "react";
import { fitThresholds, type FaceGestureEmit, type FaceMapping, type MovementRange } from "@frha/engines/face-movement";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { CameraErrorNote } from "@/components/camera/camera-error-note";
import { ACTION_LABELS } from "@/lib/engines/input-settings";
import { useTracking } from "@/lib/engines/tracking-provider";
import { ActionOptions } from "@/components/settings/action-options";
import { cn } from "@/lib/utils";

const labels: Record<string, string> = {
  "head-up": "Nod up",
  "head-down": "Nod down",
  "head-left": "Turn left",
  "head-right": "Turn right",
  "tilt-left": "Tilt left",
  "tilt-right": "Tilt right",
  "mouth-open": "Open mouth",
  smile: "Smile",
  "face-lost": "Face lost",
  "face-found": "Face found",
};


function Meter({ label, value, limit }: { label: string; value: number; limit: number }) {
  const pct = Math.max(-1, Math.min(1, value / (limit * 2)));
  const over = Math.abs(value) >= limit;
  return (
    <div>
      <div className="flex justify-between text-xs text-muted">
        <span>{label}</span>
        <span className="tabular-nums">{value.toFixed(0)}°</span>
      </div>
      <div className="relative mt-1 h-2 rounded-full bg-surface-2">
        <span className="absolute inset-y-0 w-px bg-line-strong" style={{ left: "25%" }} />
        <span className="absolute inset-y-0 w-px bg-line-strong" style={{ left: "75%" }} />
        <span className="absolute left-1/2 top-1/2 h-3 w-0.5 -translate-y-1/2 bg-muted" />
        <span className={cn("absolute top-1/2 size-3 -translate-x-1/2 -translate-y-1/2 rounded-full", over ? "bg-accent" : "bg-muted")} style={{ left: `${50 + pct * 50}%` }} />
      </div>
    </div>
  );
}

export function FaceTest() {
  const t = useTracking();
  const { subscribeFacePose, subscribeFaceGesture } = t;
  const [pose, setPose] = useState<{ yaw: number; pitch: number; roll: number; jaw: number; smile: number } | null>(null);
  const [log, setLog] = useState<(FaceGestureEmit & { id: number })[]>([]);
  const last = useRef(0);
  const [fit, setFit] = useState<"idle" | "measuring" | "done" | "none">("idle");
  const range = useRef<MovementRange | null>(null);

  useEffect(() => {
    const a = subscribeFacePose((p) => {
      const m = range.current;
      if (m && p.offsets) {
        const { yaw, pitch, roll } = p.offsets;
        m.left = Math.max(m.left, -yaw);
        m.right = Math.max(m.right, yaw);
        m.up = Math.max(m.up, -pitch);
        m.down = Math.max(m.down, pitch);
        m.tiltLeft = Math.max(m.tiltLeft, roll);
        m.tiltRight = Math.max(m.tiltRight, -roll);
      }
      const now = performance.now();
      if (now - last.current < 100) return;
      last.current = now;
      setPose(p.offsets ? { ...p.offsets, jaw: p.jawOpen, smile: p.smile } : null);
    });
    let id = 0;
    const b = subscribeFaceGesture((g) => setLog((l) => [{ ...g, id: ++id }, ...l].slice(0, 10)));
    return () => {
      a();
      b();
    };
  }, [subscribeFacePose, subscribeFaceGesture]);

  const f = t.inputs.face;
  const c = f.config;
  const set = (fn: (p: typeof f) => typeof f) => t.updateInputs((prev) => ({ ...prev, face: fn(prev.face) }));
  const running = t.phase === "running";
  const { updateInputs, muteFaceActions } = t;

  useEffect(() => {
    if (fit !== "measuring") return;
    muteFaceActions(true);
    range.current = { left: 0, right: 0, up: 0, down: 0, tiltLeft: 0, tiltRight: 0 };
    const timer = setTimeout(() => {
      const m = range.current;
      range.current = null;
      if (!m || Math.max(...Object.values(m)) < 10) return setFit("none");
      updateInputs((prev) => ({ ...prev, face: { ...prev.face, config: { ...prev.face.config, ...fitThresholds(m, prev.face.config) } } }));
      setFit("done");
    }, 10_000);
    return () => {
      clearTimeout(timer);
      range.current = null;
      muteFaceActions(false);
    };
  }, [fit, updateInputs, muteFaceActions]);

  return (
    <div className="grid gap-6 lg:grid-cols-[1.2fr_1fr]">
      <section aria-labelledby="live" className="rounded-[var(--radius-card)] border border-line bg-surface p-5">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <h2 id="live" className="font-display font-semibold text-fg">Live head position</h2>
          {running ? (
            <Button size="sm" variant="secondary" onClick={t.recenterFace}>Set current position as neutral</Button>
          ) : (
            <Button size="sm" onClick={() => void t.start()} loading={t.phase === "starting"}>{t.phase === "error" ? "Try again" : "Start camera"}</Button>
          )}
        </div>
        <CameraErrorNote className="mt-3" />
        <div className="mt-5 grid gap-4" aria-live="off">
          {pose ? (
            <>
              <Meter label="Turn (left ↔ right)" value={pose.yaw} limit={c.yawDeg} />
              <Meter label="Nod (up ↔ down)" value={pose.pitch} limit={c.pitchDeg} />
              <Meter label="Tilt" value={pose.roll} limit={c.rollDeg} />
              <div className="grid grid-cols-2 gap-4 text-sm">
                <p>Mouth open: <span className="font-semibold tabular-nums">{Math.round(pose.jaw * 100)}%</span></p>
                <p>Smile: <span className="font-semibold tabular-nums">{Math.round(pose.smile * 100)}%</span></p>
              </div>
            </>
          ) : (
            <p className="text-sm text-muted">{running ? "Hold still for a moment while your neutral position is captured…" : "Start the camera to see your head position."}</p>
          )}
        </div>
        <h3 className="mt-6 text-sm font-semibold text-fg">Detected gestures</h3>
        <ol className="mt-2 grid gap-1 text-sm" aria-live="polite">
          {log.length === 0 && <li className="text-muted">Turn or nod your head past the outer marks and hold briefly.</li>}
          {log.map((g) => (
            <li key={g.id} className="flex justify-between">
              <span className="font-medium text-fg">{labels[g.gesture]}</span>
              <span className="text-muted">{f.enabled && g.gesture in f.mapping ? ACTION_LABELS[f.mapping[g.gesture as keyof FaceMapping]] : "—"}</span>
            </li>
          ))}
        </ol>
      </section>

      <section aria-labelledby="cfg" className="rounded-[var(--radius-card)] border border-line bg-surface p-5">
        <h2 id="cfg" className="font-display font-semibold text-fg">Head & face actions</h2>
        <label className="mt-4 flex items-start gap-3 rounded-lg border border-line p-3">
          <input type="checkbox" className="mt-1 size-4 accent-[var(--accent)]" checked={f.enabled} onChange={(e) => set((p) => ({ ...p, enabled: e.target.checked }))} />
          <span>
            <span className="font-medium text-fg">Let head gestures perform actions</span>
            <span className="block text-sm text-muted">Off by default. Small movements inside the dead zone are ignored.</span>
          </span>
        </label>
        <ul className="mt-5 grid gap-3">
          {(Object.keys(f.mapping) as (keyof FaceMapping)[]).map((g) => (
            <li key={g} className="grid grid-cols-[auto_minmax(0,1fr)_minmax(0,1.3fr)] items-center gap-3 text-sm">
              <input
                type="checkbox"
                aria-label={`Enable ${labels[g]}`}
                className="size-4 accent-[var(--accent)]"
                checked={c.enabled[g]}
                onChange={(e) => set((p) => ({ ...p, config: { ...p.config, enabled: { ...p.config.enabled, [g]: e.target.checked } } }))}
              />
              <span className={cn("font-medium", c.enabled[g] ? "text-fg" : "text-muted")}>{labels[g]}</span>
              <select
                aria-label={`Action for ${labels[g]}`}
                disabled={!c.enabled[g]}
                className="h-9 w-full min-w-0 rounded-[var(--radius-control)] border border-line-strong bg-surface px-2 text-fg disabled:opacity-50"
                value={f.mapping[g]}
                onChange={(e) => set((p) => ({ ...p, mapping: { ...p.mapping, [g]: e.target.value as never } }))}
              >
                <ActionOptions source="face" />
              </select>
            </li>
          ))}
        </ul>
        <h3 className="mt-6 text-sm font-semibold text-fg">Thresholds</h3>
        <div className="mt-2 rounded-lg border border-line bg-surface-2 p-3">
          <p className="text-sm text-muted">Measure how far you can comfortably move and set the angles to match. Head actions are paused while measuring.</p>
          <Button size="sm" variant="secondary" className="mt-2" disabled={!running || !pose || fit === "measuring"} onClick={() => setFit("measuring")}>Fit to my movement</Button>
          <p role="status" className="mt-2 text-sm text-fg">
            {fit === "measuring" && "For 10 seconds: slowly turn left and right, nod up and down, and tilt, only as far as is comfortable."}
            {fit === "done" && "Done. The angles below now match your movement."}
            {fit === "none" && "Not enough movement was seen, so nothing was changed."}
          </p>
        </div>
        <div className="mt-3 grid gap-4">
          {[
            { k: "yawDeg" as const, label: "Turn angle", min: 8, max: 40, unit: "°" },
            { k: "pitchDeg" as const, label: "Nod angle", min: 6, max: 35, unit: "°" },
            { k: "rollDeg" as const, label: "Tilt angle", min: 8, max: 35, unit: "°" },
            { k: "holdMs" as const, label: "Hold time", min: 150, max: 1200, unit: " ms", step: 50 },
            { k: "cooldownMs" as const, label: "Cooldown", min: 300, max: 3000, unit: " ms", step: 100 },
          ].map((s) => (
            <div key={s.k} className="grid gap-1">
              <div className="flex justify-between text-sm">
                <label htmlFor={`f-${s.k}`} className="font-medium text-fg">{s.label}</label>
                <span className="tabular-nums text-muted">{c[s.k]}{s.unit}</span>
              </div>
              <input id={`f-${s.k}`} type="range" min={s.min} max={s.max} step={s.step ?? 1} value={c[s.k]} onChange={(e) => set((p) => ({ ...p, config: { ...p.config, [s.k]: Number(e.target.value) } }))} className="accent-[var(--accent)]" />
            </div>
          ))}
        </div>
        {!f.enabled && <Badge tone="neutral" className="mt-5">Actions are off</Badge>}
      </section>
    </div>
  );
}
