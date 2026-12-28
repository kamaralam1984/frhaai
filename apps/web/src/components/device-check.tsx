"use client";

import { useCallback, useEffect, useState } from "react";
import { CheckCircle2, CircleAlert, CircleX, RotateCw } from "lucide-react";
import { AnimatePresence, motion, useReducedMotionConfig } from "motion/react";
import { Button } from "@/components/ui/button";
import { runDeviceCheck, type CheckResult, type CheckState } from "@/lib/device-check";
import { cn } from "@/lib/utils";

const stateMeta: Record<CheckState, { icon: typeof CheckCircle2; className: string; label: string }> = {
  ok: { icon: CheckCircle2, className: "text-success", label: "Ready" },
  partial: { icon: CircleAlert, className: "text-warning", label: "Limited" },
  missing: { icon: CircleX, className: "text-error", label: "Not available" },
};

export function DeviceCheck({ compact = false, className }: { compact?: boolean; className?: string }) {
  const [results, setResults] = useState<CheckResult[] | null>(null);
  const reduce = useReducedMotionConfig();
  const [running, setRunning] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const run = useCallback(async () => {
    setRunning(true);
    setError(null);
    try {
      setResults(await runDeviceCheck());
    } catch {
      setError("The check could not finish in this browser. Try reloading the page.");
    } finally {
      setRunning(false);
    }
  }, []);

  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect -- run once on mount; results come from browser APIs
    void run();
  }, [run]);

  const visible = compact ? results?.filter((r) => ["secure", "camera", "microphone", "tts", "webgl"].includes(r.id)) : results;
  const ready = results?.filter((r) => r.state === "ok").length ?? 0;

  return (
    <div className={cn("rounded-[var(--radius-card)] border border-line bg-surface shadow-card", className)}>
      <div className="flex flex-wrap items-center justify-between gap-3 border-b border-line px-5 py-4">
        <div>
          <p className="font-display font-semibold text-fg">Your device</p>
          <p className="text-sm text-muted" aria-live="polite">
            {running && !results
              ? "Checking…"
              : results
                ? `${ready} of ${results.length} checks ready · checked in this browser, nothing is sent`
                : "Not checked yet"}
          </p>
        </div>
        <Button variant="secondary" size="sm" onClick={run} loading={running} aria-label="Run device check again">
          {!running && <RotateCw />}
          Check again
        </Button>
      </div>

      {error && (
        <p role="alert" className="px-5 py-4 text-sm text-error-text">
          {error}
        </p>
      )}

      <ul className="divide-y divide-line">
        {!results &&
          Array.from({ length: compact ? 5 : 8 }).map((_, i) => (
            <li key={i} className="flex items-center gap-3 px-5 py-3.5" aria-hidden>
              <span className="size-5 animate-pulse rounded-full bg-surface-2" />
              <span className="h-4 w-40 animate-pulse rounded bg-surface-2" />
            </li>
          ))}
        <AnimatePresence initial={false}>
          {visible?.map((r, i) => {
            const meta = stateMeta[r.state];
            const Icon = meta.icon;
            return (
              <motion.li
                key={r.id}
                initial={reduce ? false : { opacity: 0, y: 4 }}
                animate={{ opacity: 1, y: 0 }}
                transition={{ duration: 0.2, delay: i * 0.03 }}
                className="flex gap-3 px-5 py-3.5"
              >
                <Icon aria-hidden className={cn("mt-0.5 size-5 shrink-0", meta.className)} />
                <div className="min-w-0 flex-1">
                  <p className="flex flex-wrap items-baseline gap-x-2 text-[0.9375rem] font-medium text-fg">
                    {r.label}
                    <span className="sr-only">: {meta.label}.</span>
                  </p>
                  <p className="text-sm leading-relaxed text-muted">{r.detail}</p>
                  {!compact && <p className="mt-1 text-xs text-muted">Needed for: {r.neededFor}</p>}
                </div>
              </motion.li>
            );
          })}
        </AnimatePresence>
      </ul>
    </div>
  );
}
