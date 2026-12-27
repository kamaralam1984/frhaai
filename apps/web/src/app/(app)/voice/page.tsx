import type { Metadata } from "next";
import { VoicePanel } from "@/components/eye/voice-panel";

export const metadata: Metadata = { title: "Voice commands", robots: { index: false } };

export default function Page() {
  return (
    <div className="mx-auto max-w-6xl px-4 py-8 sm:px-6 sm:py-10">
      <h1 className="text-2xl font-semibold text-fg sm:text-3xl">Voice commands · आवाज़ से चलाएँ</h1>
      <p className="mt-1 max-w-2xl text-muted">Speak in Hindi or English. Frha AI always shows whether speech is processed in the cloud or on this device.</p>
      <div className="mt-8"><VoicePanel /></div>
    </div>
  );
}
