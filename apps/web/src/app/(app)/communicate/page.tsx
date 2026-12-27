import type { Metadata } from "next";
import { CommunicationBoard } from "@/components/aac/communication-board";

export const metadata: Metadata = {
  title: "Communication board — speak with pictures in Hindi and English",
  description: "A free AAC communication board: picture tiles for everyday needs, feelings and pain, spoken aloud in Hindi or English. Works offline and with eye control.",
  alternates: { canonical: "/communicate" },
};

export default function Page() {
  return (
    <div className="mx-auto max-w-6xl px-4 py-6 sm:px-6 sm:py-8">
      <h1 className="text-2xl font-semibold text-fg sm:text-3xl">Communication board · बात करने का बोर्ड</h1>
      <p className="mt-1 max-w-2xl text-muted">Choose a tile and it is spoken aloud. Works without internet once loaded.</p>
      <div className="mt-6"><CommunicationBoard /></div>
    </div>
  );
}
