"use client";

import { useEffect } from "react";
import { Button } from "@/components/ui/button";

export default function GlobalError({ error, reset }: { error: Error & { digest?: string }; reset: () => void }) {
  useEffect(() => {
    console.error(error);
  }, [error]);
  return (
    <main id="main" className="flex min-h-[70dvh] flex-col items-center justify-center px-4 text-center">
      <h1 className="text-2xl font-semibold text-fg">Something went wrong</h1>
      <p className="mt-2 max-w-md text-muted">An unexpected error occurred. You can try again; if it keeps happening, please tell us.</p>
      <Button className="mt-6" onClick={reset}>Try again</Button>
    </main>
  );
}
