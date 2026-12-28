"use client";

import { useEffect, useState } from "react";
import { History } from "lucide-react";
import type { LogEntry } from "@frha/engines/fusion";
import { useTracking } from "@/lib/engines/tracking-provider";
import { cn } from "@/lib/utils";

const reasonText: Record<string, string> = {
  paused: "paused",
  "low-confidence": "low confidence",
  "source-disabled": "input off",
  cooldown: "too soon",
  conflict: "conflicting command",
  declined: "declined",
};

/** Event debugging: what each input asked for and what the dispatcher decided. No sensitive data is kept. */
export function ActivityLog({ limit = 12, compact = false }: { limit?: number; compact?: boolean }) {
  const t = useTracking();
  const { getLog, subscribeLog } = t;
  const [entries, setEntries] = useState<LogEntry[]>([]);
  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect -- seed from the dispatcher's in-memory log
    setEntries(getLog().slice(0, limit));
    return subscribeLog((l) => setEntries((e) => [l, ...e].slice(0, limit)));
  }, [getLog, subscribeLog, limit]);

  if (!entries.length) {
    return (
      <div className="flex flex-col items-center py-8 text-center">
        <History aria-hidden className="size-8 text-muted/60" />
        <p className="mt-3 font-medium text-fg">No activity yet</p>
        <p className="mt-1 max-w-56 text-sm text-muted">Commands from eyes, blinks, head, hands and voice appear here.</p>
      </div>
    );
  }
  return (
    <ol className="divide-y divide-line text-sm" aria-live="polite">
      {entries.map((e, i) => (
        <li key={`${e.t}-${i}`} className={cn("flex items-center justify-between gap-3", compact ? "py-2" : "py-2.5")}>
          <span className="min-w-0">
            <span className="font-medium text-fg">{e.action}</span>
            <span className="text-muted"> · {e.source}{e.via ? ` (${e.via})` : ""}</span>
          </span>
          <span className={cn("shrink-0 text-xs font-medium", e.result === "executed" ? "text-success-text" : e.result === "needs-confirmation" ? "text-warning-text" : "text-muted")}>
            {e.result === "executed" ? "done" : e.result === "needs-confirmation" ? "asked to confirm" : `skipped: ${reasonText[e.reason ?? ""] ?? e.reason}`}
          </span>
        </li>
      ))}
    </ol>
  );
}
