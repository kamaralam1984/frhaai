"use client";

import { useEffect, useRef, useState } from "react";
import { Camera, CameraOff, Loader2, Square, VideoOff } from "lucide-react";
import { drawFaceOverlay } from "@/components/camera/face-overlay";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { useTracking } from "@/lib/engines/tracking-provider";
import { cn } from "@/lib/utils";

export const cameraErrorHelp: Record<string, string> = {
  PermissionDenied: "Click the camera icon in the address bar (or your browser's site settings), allow the camera, then press Start again.",
  NoCamera: "Plug in a webcam, or check that your laptop camera isn't disabled by a privacy switch.",
  CameraBusy: "Close video-call apps (Zoom, Meet, Teams) or other tabs using the camera, then try again.",
  Disconnected: "Reconnect the camera and press Start again.",
  CameraTimeout:
    "Mac: System Settings → Privacy & Security → Camera → turn on your browser, then restart the browser. Windows: Settings → Privacy → Camera. Also close Zoom, Teams, FaceTime or OBS if they're open, then press Try again.",
  InsecureContext: "Open the site over https:// or on localhost.",
  Unsupported: "Try the latest Chrome, Edge or Firefox.",
  WasmLoadFailed: "Check your internet connection and reload. The vision runtime is about 10 MB the first time.",
  ModelLoadFailed: "Reload the page. If it keeps failing, your browser may block WebAssembly.",
};

export function LiveCameraPanel({ showOverlayToggle = true, className }: { showOverlayToggle?: boolean; className?: string }) {
  const t = useTracking();
  const { subscribeFrame } = t;
  const videoRef = useRef<HTMLVideoElement>(null);
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const [overlay, setOverlay] = useState(true);
  const running = t.phase === "running";

  // Show the shared stream in this preview.
  useEffect(() => {
    const v = videoRef.current;
    if (!v) return;
    v.srcObject = t.stream;
    if (t.stream) void v.play().catch(() => {});
  }, [t.stream]);

  // Draw real landmarks for each frame.
  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    if (!overlay || !running) {
      drawFaceOverlay(canvas, null, { line: "", point: "" });
      return;
    }
    const line = getComputedStyle(document.documentElement).getPropertyValue("--accent").trim() || "#1769aa";
    return subscribeFrame((f) => drawFaceOverlay(canvas, f, { line, point: "#ffffff" }));
  }, [subscribeFrame, overlay, running]);

  return (
    <div className={cn("overflow-hidden rounded-[var(--radius-card)] border border-line bg-surface shadow-card", className)}>
      <div className="relative aspect-video bg-[#0b0f14]">
        {/* Mirrored like a selfie camera so movement feels natural */}
        <video
          ref={videoRef}
          playsInline
          muted
          aria-label="Live camera preview"
          className={cn("absolute inset-0 size-full -scale-x-100 object-cover transition-opacity", running ? "opacity-100" : "opacity-0")}
        />
        <canvas ref={canvasRef} aria-hidden className="pointer-events-none absolute inset-0 size-full -scale-x-100" />

        {!running && (
          <div className="absolute inset-0 flex flex-col items-center justify-center gap-3 p-6 text-center text-white">
            {t.phase === "starting" ? (
              <>
                <Loader2 aria-hidden className="size-8 animate-spin" />
                <p className="font-medium">{t.loadingModel ? "Loading face model (first time only)…" : "Starting camera…"}</p>
                <p className="text-sm text-white/70">Your browser may ask for camera permission.</p>
              </>
            ) : t.phase === "error" ? (
              <>
                <CameraOff aria-hidden className="size-8 text-[#ff9b9b]" />
                <p className="font-medium">{t.error?.message}</p>
                {t.error && cameraErrorHelp[t.error.code] && <p className="max-w-md text-sm text-white/75">{cameraErrorHelp[t.error.code]}</p>}
              </>
            ) : (
              <>
                <VideoOff aria-hidden className="size-8 text-white/60" />
                <p className="font-medium">Camera is off</p>
                <p className="max-w-sm text-sm text-white/70">Video is processed on this device and never uploaded.</p>
              </>
            )}
          </div>
        )}

        {running && (
          <div className="absolute left-3 top-3 flex flex-wrap gap-2">
            <span className={cn("inline-flex items-center gap-1.5 rounded-full px-2.5 py-1 text-xs font-medium text-white backdrop-blur", t.facePresent ? "bg-[#0f6a48]/85" : "bg-black/60")}>
              <span aria-hidden className={cn("size-1.5 rounded-full", t.facePresent ? "bg-[#6ee7b7]" : "bg-[#fca5a5]")} />
              {t.facePresent ? "Face detected" : "No face detected"}
            </span>
          </div>
        )}
      </div>

      <div className="flex flex-wrap items-center gap-3 border-t border-line p-4">
        {running ? (
          <Button variant="danger" onClick={() => void t.stop()}>
            <Square /> Stop camera
          </Button>
        ) : (
          <Button onClick={() => void t.start()} loading={t.phase === "starting"}>
            {t.phase !== "starting" && <Camera />} {t.phase === "error" ? "Try again" : "Start camera"}
          </Button>
        )}
        {t.devices.length > 1 && (
          <label className="flex items-center gap-2 text-sm text-muted">
            <span>Camera</span>
            <select
              className="h-10 max-w-48 rounded-[var(--radius-control)] border border-line-strong bg-surface px-3 text-sm text-fg"
              value={t.activeDevice ?? ""}
              onChange={(e) => void t.selectDevice(e.target.value)}
            >
              {t.devices.map((d) => (
                <option key={d.deviceId} value={d.deviceId}>
                  {d.label}
                </option>
              ))}
            </select>
          </label>
        )}
        {showOverlayToggle && (
          <label className="ml-auto flex cursor-pointer items-center gap-2 text-sm text-fg">
            <input type="checkbox" className="size-4 accent-[var(--accent)]" checked={overlay} onChange={(e) => setOverlay(e.target.checked)} />
            Show landmarks
          </label>
        )}
      </div>

      <dl className="grid grid-cols-2 gap-px border-t border-line bg-line text-sm sm:grid-cols-4" aria-live="polite">
        {[
          ["Camera", t.cameraStatus?.state === "running" ? `${t.cameraStatus.detail?.width ?? "?"}×${t.cameraStatus.detail?.height ?? "?"}` : (t.cameraStatus?.state ?? "off")],
          ["Face", running ? (t.facePresent ? "Detected" : "Not detected") : "—"],
          ["Tracking speed", running && t.faceStatus?.fps ? `${t.faceStatus.fps} fps` : "—"],
          ["Processing", running && t.faceStatus?.detail?.delegate ? `${t.faceStatus.detail.delegate} · ${t.faceStatus.latencyMs ?? "?"} ms` : "—"],
        ].map(([k, v]) => (
          <div key={k} className="bg-surface px-4 py-3">
            <dt className="text-xs text-muted">{k}</dt>
            <dd className="mt-0.5 font-medium tabular-nums text-fg">{v}</dd>
          </div>
        ))}
      </dl>
      {running && (
        <p className="border-t border-line px-4 py-2.5 text-xs text-muted">
          <Badge tone="success" className="mr-2">Live</Badge>
          Values above are measured from your camera right now. Press Esc to stop instantly.
        </p>
      )}
    </div>
  );
}
