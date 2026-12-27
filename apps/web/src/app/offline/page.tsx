import type { Metadata } from "next";
import Link from "next/link";
import { WifiOff } from "lucide-react";
import { Logo } from "@/components/site/logo";
import { Button } from "@/components/ui/button";

export const metadata: Metadata = { title: "Offline", robots: { index: false } };

export default function OfflinePage() {
  return (
    <main id="main" className="flex min-h-dvh flex-col items-center justify-center gap-6 px-4 text-center">
      <Logo />
      <WifiOff aria-hidden className="size-10 text-muted" />
      <h1 className="text-3xl font-semibold text-fg">You&apos;re offline</h1>
      <p className="max-w-md text-muted">The communication board and eye keyboard still work if you&apos;ve opened them before on this device.</p>
      <div className="flex flex-col gap-3 sm:flex-row">
        <Button asChild size="lg"><Link href="/communicate">Communication board</Link></Button>
        <Button asChild size="lg" variant="secondary"><Link href="/eye-keyboard">Eye keyboard</Link></Button>
      </div>
    </main>
  );
}
