import type { Metadata } from "next";
import { HandTest } from "@/components/eye/hand-test";

export const metadata: Metadata = { title: "Hand gestures", robots: { index: false } };

export default function Page() {
  return (
    <div className="mx-auto max-w-6xl px-4 py-8 sm:px-6 sm:py-10">
      <h1 className="text-2xl font-semibold text-fg sm:text-3xl">Hand gestures</h1>
      <p className="mt-1 max-w-2xl text-muted">Open palm, fist, thumbs up, pointing, two fingers and swipes, recognised on this device.</p>
      <div className="mt-8"><HandTest /></div>
    </div>
  );
}
