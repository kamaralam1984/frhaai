import type { Metadata } from "next";
import { EyeKeyboard } from "@/components/keyboard/eye-keyboard";

export const metadata: Metadata = {
  title: "Eye keyboard — type with your eyes in Hindi and English",
  description: "A large-key virtual keyboard for gaze, blink, switch or voice typing, with Hindi and English layouts, word predictions and read-aloud.",
  alternates: { canonical: "/eye-keyboard" },
};

export default function Page() {
  return (
    <div className="mx-auto max-w-6xl px-4 py-6 sm:px-6 sm:py-8">
      <h1 className="text-2xl font-semibold text-fg sm:text-3xl">Eye keyboard · आँखों से टाइप करें</h1>
      <p className="mt-1 max-w-2xl text-muted">Large keys work with eye control (close both eyes twice), scanning, a mouse or touch. Your words are learned on this device to improve suggestions.</p>
      <div className="mt-6"><EyeKeyboard /></div>
    </div>
  );
}
