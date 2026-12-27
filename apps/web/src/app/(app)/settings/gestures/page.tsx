import type { Metadata } from "next";
import { GestureSettings } from "@/components/settings/gesture-settings";

export const metadata: Metadata = { title: "Gesture settings", robots: { index: false } };

export default function Page() {
  return (
    <div className="mx-auto max-w-6xl px-4 py-8 sm:px-6 sm:py-10">
      <h1 className="text-2xl font-semibold text-fg sm:text-3xl">Gesture settings</h1>
      <p className="mt-1 max-w-2xl text-muted">Choose what each gesture does. Frha AI warns you about risky or conflicting assignments.</p>
      <div className="mt-8"><GestureSettings /></div>
    </div>
  );
}
