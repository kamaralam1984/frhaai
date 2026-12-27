"use client";

import { OctagonX } from "lucide-react";
import { useTracking } from "@/lib/engines/tracking-provider";

/** Always-visible emergency stop while any tracking is active. Also: Esc key. */
export function TrackingStopButton() {
  const t = useTracking();
  if (t.phase !== "running" && t.phase !== "starting") return null;
  return (
    <button
      type="button"
      onClick={t.emergencyStop}
      data-gaze-ignore
      className="fixed bottom-4 right-4 z-[95] inline-flex min-h-12 items-center gap-2 rounded-full bg-error px-5 font-semibold text-white shadow-float hover:brightness-95"
    >
      <OctagonX aria-hidden className="size-5" />
      Stop all tracking
      <kbd className="ml-1 rounded bg-white/20 px-1.5 py-0.5 text-xs font-medium">Esc</kbd>
    </button>
  );
}
