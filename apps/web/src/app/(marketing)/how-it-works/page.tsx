import type { Metadata } from "next";
import Link from "next/link";
import { PageHeader } from "@/components/page-header";
import { Prose } from "@/components/prose";
import { Button } from "@/components/ui/button";
import { Container } from "@/components/ui/container";
import { howItWorks } from "@/content/site-content";

export const metadata: Metadata = {
  title: "How webcam eye tracking works",
  description:
    "How Frha AI turns an ordinary webcam into a hands-free controller: on-device face landmarks, personal calibration, smoothing, snap-to-button and safe blink detection.",
  alternates: { canonical: "/how-it-works" },
};

export default function HowItWorksPage() {
  return (
    <>
      <PageHeader
        eyebrow="How it works"
        title="How an ordinary webcam becomes a hands-free controller"
        description="A plain-language explanation of the technology, including what it can and cannot do."
      />
      <Container className="py-16 sm:py-20">
        <ol className="grid gap-px overflow-hidden rounded-[var(--radius-card)] border border-line bg-line sm:grid-cols-2 lg:grid-cols-4">
          {howItWorks.map((s) => (
            <li key={s.step} className="bg-surface p-6">
              <span className="font-display text-sm font-semibold text-accent">{s.step}</span>
              <h2 className="mt-3 text-lg font-semibold text-fg">{s.title}</h2>
              <p className="mt-2 leading-relaxed text-muted">{s.body}</p>
            </li>
          ))}
        </ol>

        <Prose className="mt-16">
          <h2>1. Finding your face, on your device</h2>
          <p>
            The camera image is analysed inside your browser by an open-source vision model (Google MediaPipe). It
            finds 478 points on your face, including the edges of your eyelids and the centre of each iris, many times
            per second. The video never leaves your computer.
          </p>
          <h2>2. Turning eye position into a point on the screen</h2>
          <p>
            Face points alone don’t tell us where on the screen you are looking. That depends on your eyes, your screen
            size and where the camera sits. So we ask you to look at a few dots, and a small personal model learns how
            your eye position maps to the screen. We measure how far off it is on extra test dots and show you that
            number honestly. Every time you confirm a selection, the model gets a little better.
          </p>
          <h2>3. Making the pointer steady and easy to use</h2>
          <p>
            Eyes naturally jitter. A smoothing filter keeps the pointer calm when you hold your gaze and responsive when
            you look somewhere new. The pointer snaps to the nearest button, and small links can be magnified before
            selection, so you don’t need pixel-perfect accuracy.
          </p>
          <h2>4. Selecting safely</h2>
          <p>
            You can select by resting your gaze (dwell), a deliberate blink pattern, a head gesture, a hand gesture or
            your voice. Ordinary blinks are ignored. Every action has a cooldown, conflicting inputs are resolved by
            safety rules, and sensitive actions ask for confirmation. An emergency stop turns everything off instantly.
          </p>
          <h2>What webcam tracking can’t do</h2>
          <ul>
            <li>It is less precise than dedicated infrared eye trackers. Expect button-level accuracy, not pixel-level.</li>
            <li>Big head movements, very dim light or strong reflections on glasses reduce accuracy until you recalibrate.</li>
            <li>A website can only control itself. Other websites need the browser extension, and desktop apps need the planned desktop app.</li>
          </ul>
        </Prose>
        <Button asChild size="lg" className="mt-6">
          <Link href="/control-studio">Check your device</Link>
        </Button>
      </Container>
    </>
  );
}
