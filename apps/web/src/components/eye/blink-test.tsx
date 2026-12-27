"use client";

import { useEffect, useRef, useState } from "react";
import type { BlinkAction, BlinkEmit } from "@frha/engines/blink";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { CameraErrorNote } from "@/components/camera/camera-error-note";
import { useTracking } from "@/lib/engines/tracking-provider";
import type { BlinkMapping } from "@/lib/engines/input-settings";

const gestureLabel: Record<string, string> = {
  "natural-blink": "Natural blink (ignored)",
  "double-blink": "Double blink",
  "long-blink": "Long blink",
  "very-long-closure": "Very long closure",
  "wink-left": "Left-eye wink",
  "wink-right": "Right-eye wink",
};

const actionLabel: Record<BlinkAction, string> = {
  none: "Do nothing",
  click: "Click / select",
  back: "Go back",
  "scroll-down": "Scroll down",
  "scroll-up": "Scroll up",
  "pause-tracking": "Pause eye control",
  sos: "Emergency alert (asks to confirm)",
};

/** Live closure signal graph drawn from real blendshape values. */
function SignalGraph() {
  const t = useTracking();
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const [reason, setReason] = useState<string | null>(null);

  useEffect(() => {
    const c = canvasRef.current;
    if (!c) return;
    const hist: { l: number; r: number; ok: boolean }[] = [];
    let lastReason: string | null = null;
    const unsub = t.subscribeBlinkSignal((s) => {
      hist.push({ l: s.left, r: s.right, ok: s.reliable });
      if (hist.length > 240) hist.shift();
      const nr = s.reliable ? null : (s.reason ?? null);
      if (nr !== lastReason) {
        lastReason = nr;
        setReason(nr);
      }
      const ctx = c.getContext("2d");
      if (!ctx) return;
      const w = (c.width = c.clientWidth * devicePixelRatio);
      const h = (c.height = c.clientHeight * devicePixelRatio);
      ctx.clearRect(0, 0, w, h);
      const css = getComputedStyle(document.documentElement);
      // threshold line
      const th = t.inputs.blink.config.closeLevel;
      ctx.strokeStyle = css.getPropertyValue("--border-strong");
      ctx.setLineDash([6, 6]);
      ctx.beginPath();
      ctx.moveTo(0, h - th * h);
      ctx.lineTo(w, h - th * h);
      ctx.stroke();
      ctx.setLineDash([]);
      const draw = (key: "l" | "r", color: string) => {
        ctx.strokeStyle = color;
        ctx.lineWidth = 2 * devicePixelRatio;
        ctx.beginPath();
        hist.forEach((p, i) => {
          const x = (i / 239) * w;
          const y = h - p[key] * h;
          if (i === 0) ctx.moveTo(x, y);
          else ctx.lineTo(x, y);
        });
        ctx.stroke();
      };
      draw("l", css.getPropertyValue("--accent"));
      draw("r", css.getPropertyValue("--success"));
    });
    return unsub;
  }, [t]);

  return (
    <div>
      <canvas ref={canvasRef} className="h-40 w-full rounded-lg border border-line bg-surface-2" role="img" aria-label="Live eye closure signal for left and right eye" />
      <div className="mt-2 flex flex-wrap items-center gap-4 text-xs text-muted">
        <span className="flex items-center gap-1.5"><span className="h-0.5 w-4 bg-accent" /> Left eye</span>
        <span className="flex items-center gap-1.5"><span className="h-0.5 w-4 bg-success" /> Right eye</span>
        <span className="flex items-center gap-1.5"><span className="h-0 w-4 border-t border-dashed border-line-strong" /> Closed threshold</span>
        {reason && <Badge tone="warning">Paused: {reason === "head-turned" ? "head turned" : reason === "looking-down" ? "looking down" : "no face"}</Badge>}
      </div>
    </div>
  );
}

export function BlinkTest() {
  const t = useTracking();
  const [log, setLog] = useState<(BlinkEmit & { id: number })[]>([]);
  const [counts, setCounts] = useState<Record<string, number>>({});
  const [falseTest, setFalseTest] = useState<{ until: number; actions: number; naturals: number } | null>(null);
  const falseRef = useRef(falseTest);
  useEffect(() => {
    falseRef.current = falseTest;
  }, [falseTest]);
  const [now, setNow] = useState(0);

  useEffect(() => {
    let id = 0;
    return t.subscribeBlinkGesture((g) => {
      setLog((l) => [{ ...g, id: ++id }, ...l].slice(0, 12));
      setCounts((c) => ({ ...c, [g.gesture]: (c[g.gesture] ?? 0) + 1 }));
      const ft = falseRef.current;
      if (ft && performance.now() < ft.until) {
        setFalseTest({ ...ft, actions: ft.actions + (g.gesture === "natural-blink" ? 0 : 1), naturals: ft.naturals + (g.gesture === "natural-blink" ? 1 : 0) });
      }
    });
  }, [t]);

  // tick the countdown
  useEffect(() => {
    if (!falseTest) return;
    const i = setInterval(() => setNow(performance.now()), 500);
    return () => clearInterval(i);
  }, [falseTest]);

  const running = t.phase === "running";
  const remaining = falseTest ? Math.max(0, Math.ceil((falseTest.until - now) / 1000)) : 0;
  const c = t.inputs.blink.config;
  const blink = t.inputs.blink;
  const setBlink = (p: { enabled?: boolean; config?: Partial<typeof c>; mapping?: Partial<BlinkMapping> }) =>
    t.updateInputs((prev) => ({ ...prev, blink: { enabled: p.enabled ?? prev.blink.enabled, config: { ...prev.blink.config, ...p.config }, mapping: { ...prev.blink.mapping, ...p.mapping } } }));

  return (
    <div className="grid gap-6 lg:grid-cols-[1.3fr_1fr]">
      <section aria-labelledby="sig" className="rounded-[var(--radius-card)] border border-line bg-surface p-5">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <h2 id="sig" className="font-display font-semibold text-fg">Live blink signal</h2>
          {!running && <Button size="sm" onClick={() => void t.start()} loading={t.phase === "starting"}>{t.phase === "error" ? "Try again" : "Start camera"}</Button>}
          {running && <Badge tone="success">Blinks per minute: {String(t.blinkStatus?.detail?.blinksPerMinute ?? 0)}</Badge>}
        </div>
        <CameraErrorNote className="mt-3" />
        <div className="mt-4"><SignalGraph /></div>
        <h3 className="mt-6 text-sm font-semibold text-fg">Detected</h3>
        <ul className="mt-2 grid grid-cols-2 gap-2 text-sm sm:grid-cols-3">
          {Object.keys(gestureLabel).map((g) => (
            <li key={g} className="rounded-lg border border-line px-3 py-2">
              <span className="block text-xs text-muted">{gestureLabel[g]}</span>
              <span className="font-semibold tabular-nums text-fg">{counts[g] ?? 0}</span>
            </li>
          ))}
        </ul>
        <h3 className="mt-6 text-sm font-semibold text-fg">Recent</h3>
        <ol className="mt-2 grid gap-1 text-sm" aria-live="polite">
          {log.length === 0 && <li className="text-muted">Nothing yet. Try a long blink (close both eyes for about a second).</li>}
          {log.map((g) => (
            <li key={g.id} className="flex justify-between gap-3">
              <span className={g.gesture === "natural-blink" ? "text-muted" : "font-medium text-fg"}>{gestureLabel[g.gesture]}</span>
              <span className="tabular-nums text-muted">{Math.round(g.durationMs)} ms</span>
            </li>
          ))}
        </ol>

        <div className="mt-6 rounded-lg border border-line bg-surface-2 p-4">
          <h3 className="text-sm font-semibold text-fg">False-click test</h3>
          <p className="mt-1 text-sm text-muted">Blink naturally for 60 seconds while reading. Frha AI counts how many actions would have fired by mistake.</p>
          {falseTest && remaining > 0 ? (
            <p className="mt-3 text-sm text-fg" aria-live="polite">Testing… {remaining}s left · natural blinks {falseTest.naturals} · accidental actions {falseTest.actions}</p>
          ) : falseTest ? (
            <p className="mt-3 text-sm font-medium text-fg" aria-live="polite">Result: {falseTest.actions} accidental action{falseTest.actions === 1 ? "" : "s"} from {falseTest.naturals} natural blinks in 60 s.</p>
          ) : null}
          <Button size="sm" variant="secondary" className="mt-3" disabled={!running || (!!falseTest && remaining > 0)} onClick={() => { const n = performance.now(); setNow(n); setFalseTest({ until: n + 60_000, actions: 0, naturals: 0 }); }}>
            Start 60-second test
          </Button>
        </div>
      </section>

      <section aria-labelledby="cfg" className="rounded-[var(--radius-card)] border border-line bg-surface p-5">
        <h2 id="cfg" className="font-display font-semibold text-fg">Blink actions</h2>
        <label className="mt-4 flex items-start gap-3 rounded-lg border border-line p-3">
          <input type="checkbox" className="mt-1 size-4 accent-[var(--accent)]" checked={blink.enabled} onChange={(e) => setBlink({ enabled: e.target.checked })} />
          <span>
            <span className="font-medium text-fg">Let blink gestures perform actions</span>
            <span className="block text-sm text-muted">Off by default. Natural blinks are always ignored.</span>
          </span>
        </label>
        <div className="mt-5 grid gap-4">
          {(Object.keys(blink.mapping) as (keyof BlinkMapping)[]).map((g) => (
            <label key={g} className="grid gap-1.5 text-sm">
              <span className="font-medium text-fg">{gestureLabel[g]}</span>
              <select
                className="h-10 rounded-[var(--radius-control)] border border-line-strong bg-surface px-3 text-fg"
                value={blink.mapping[g]}
                onChange={(e) => setBlink({ mapping: { [g]: e.target.value as BlinkAction } })}
              >
                {(Object.keys(actionLabel) as BlinkAction[]).map((a) => (
                  <option key={a} value={a}>{actionLabel[a]}</option>
                ))}
              </select>
            </label>
          ))}
        </div>
        <h3 className="mt-6 text-sm font-semibold text-fg">Timing</h3>
        <div className="mt-3 grid gap-4">
          {[
            { k: "longBlinkMs" as const, label: "Long blink length", min: 400, max: 1500, step: 50 },
            { k: "doubleWindowMs" as const, label: "Double-blink window", min: 300, max: 900, step: 50 },
            { k: "winkMs" as const, label: "Wink length", min: 150, max: 800, step: 50 },
            { k: "cooldownMs" as const, label: "Cooldown between actions", min: 300, max: 3000, step: 100 },
          ].map((s) => (
            <div key={s.k} className="grid gap-1.5">
              <div className="flex justify-between text-sm">
                <label htmlFor={s.k} className="font-medium text-fg">{s.label}</label>
                <span className="tabular-nums text-muted">{c[s.k]} ms</span>
              </div>
              <input id={s.k} type="range" min={s.min} max={s.max} step={s.step} value={c[s.k]} onChange={(e) => setBlink({ config: { [s.k]: Number(e.target.value) } })} className="accent-[var(--accent)]" />
            </div>
          ))}
          <div className="grid gap-1.5">
            <div className="flex justify-between text-sm">
              <label htmlFor="sens" className="font-medium text-fg">Closure sensitivity</label>
              <span className="tabular-nums text-muted">{Math.round((1 - c.closeLevel) * 100)}%</span>
            </div>
            <input id="sens" type="range" min={0.3} max={0.8} step={0.05} value={1.1 - c.closeLevel} onChange={(e) => { const close = Math.round((1.1 - Number(e.target.value)) * 100) / 100; setBlink({ config: { closeLevel: close, openLevel: Math.max(0.1, close - 0.2) } }); }} className="accent-[var(--accent)]" />
          </div>
        </div>
        <p className="mt-5 text-xs text-muted">
          Tip: with eye control on, a long blink clicks the button under the gaze pointer, so you don&apos;t have to wait for the dwell timer.
        </p>
      </section>
    </div>
  );
}
