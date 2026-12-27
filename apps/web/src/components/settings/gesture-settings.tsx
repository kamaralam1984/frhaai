"use client";

import Link from "next/link";
import { AlertTriangle, CheckCircle2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import { ACTION_LABELS, activeBindings, defaultInputSettings, findConflicts, type InputSettings } from "@/lib/engines/input-settings";
import { useTracking } from "@/lib/engines/tracking-provider";

const sourceInfo = {
  blink: { title: "Blink", href: "/blink-test" },
  face: { title: "Head & face", href: "/face-test" },
  hand: { title: "Hand", href: "/hand-test" },
} as const;

const gestureNames: Record<string, string> = {
  "long-blink": "Long blink",
  "double-blink": "Double blink",
  "very-long-closure": "Very long eye closure",
  "wink-left": "Left wink",
  "wink-right": "Right wink",
  "head-up": "Nod up",
  "head-down": "Nod down",
  "head-left": "Turn left",
  "head-right": "Turn right",
  "tilt-left": "Tilt left",
  "tilt-right": "Tilt right",
  "mouth-open": "Open mouth",
  smile: "Smile",
  "open-palm": "Open palm",
  "closed-fist": "Closed fist",
  "pointing-up": "Pointing up",
  "thumb-up": "Thumbs up",
  "thumb-down": "Thumbs down",
  victory: "Two fingers",
  "i-love-you": "I-love-you",
  "swipe-left": "Swipe left",
  "swipe-right": "Swipe right",
};

const allowed: Record<keyof typeof sourceInfo, string[]> = {
  blink: ["none", "click", "back", "scroll-down", "scroll-up", "pause-tracking", "sos"],
  face: ["none", "click", "back", "forward", "scroll-down", "scroll-up", "pause-tracking"],
  hand: ["none", "click", "back", "forward", "scroll-down", "scroll-up", "pause-tracking", "stop"],
};

export function GestureSettings() {
  const t = useTracking();
  const s = t.inputs;
  const conflicts = findConflicts(s);
  const bindings = activeBindings(s);

  const setMapping = (source: keyof typeof sourceInfo, gesture: string, action: string) => {
    t.updateInputs((prev) => {
      const next = structuredClone(prev) as InputSettings;
      (next[source].mapping as Record<string, string>)[gesture] = action;
      // turning a gesture's action on also enables that gesture
      if (source !== "blink" && action !== "none") (next[source].config.enabled as Record<string, boolean>)[gesture] = true;
      return next;
    });
  };

  return (
    <div className="grid gap-6">
      <section aria-labelledby="summary" className={conflicts.length ? "rounded-[var(--radius-card)] border border-warning/40 bg-warning-soft p-5" : "rounded-[var(--radius-card)] border border-line bg-surface p-5"}>
        <h2 id="summary" className="flex items-center gap-2 font-display font-semibold text-fg">
          {conflicts.length ? <AlertTriangle aria-hidden className="size-5 text-warning" /> : <CheckCircle2 aria-hidden className="size-5 text-success" />}
          {conflicts.length ? "Check these settings" : "No conflicts"}
        </h2>
        {conflicts.length ? (
          <ul className="mt-3 list-disc space-y-1 pl-5 text-sm text-fg">{conflicts.map((c) => <li key={c}>{c}</li>)}</ul>
        ) : (
          <p className="mt-1 text-sm text-muted">{bindings.length} active gesture{bindings.length === 1 ? "" : "s"}. Each gesture does one thing, and safety actions aren&apos;t duplicated.</p>
        )}
      </section>

      <div className="grid gap-6 md:grid-cols-2 xl:grid-cols-3">
        {(Object.keys(sourceInfo) as (keyof typeof sourceInfo)[]).map((src) => {
          const conf = s[src];
          return (
            <section key={src} aria-labelledby={`h-${src}`} className="rounded-[var(--radius-card)] border border-line bg-surface p-5">
              <div className="flex items-center justify-between gap-3">
                <h2 id={`h-${src}`} className="font-display font-semibold text-fg">{sourceInfo[src].title}</h2>
                <label className="flex items-center gap-2 text-sm text-fg">
                  <input type="checkbox" className="size-4 accent-[var(--accent)]" checked={conf.enabled} onChange={(e) => t.updateInputs((p) => ({ ...p, [src]: { ...p[src], enabled: e.target.checked } }))} />
                  On
                </label>
              </div>
              <ul className="mt-4 grid gap-2.5">
                {Object.entries(conf.mapping).map(([g, a]) => (
                  <li key={g} className="grid grid-cols-[minmax(0,1fr)_minmax(0,1.3fr)] items-center gap-2 text-sm">
                    <label htmlFor={`${src}-${g}`} className={conf.enabled ? "text-fg" : "text-muted"}>{gestureNames[g] ?? g}</label>
                    <select id={`${src}-${g}`} disabled={!conf.enabled} className="h-9 w-full min-w-0 rounded-[var(--radius-control)] border border-line-strong bg-surface px-2 text-fg disabled:opacity-50" value={a as string} onChange={(e) => setMapping(src, g, e.target.value)}>
                      {allowed[src].map((x) => <option key={x} value={x}>{ACTION_LABELS[x]}</option>)}
                    </select>
                  </li>
                ))}
              </ul>
              <Button asChild variant="link" className="mt-4"><Link href={sourceInfo[src].href}>Test and tune thresholds →</Link></Button>
            </section>
          );
        })}
      </div>

      <section aria-labelledby="safety" className="rounded-[var(--radius-card)] border border-line bg-surface p-5">
        <h2 id="safety" className="font-display font-semibold text-fg">Safety and comfort</h2>
        <div className="mt-4 grid gap-4 sm:grid-cols-2">
          <label className="flex items-start gap-3">
            <input type="checkbox" className="mt-1 size-4 accent-[var(--accent)]" checked={s.restCorner} onChange={(e) => t.updateInputs((p) => ({ ...p, restCorner: e.target.checked }))} />
            <span><span className="font-medium text-fg">Rest corner</span><span className="block text-sm text-muted">Look at the top-left corner for 1.5 s to pause or resume all actions.</span></span>
          </label>
          <label className="grid gap-1.5 text-sm">
            <span className="font-medium text-fg">Eye-rest reminder</span>
            <select className="h-10 rounded-[var(--radius-control)] border border-line-strong bg-surface px-3" value={s.fatigueMinutes} onChange={(e) => t.updateInputs((p) => ({ ...p, fatigueMinutes: Number(e.target.value) }))}>
              <option value={0}>Off</option>
              <option value={15}>Every 15 minutes</option>
              <option value={20}>Every 20 minutes</option>
              <option value={30}>Every 30 minutes</option>
            </select>
          </label>
        </div>
        <p className="mt-4 text-sm text-muted">Emergency stop always works: press Esc, say “stop” / “रुको”, or press the red button. It can&apos;t be remapped or turned off.</p>
        <Button variant="secondary" className="mt-4" onClick={() => t.updateInputs(() => defaultInputSettings)}>Reset all gestures to safe defaults</Button>
      </section>
    </div>
  );
}
