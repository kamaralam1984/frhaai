"use client";

import { CameraOff } from "lucide-react";
import { cameraErrorHelp } from "@/components/camera/live-camera-panel";
import { useTracking } from "@/lib/engines/tracking-provider";

/** Shows why the camera couldn't start (and how to fix it) on pages with their own preview. */
export function CameraErrorNote({ className = "" }: { className?: string }) {
  const t = useTracking();
  if (t.phase !== "error" || !t.error) return null;
  const help = cameraErrorHelp[t.error.code];
  return (
    <div role="alert" className={`flex gap-3 rounded-lg border border-error/40 bg-error-soft p-3 text-sm ${className}`}>
      <CameraOff aria-hidden className="mt-0.5 size-4 shrink-0 text-error-text" />
      <div>
        <p className="font-medium text-fg">{t.error.message}</p>
        {help && <p className="mt-1 text-muted">{help}</p>}
      </div>
    </div>
  );
}
