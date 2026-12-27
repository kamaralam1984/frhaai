"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { appNavGroups } from "@/components/app/app-nav";
import { cn } from "@/lib/utils";

export function AppNavList({ onNavigate }: { onNavigate?: () => void }) {
  const pathname = usePathname();
  return (
    <div className="grid gap-4">
      {appNavGroups.map((group) => (
        <div key={group.label}>
          <p className="px-3 pb-1 text-[0.6875rem] font-semibold uppercase tracking-wider text-muted">{group.label}</p>
    <ul className="grid gap-0.5">
      {group.items.map((item) => {
        const Icon = item.icon;
        const active = pathname === item.href;
        if (!item.available) {
          return (
            <li key={item.href}>
              <span
                aria-disabled="true"
                className="flex min-h-11 cursor-not-allowed items-center gap-3 rounded-[var(--radius-control)] px-3 text-[0.9375rem] text-muted/70"
              >
                <Icon aria-hidden className="size-[18px]" />
                <span className="flex-1">{item.label}</span>
                <span className="text-[0.6875rem] font-medium uppercase tracking-wide">{item.phase}</span>
                <span className="sr-only">, not available yet</span>
              </span>
            </li>
          );
        }
        return (
          <li key={item.href}>
            <Link
              href={item.href}
              onClick={onNavigate}
              aria-current={active ? "page" : undefined}
              className={cn(
                "flex min-h-10 items-center gap-3 rounded-[var(--radius-control)] px-3 text-[0.9375rem] transition-colors",
                active ? "bg-accent-soft font-medium text-accent" : "text-fg hover:bg-surface-2",
              )}
            >
              <Icon aria-hidden className="size-[18px]" />
              {item.label}
            </Link>
          </li>
        );
      })}
    </ul>
        </div>
      ))}
    </div>
  );
}
