import type { Metadata } from "next";
import { SetupWizard } from "@/components/settings/setup-wizard";

export const metadata: Metadata = { title: "Guided setup", robots: { index: false } };

export default function Page() {
  return (
    <div className="mx-auto max-w-5xl px-4 py-8 sm:px-6 sm:py-10">
      <h1 className="text-2xl font-semibold text-fg sm:text-3xl">Guided setup</h1>
      <p className="mt-1 max-w-2xl text-muted">For the person using Frha AI, or a family member, nurse or therapist setting it up for them.</p>
      <div className="mt-8"><SetupWizard /></div>
    </div>
  );
}
