import type { Metadata } from "next";
import Link from "next/link";
import { ArrowRight, Keyboard, MessageSquareText, Settings2, Wand2 } from "lucide-react";
import { DeviceInfo } from "@/components/app/device-info";
import { ActiveModeLabel, CalibrationSummary, EngineStatusList } from "@/components/app/engine-status-list";
import { ActivityLog } from "@/components/eye/activity-log";
import { RoutineSuggestion } from "@/components/memory/routine-suggestion";
import { Button } from "@/components/ui/button";

export const metadata: Metadata = { title: "Dashboard", robots: { index: false, follow: true } };

function Panel({ title, action, children, className }: { title: string; action?: React.ReactNode; children: React.ReactNode; className?: string }) {
  return (
    <section aria-label={title} className={`rounded-[var(--radius-card)] border border-line bg-surface ${className ?? ""}`}>
      <div className="flex items-center justify-between gap-3 border-b border-line px-5 py-3.5">
        <h2 className="text-[0.9375rem] font-semibold text-fg">{title}</h2>
        {action}
      </div>
      <div className="px-5 py-2">{children}</div>
    </section>
  );
}

export default function DashboardPage() {
  return (
    <div className="mx-auto max-w-6xl px-4 py-8 sm:px-6 sm:py-10">
      <div className="flex flex-col gap-4 sm:flex-row sm:items-end sm:justify-between">
        <div>
          <h1 className="text-2xl font-semibold text-fg sm:text-3xl">Dashboard</h1>
          <p className="mt-1 text-muted">Live status of every input on this device.</p>
        </div>
        <Button asChild>
          <Link href="/control-studio">Open Control Studio <ArrowRight /></Link>
        </Button>
      </div>
      <div className="mt-6"><RoutineSuggestion /></div>
      <div className="mt-6 grid gap-5 lg:grid-cols-3">
        <Panel title="Inputs" className="lg:col-span-2" action={<ActiveModeLabel />}>
          <EngineStatusList />
        </Panel>
        <Panel title="Calibration"><CalibrationSummary /></Panel>
        <Panel title="Quick actions">
          <ul className="grid gap-1 py-1">
            {[
              { href: "/communicate", label: "Communication board", icon: MessageSquareText },
              { href: "/eye-keyboard", label: "Eye keyboard", icon: Keyboard },
              { href: "/settings/gestures", label: "Gesture settings", icon: Settings2 },
              { href: "/setup", label: "Guided setup", icon: Wand2 },
            ].map(({ href, label, icon: Icon }) => (
              <li key={href}>
                <Link href={href} className="flex min-h-11 items-center gap-3 rounded-[var(--radius-control)] px-2 text-[0.9375rem] text-fg transition-colors hover:bg-surface-2">
                  <Icon aria-hidden className="size-[18px] text-accent" />
                  {label}
                </Link>
              </li>
            ))}
          </ul>
        </Panel>
        <Panel title="Recent activity" className="lg:col-span-1"><ActivityLog limit={8} compact /></Panel>
        <Panel title="This device"><DeviceInfo /></Panel>
      </div>
    </div>
  );
}
