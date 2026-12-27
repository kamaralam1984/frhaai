import { cn } from "@/lib/utils";

/**
 * Scroll reveal that never hides content if JavaScript fails.
 * A tiny inline script (lib/a11y-prefs.ts → bootScript) adds `js` to <html> and
 * sets `data-revealed` when the element enters the viewport. CSS in globals.css
 * does the fade-up. Reduced motion shows everything immediately.
 */
export function Reveal({
  children,
  delay = 0,
  className,
  as: Tag = "div",
  variant,
}: {
  children?: React.ReactNode;
  delay?: number;
  className?: string;
  as?: "div" | "li" | "section";
  variant?: "line" | "zoom";
}) {
  return (
    <Tag
      data-reveal={variant ?? ""}
      suppressHydrationWarning
      className={cn(className)}
      style={delay ? ({ "--reveal-delay": `${Math.round(delay * 1000)}ms` } as React.CSSProperties) : undefined}
    >
      {children}
    </Tag>
  );
}
