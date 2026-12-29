"use client";

import Link from "next/link";
import { useSearchParams } from "next/navigation";
import { useEffect, useState } from "react";
import { Eye, EyeOff, RotateCcw } from "lucide-react";
import { isOldCalibration } from "@frha/engines/eye-tracking";
import { GAZE_TOOL_LABELS, type GazeToolSettings } from "@frha/engines/gaze-tools";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { clearAttention } from "@/lib/engines/attention-store";
import { useTracking } from "@/lib/engines/tracking-provider";

function Slider({ id, label, value, min, max, step, onChange, format }: { id: string; label: string; value: number; min: number; max: number; step: number; onChange: (v: number) => void; format: (v: number) => string }) {
  return (
    <div className="grid gap-1.5">
      <div className="flex items-baseline justify-between">
        <label htmlFor={id} className="text-sm font-medium text-fg">{label}</label>
        <span className="text-sm tabular-nums text-muted">{format(value)}</span>
      </div>
      <input id={id} type="range" min={min} max={max} step={step} value={value} onChange={(e) => onChange(Number(e.target.value))} className="w-full accent-[var(--accent)]" />
    </div>
  );
}

export function EyeControlPanel() {
  const t = useTracking();
  const params = useSearchParams();
  const q = t.calibration?.validation;

  // Coming back from calibration with ?eye=1 turns eye control on.
  useEffect(() => {
    if (params.get("eye") === "1" && t.phase === "running" && t.calibration) t.setEyeControl(true);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [params, t.phase, t.calibration]);

  const canEnable = t.phase === "running" && !!t.calibration;

  return (
    <section aria-labelledby="eye-title" className="rounded-[var(--radius-card)] border border-line bg-surface">
      <div className="flex flex-wrap items-center justify-between gap-3 border-b border-line px-5 py-4">
        <h2 id="eye-title" className="font-display font-semibold text-fg">Eye control</h2>
        {t.calibration ? (
          <Badge tone={q?.rating === "good" ? "success" : q?.rating === "fair" ? "warning" : "error"}>
            Calibrated{q ? ` · ${q.rating} · ${q.meanErrorPx}px` : ""}
          </Badge>
        ) : (
          <Badge tone="neutral">Not calibrated</Badge>
        )}
      </div>
      <div className="grid gap-5 p-5">
        <div className="flex flex-wrap gap-3">
          {t.eyeControl ? (
            <Button onClick={() => t.setEyeControl(false)} variant="secondary"><EyeOff /> Turn off eye control</Button>
          ) : (
            <Button onClick={() => t.setEyeControl(true)} disabled={!canEnable}><Eye /> Turn on eye control</Button>
          )}
          <Button asChild variant="ghost"><Link href="/calibrate"><RotateCcw /> {t.calibration ? "Recalibrate" : "Calibrate"}</Link></Button>
        </div>
        {!canEnable && (
          <p className="text-sm text-muted">
            {t.phase !== "running" ? "Start the camera first." : "Calibrate first so the pointer knows where you're looking."}
          </p>
        )}
        {t.calibration && (q?.rating === "poor" || isOldCalibration(t.calibration)) && (
          <p role="status" className="rounded-lg bg-warning-soft p-3 text-sm text-warning-text">
            {q?.rating === "poor" ? `This calibration misses by about ${q.meanErrorPx} px, so the pointer won't be where you look.` : "Eye tracking has improved since you last calibrated."}{" "}
            <Link href="/calibrate" className="font-medium underline">Calibrate again</Link> with all 13 dots.
          </p>
        )}
        <p className="rounded-lg bg-accent-soft p-3 text-sm text-fg">
          <span className="font-medium">To click:</span> look at a button, then close both eyes twice. <span lang="hi">बटन को देखें, फिर दोनों आँखें दो बार बंद करें।</span>
        </p>
        <label className="flex items-start gap-3 text-sm">
          <input type="checkbox" className="mt-0.5 size-4 shrink-0 accent-[var(--accent)]" checked={t.settings.dwellClick} onChange={(e) => t.updateSettings({ dwellClick: e.target.checked })} />
          <span>
            <span className="font-medium text-fg">Also click by just looking</span>
            <span className="block text-muted">For people who can&apos;t blink on purpose. Can click things you only wanted to read.</span>
          </span>
        </label>
        {t.settings.dwellClick && <Slider id="dwell" label="Look this long to click" value={t.settings.dwellMs} min={500} max={2500} step={100} onChange={(v) => t.updateSettings({ dwellMs: v })} format={(v) => `${(v / 1000).toFixed(1)} s`} />}
        <Slider id="resp" label="Pointer smoothness" value={1 - t.settings.responsiveness} min={0} max={1} step={0.05} onChange={(v) => t.updateSettings({ responsiveness: 1 - v })} format={(v) => (v > 0.66 ? "Very smooth" : v > 0.33 ? "Balanced" : "Fast")} />
        <Slider id="snap" label="Snap to buttons" value={t.settings.snapRadius} min={0} max={200} step={10} onChange={(v) => t.updateSettings({ snapRadius: v })} format={(v) => (v === 0 ? "Off" : `${v} px`)} />
        <Slider id="size" label="Pointer size" value={t.settings.cursorSize} min={24} max={72} step={4} onChange={(v) => t.updateSettings({ cursorSize: v })} format={(v) => `${v} px`} />
        <label className="flex items-start gap-3 border-t border-line pt-4 text-sm">
          <input type="checkbox" className="mt-0.5 size-4 shrink-0 accent-[var(--accent)]" checked={t.settings.ownerOnly && !!t.calibration?.owner} disabled={!t.calibration?.owner} onChange={(e) => t.updateSettings({ ownerOnly: e.target.checked })} />
          <span>
            <span className="font-medium text-fg">Only my face can control</span>
            <span className="block text-muted">
              {!t.calibration?.owner
                ? "To use this, calibrate again and choose “only my face can control”."
                : t.owner === "other"
                  ? "Someone else is in front of the camera. Pointer, blinks and head movements are off."
                  : t.owner === "checking"
                    ? "Checking the face…"
                    : "Pointer, blinks and head movements ignore everyone else."}
            </span>
          </span>
        </label>
        <EyeTools />
        {t.eyeControl && t.eyeStatus?.detail && (
          <p className="text-sm text-muted" aria-live="polite">
            Tracking confidence: <span className="font-medium tabular-nums text-fg">{Math.round(Number(t.eyeStatus.detail.confidence) * 100)}%</span> (based on face visibility, open eyes and head position compared with calibration)
          </p>
        )}
      </div>
    </section>
  );
}

function EyeTools() {
  const { settings, updateSettings } = useTracking();
  const [cleared, setCleared] = useState<number | null>(null);
  return (
    <fieldset className="grid gap-3 border-t border-line pt-4">
      <legend className="sr-only">Eye tools</legend>
      <p aria-hidden className="font-display font-semibold text-fg">Eye tools</p>
      {(Object.keys(GAZE_TOOL_LABELS) as (keyof GazeToolSettings)[]).map((k) => (
        <label key={k} className="flex items-start gap-3 text-sm">
          <input type="checkbox" className="mt-0.5 size-4 shrink-0 accent-[var(--accent)]" checked={settings.tools[k]} onChange={(e) => updateSettings({ tools: { ...settings.tools, [k]: e.target.checked } })} />
          <span>
            <span className="font-medium text-fg">{GAZE_TOOL_LABELS[k].label}</span>
            <span className="block text-muted">{GAZE_TOOL_LABELS[k].hint}</span>
          </span>
        </label>
      ))}
      <div className="flex flex-wrap items-center gap-3">
        <Button size="sm" variant="secondary" onClick={() => setCleared(clearAttention())}>Delete all attention maps</Button>
        <span role="status" className="text-sm text-muted">{cleared !== null && `Deleted (${cleared} page${cleared === 1 ? "" : "s"})`}</span>
      </div>
    </fieldset>
  );
}

/** Large targets to practise selecting. Counts are real clicks. */
export function PracticeBoard() {
  const [counts, setCounts] = useState<Record<string, number>>({});
  const tiles = ["Pani · पानी", "Khana · खाना", "Dawai · दवाई", "Help · मदद", "Yes · हाँ", "No · नहीं"];
  return (
    <section aria-labelledby="practice" className="rounded-[var(--radius-card)] border border-line bg-surface p-5">
      <h2 id="practice" className="font-display font-semibold text-fg">Practice board</h2>
      <p className="mt-1 text-sm text-muted">Turn on eye control, then look at a tile and close both eyes twice. Mouse and keyboard work too.</p>
      <div className="mt-4 grid grid-cols-2 gap-3 sm:grid-cols-3">
        {tiles.map((tile) => (
          <button
            key={tile}
            type="button"
            onClick={() => setCounts((c) => ({ ...c, [tile]: (c[tile] ?? 0) + 1 }))}
            className="flex min-h-24 flex-col items-center justify-center rounded-xl border border-line bg-bg text-lg font-semibold text-fg transition-colors hover:bg-accent-soft"
          >
            {tile}
            <span className="mt-1 text-xs font-normal text-muted">Selected {counts[tile] ?? 0}×</span>
          </button>
        ))}
      </div>
    </section>
  );
}
