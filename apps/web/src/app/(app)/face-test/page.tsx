import type { Metadata } from "next";
import { FaceTest } from "@/components/eye/face-test";

export const metadata: Metadata = { title: "Head & face gestures", robots: { index: false } };

export default function Page() {
  return (
    <div className="mx-auto max-w-6xl px-4 py-8 sm:px-6 sm:py-10">
      <h1 className="text-2xl font-semibold text-fg sm:text-3xl">Head & face gestures</h1>
      <p className="mt-1 max-w-2xl text-muted">Nod, turn, tilt, open your mouth or smile. Gestures are measured from your own neutral position and must be held briefly.</p>
      <div className="mt-8"><FaceTest /></div>
    </div>
  );
}
