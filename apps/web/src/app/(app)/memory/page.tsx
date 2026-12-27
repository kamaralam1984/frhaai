import type { Metadata } from "next";
import { MemoryPage } from "@/components/memory/memory-page";

export const metadata: Metadata = { title: "My AI memory", robots: { index: false } };

export default function Page() {
  return (
    <div className="mx-auto max-w-6xl px-4 py-8 sm:px-6 sm:py-10">
      <h1 className="text-2xl font-semibold text-fg sm:text-3xl">My AI memory · मेरी AI मेमोरी</h1>
      <p className="mt-1 max-w-2xl text-muted">See, control and delete everything Frha AI learns. Learning is off until you turn it on, and it all stays on this device.</p>
      <div className="mt-8"><MemoryPage /></div>
    </div>
  );
}
