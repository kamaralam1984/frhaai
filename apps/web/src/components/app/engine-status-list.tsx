"use client";

import Link from "next/link";
import { Camera, Eye, EyeOff, Hand, Mic, ScanFace, Smile } from "lucide-react";
import type { EngineStatus } from "@frha/engines/core";
import { Badge } from "@/components/ui/badge";
import { useTracking } from "@/lib/engines/tracking-provider";

function label(s: EngineStatus | null, enabled = true): { text: string; tone: "success" | "neutral" | "warning" | "error" | "accent" } {
  if (!enabled) return { text: "Off", tone: "neutral" };
  if (!s) return { text: "Not started", tone: "neutral" };
  switch (s.state) {
    case "running":
      return { text: s.fps ? `Running · ${s.fps} fps` : "Running", tone: "success" };
    case "paused":
      return { text: "Paused", tone: "warning" };
    case "error":
      return { text: s.error?.message ?? "Error", tone: "error" };
    case "initializing":
      return { text: "Starting…", tone: "accent" };
    default:
      return { text: "Stopped", tone: "neutral" };
  }
}

/** Real engine states from the running engines. Nothing here is simulated. */
export function EngineStatusList() {
  const t = useTracking();
  const rows = [
    { name: "Camera", icon: Camera, status: label(t.cameraStatus), href: "/camera-test" },
    { name: "Face detection", icon: ScanFace, status: t.phase === "running" ? { text: t.facePresent ? `Face detected · ${t.faceStatus?.fps ?? 0} fps` : "No face in view", tone: t.facePresent ? ("success" as const) : ("warning" as const) } : label(null), href: "/camera-test" },
    { name: "Eye tracking", icon: t.eyeControl ? Eye : EyeOff, status: t.eyeControl ? { text: "Eye control on", tone: "success" as const } : t.calibration ? { text: "Calibrated · off", tone: "neutral" as const } : { text: "Not calibrated", tone: "neutral" as const }, href: "/control-studio" },
    { name: "Blink", icon: Eye, status: label(t.blinkStatus, t.inputs.blink.enabled), href: "/blink-test" },
    { name: "Head & face", icon: Smile, status: label(t.faceMoveStatus, t.inputs.face.enabled), href: "/face-test" },
    { name: "Hands", icon: Hand, status: label(t.handStatus, t.inputs.hand.enabled), href: "/hand-test" },
    { name: "Voice", icon: Mic, status: t.voicePhase === "listening" ? { text: `Listening · ${t.voiceProcessing}`, tone: "success" as const } : t.voicePhase === "error" ? { text: t.voiceError ?? "Error", tone: "error" as const } : { text: t.inputs.voice.enabled ? "Microphone off" : "Off", tone: "neutral" as const }, href: "/voice" },
  ];
  return (
    <ul className="divide-y divide-line">
      {rows.map(({ name, icon: Icon, status, href }) => (
        <li key={name} className="flex items-center gap-3 py-3">
          <span className="inline-flex size-9 items-center justify-center rounded-lg bg-surface-2 text-muted"><Icon aria-hidden className="size-[18px]" /></span>
          <Link href={href} className="flex min-h-11 flex-1 items-center font-medium text-fg hover:text-accent">{name}</Link>
          <Badge tone={status.tone} className="max-w-[55%] truncate">{status.text}</Badge>
        </li>
      ))}
    </ul>
  );
}

export function ActiveModeLabel() {
  const t = useTracking();
  const modes = [t.eyeControl && "Eyes", t.inputs.blink.enabled && t.phase === "running" && "Blink", t.inputs.face.enabled && t.phase === "running" && "Head", t.inputs.hand.enabled && t.phase === "running" && "Hands", t.voicePhase === "listening" && "Voice"].filter(Boolean);
  return <span className="text-xs text-muted">Active: {modes.length ? modes.join(" + ") : "none"}{t.paused ? " · paused" : ""}</span>;
}

export function CalibrationSummary() {
  const { calibration } = useTracking();
  if (!calibration) {
    return (
      <div className="py-3">
        <p className="font-medium text-fg">No calibration on this device</p>
        <p className="mt-1 text-sm text-muted">Calibrate once to use the gaze pointer.</p>
        <Link href="/calibrate" className="mt-1 inline-flex min-h-11 items-center text-sm font-medium text-accent underline-offset-4 hover:underline">Calibrate now</Link>
      </div>
    );
  }
  const q = calibration.validation;
  return (
    <div className="py-3">
      <p className="font-medium text-fg">{q ? `${q.rating[0]!.toUpperCase()}${q.rating.slice(1)} accuracy · ${q.meanErrorPx}px average error` : "Calibrated (not validated)"}</p>
      <p className="mt-1 text-sm text-muted">{calibration.pointCount}-point calibration from {new Date(calibration.createdAt).toLocaleString()}</p>
      <Link href="/calibrate" className="mt-1 inline-flex min-h-11 items-center text-sm font-medium text-accent underline-offset-4 hover:underline">Recalibrate</Link>
    </div>
  );
}
