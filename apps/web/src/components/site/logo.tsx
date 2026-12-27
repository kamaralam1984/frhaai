import Link from "next/link";
import { cn } from "@/lib/utils";

/** Wordmark + mark: an eye whose iris is a cursor dot — simple, legible at 16px. */
/**
 * `alive` makes the eye blink every few seconds (with an occasional double blink)
 * and the iris glance left and right. Static under reduced motion (see globals.css).
 */
export function LogoMark({ className, alive = false }: { className?: string; alive?: boolean }) {
  return (
    <svg viewBox="0 0 32 32" aria-hidden className={cn("size-8", className)}>
      <rect width="32" height="32" rx="9" fill="var(--accent)" />
      <g className={alive ? "frha-eye-blink" : undefined}>
        <path
          d="M5.5 16c2.8-4.6 6.3-6.9 10.5-6.9s7.7 2.3 10.5 6.9c-2.8 4.6-6.3 6.9-10.5 6.9S8.3 20.6 5.5 16Z"
          fill="none"
          stroke="var(--on-accent)"
          strokeWidth="2"
          strokeLinejoin="round"
        />
        <circle className={alive ? "frha-eye-look" : undefined} cx="16" cy="16" r="3.4" fill="var(--on-accent)" />
      </g>
    </svg>
  );
}

export function Logo({ className, alive = true }: { className?: string; alive?: boolean }) {
  return (
    <Link href="/" className={cn("group inline-flex min-h-11 shrink-0 items-center gap-2 rounded-md sm:gap-2.5", className)} aria-label="Frha AI home">
      <LogoMark alive={alive} />
      <span className="whitespace-nowrap font-display text-[1.0625rem] font-semibold tracking-tight text-fg">
        Frha <span className="text-accent">AI</span>
      </span>
    </Link>
  );
}
