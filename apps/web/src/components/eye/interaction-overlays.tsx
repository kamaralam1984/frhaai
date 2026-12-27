"use client";

import { useEffect } from "react";
import { AlertTriangle, PauseCircle, Siren } from "lucide-react";
import { Button } from "@/components/ui/button";
import { useTracking } from "@/lib/engines/tracking-provider";

const actionNames: Record<string, string> = { sos: "Send an emergency alert" };

/** Confirmation for dangerous actions. Large targets so it works with eyes, voice ("haan"/"nahi"), keys or touch. */
export function ConfirmDialog() {
  const { pendingConfirm, resolveConfirm, subscribeVoiceCommand } = useTracking();
  useEffect(() => {
    if (!pendingConfirm) return;
    return subscribeVoiceCommand(() => {});
  }, [pendingConfirm, subscribeVoiceCommand]);
  if (!pendingConfirm) return null;
  return (
    <div className="fixed inset-0 z-[96] flex items-center justify-center bg-black/50 p-4" role="alertdialog" aria-modal="true" aria-labelledby="confirm-title" aria-describedby="confirm-desc">
      <div className="w-full max-w-lg rounded-[var(--radius-card)] bg-surface p-6 shadow-float">
        <AlertTriangle aria-hidden className="size-8 text-warning" />
        <h2 id="confirm-title" className="mt-3 text-xl font-semibold text-fg">{actionNames[pendingConfirm.action] ?? pendingConfirm.action}?</h2>
        <p id="confirm-desc" className="mt-1 text-muted">Requested by {pendingConfirm.source}. Confirm only if you meant it.</p>
        <div className="mt-6 grid grid-cols-2 gap-3">
          <Button size="lg" className="min-h-20 text-lg" onClick={() => resolveConfirm(true)}>Yes · हाँ</Button>
          <Button size="lg" variant="secondary" className="min-h-20 text-lg" onClick={() => resolveConfirm(false)} autoFocus>No · नहीं</Button>
        </div>
      </div>
    </div>
  );
}

/** Full-screen emergency alert with a loud local alarm. Esc or the big button cancels. */
export function SosOverlay() {
  const { sosActive, cancelSos } = useTracking();
  if (!sosActive) return null;
  return (
    <div className="fixed inset-0 z-[97] flex flex-col items-center justify-center gap-6 bg-[#b42318] p-6 text-center text-white" role="alertdialog" aria-modal="true" aria-labelledby="sos-title">
      <Siren aria-hidden className="size-16 animate-pulse" />
      <h2 id="sos-title" className="text-4xl font-bold sm:text-5xl">Help needed · मदद चाहिए</h2>
      <p className="max-w-xl text-lg text-white/90">An alarm is sounding on this device. Caregiver notifications will be sent here once a caregiver contact is set up (coming with accounts).</p>
      <button type="button" onClick={cancelSos} className="min-h-20 rounded-2xl bg-white px-10 text-xl font-bold text-[#b42318] shadow-float" autoFocus>
        I&apos;m OK — cancel · ठीक हूँ
      </button>
      <p className="text-sm text-white/80">Not a replacement for emergency services. In danger, call 112.</p>
    </div>
  );
}

export function PausedBanner() {
  const { paused, setPaused, eyeControl } = useTracking();
  if (!paused) return null;
  return (
    <div role="status" className="fixed left-1/2 top-3 z-[93] flex -translate-x-1/2 items-center gap-3 rounded-full bg-fg px-4 py-2 text-sm text-bg shadow-float" data-gaze-target>
      <PauseCircle aria-hidden className="size-4" />
      Actions paused{eyeControl ? " · look at the top-left corner to resume" : ""}
      <button type="button" onClick={() => setPaused(false)} className="rounded-full bg-bg px-3 py-1 font-medium text-fg">Resume</button>
    </div>
  );
}
