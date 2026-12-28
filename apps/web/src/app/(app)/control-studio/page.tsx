import type { Metadata } from "next";
import Link from "next/link";
import { Suspense } from "react";
import { EyeControlPanel, PracticeBoard } from "@/components/eye/eye-control-panel";
import { LiveCameraPanel } from "@/components/camera/live-camera-panel";
import { PlatformNotice } from "@/components/app/platform-notice";
import { SystemControl } from "@/components/desktop/system-control";
import { DeviceCheck } from "@/components/device-check";
import { StatusBadge } from "@/components/status-badge";
import { Button } from "@/components/ui/button";
import type { BuildStatus } from "@/content/site-content";

export const metadata: Metadata = {
  title: "Control Studio",
  description:
    "Start your camera, see live face detection and check whether your device is ready for hands-free control with Frha AI. Runs in your browser.",
  alternates: { canonical: "/control-studio" },
};

const roadmap: { name: string; status: BuildStatus; phase: string }[] = [
  { name: "Live camera preview and camera selection", status: "available", phase: "Phase 2" },
  { name: "Face landmark detection with real status", status: "available", phase: "Phase 2" },
  { name: "Setup check for lighting and position", status: "available", phase: "Phase 3" },
  { name: "13-point eye calibration with honest quality score", status: "available", phase: "Phase 3" },
  { name: "Gaze pointer, snap-to-button, dwell selection", status: "available", phase: "Phase 3" },
  { name: "Blink, head and hand gesture actions", status: "available", phase: "Phases 4–6" },
  { name: "Voice commands in Hindi and English", status: "available", phase: "Phase 7" },
  { name: "Emergency stop for every input (Esc, button, “stop”)", status: "available", phase: "Phase 8" },
];

export default function ControlStudioPage() {
  return (
    <div className="mx-auto max-w-6xl px-4 py-8 sm:px-6 sm:py-10">
      <h1 className="text-2xl font-semibold text-fg sm:text-3xl">Control Studio</h1>
      <p className="mt-1 max-w-2xl text-muted">
        Start the camera, calibrate once, then turn on eye control. Everything runs on this device. Press Esc anytime to stop.
      </p>
      <div className="mt-6"><PlatformNotice /></div>
      <div className="mt-6 grid gap-6 lg:grid-cols-[1.5fr_0.9fr]">
        <div className="grid gap-6">
          <LiveCameraPanel />
          <PracticeBoard />
        </div>
        <div className="grid content-start gap-6">
        <Suspense fallback={null}>
          <EyeControlPanel />
        </Suspense>
        <SystemControl />
        <section aria-labelledby="coming" className="rounded-[var(--radius-card)] border border-line bg-surface">
          <h2 id="coming" className="border-b border-line px-5 py-4 font-display font-semibold text-fg">What Control Studio can do</h2>
          <ul className="divide-y divide-line">
            {roadmap.map((u) => (
              <li key={u.name} className="px-5 py-3.5">
                <p className="text-[0.9375rem] text-fg">{u.name}</p>
                <div className="mt-1.5 flex items-center gap-2">
                  <StatusBadge status={u.status} />
                  <span className="text-xs text-muted">{u.phase}</span>
                </div>
              </li>
            ))}
          </ul>
          <div className="border-t border-line p-5">
            <Button asChild variant="secondary" className="w-full">
              <Link href="/how-it-works">How tracking works</Link>
            </Button>
          </div>
        </section>
        </div>
      </div>
      <section aria-labelledby="device" className="mt-10">
        <h2 id="device" className="text-xl font-semibold text-fg">Device check</h2>
        <p className="mt-1 text-sm text-muted">Runs without turning anything on.</p>
        <DeviceCheck className="mt-4" />
      </section>
    </div>
  );
}
