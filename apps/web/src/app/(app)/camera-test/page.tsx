import type { Metadata } from "next";
import { LiveCameraPanel } from "@/components/camera/live-camera-panel";

export const metadata: Metadata = {
  title: "Camera test",
  description: "Test your webcam and live face detection. Runs entirely in your browser.",
  robots: { index: false, follow: true },
};

const checks = [
  "Allow the camera when your browser asks.",
  "Sit about an arm's length from the screen, face centred.",
  "Make sure your face is lit from the front, not from a window behind you.",
  "“Face detected” should turn green, and outlines should follow your eyes and lips.",
];

export default function CameraTestPage() {
  return (
    <div className="mx-auto max-w-6xl px-4 py-8 sm:px-6 sm:py-10">
      <h1 className="text-2xl font-semibold text-fg sm:text-3xl">Camera test</h1>
      <p className="mt-1 max-w-2xl text-muted">Check your camera and live face detection. Processing happens on this device; video is never uploaded or stored.</p>
      <div className="mt-8 grid gap-6 lg:grid-cols-[1.6fr_0.8fr]">
        <LiveCameraPanel />
        <aside className="rounded-[var(--radius-card)] border border-line bg-surface p-5">
          <h2 className="font-display font-semibold text-fg">For best results</h2>
          <ol className="mt-4 grid gap-3 text-[0.9375rem] text-muted">
            {checks.map((c, i) => (
              <li key={c} className="flex gap-3">
                <span className="inline-flex size-6 shrink-0 items-center justify-center rounded-full bg-accent-soft text-xs font-semibold text-accent">{i + 1}</span>
                {c}
              </li>
            ))}
          </ol>
        </aside>
      </div>
    </div>
  );
}
