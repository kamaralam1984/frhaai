import Link from "next/link";
import { Logo } from "@/components/site/logo";
import { Button } from "@/components/ui/button";

export default function NotFound() {
  return (
    <main id="main" className="flex min-h-dvh flex-col items-center justify-center px-4 text-center">
      <Logo />
      <p className="mt-10 font-display text-sm font-semibold text-accent">404</p>
      <h1 className="mt-2 text-3xl font-semibold text-fg sm:text-4xl">This page doesn’t exist</h1>
      <p className="mt-3 max-w-md text-muted">The link may be old, or the page hasn’t been built yet.</p>
      <div className="mt-8 flex flex-col gap-3 sm:flex-row">
        <Button asChild size="lg"><Link href="/">Go home</Link></Button>
        <Button asChild size="lg" variant="secondary"><Link href="/features">See features</Link></Button>
      </div>
    </main>
  );
}
