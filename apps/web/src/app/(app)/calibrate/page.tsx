"use client";

import { useRouter } from "next/navigation";
import { CalibrationFlow } from "@/components/eye/calibration-flow";

export default function CalibratePage() {
  const router = useRouter();
  return (
    <div className="mx-auto max-w-4xl px-4 py-8 sm:px-6 sm:py-10">
      <h1 className="text-2xl font-semibold text-fg sm:text-3xl">Eye calibration</h1>
      <p className="mt-1 max-w-2xl text-muted">Teaches Frha AI how your eyes map to this screen. Saved in this browser for this screen size.</p>
      <div className="mt-8">
        <CalibrationFlow onDone={() => router.push("/control-studio?eye=1")} />
      </div>
    </div>
  );
}
