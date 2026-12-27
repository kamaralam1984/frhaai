"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { useEffect, useState } from "react";
import { Sparkles } from "lucide-react";
import { routineSuggestion } from "@/lib/memory/learning";

const names: Record<string, string> = { "/communicate": "Communication board", "/eye-keyboard": "Eye keyboard", "/control-studio": "Control Studio", "/smart-browser": "Smart browser", "/voice": "Voice", "/dashboard": "Dashboard" };

/** “You usually open X around now” — from opt-in, on-device routine learning. */
export function RoutineSuggestion() {
  const pathname = usePathname();
  const [s, setS] = useState<{ path: string; count: number } | null>(null);
  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect -- read learned routine for this hour
    setS(routineSuggestion(pathname));
  }, [pathname]);
  if (!s) return null;
  return (
    <div className="flex items-center gap-3 rounded-[var(--radius-card)] border border-accent/25 bg-accent-soft p-4 text-sm">
      <Sparkles aria-hidden className="size-5 shrink-0 text-accent" />
      <p className="flex-1 text-fg">You often open <b>{names[s.path] ?? s.path}</b> around this time.</p>
      <Link href={s.path} className="font-medium text-accent underline-offset-4 hover:underline">Open</Link>
    </div>
  );
}
