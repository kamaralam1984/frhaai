import type { Metadata } from "next";
import Link from "next/link";
import { A11ySettingsPanel } from "@/components/a11y-settings-panel";

export const metadata: Metadata = { title: "Accessibility settings", robots: { index: false } };

export default function Page() {
  return (
    <div className="mx-auto max-w-4xl px-4 py-8 sm:px-6 sm:py-10">
      <h1 className="text-2xl font-semibold text-fg sm:text-3xl">Accessibility settings</h1>
      <p className="mt-1 max-w-2xl text-muted">
        Text size, contrast, motion and button size. Pointer size and dwell time are in{" "}
        <Link href="/control-studio" className="font-medium text-accent underline-offset-4 hover:underline">Control Studio</Link>.
      </p>
      <div className="mt-8"><A11ySettingsPanel /></div>
    </div>
  );
}
