import type { Metadata } from "next";
import { BlinkTest } from "@/components/eye/blink-test";

export const metadata: Metadata = { title: "Blink test", robots: { index: false } };

export default function BlinkTestPage() {
  return (
    <div className="mx-auto max-w-6xl px-4 py-8 sm:px-6 sm:py-10">
      <h1 className="text-2xl font-semibold text-fg sm:text-3xl">Blink test</h1>
      <p className="mt-1 max-w-2xl text-muted">See your blink signal live, try deliberate blink gestures, and choose what they do. Normal blinking never clicks.</p>
      <div className="mt-8">
        <BlinkTest />
      </div>
    </div>
  );
}
