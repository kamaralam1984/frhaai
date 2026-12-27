import type { Metadata } from "next";
import Link from "next/link";
import { Accessibility, ArrowRight, Camera, Eye, Hand, History, Mic, ScanFace, Sparkles } from "lucide-react";
import { DeviceInfo } from "@/components/app/device-info";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";

export const metadata: Metadata = {
  title: "Dashboard",
  robots: { index: false, follow: true },
};

/**
 * Engine availability. Live running status appears inside Camera Test / Control Studio.
 * From Phase 2 on, this list is driven by each engine’s real EngineStatus.
 */
const engines: { name: string; icon: typeof Camera; phase: string; ready?: boolean }[] = [
  { name: "Camera", icon: Camera, phase: "Phase 2", ready: true },
  { name: "Face detection", icon: ScanFace, phase: "Phase 2", ready: true },
  { name: "Eye tracking", icon: Eye, phase: "Phase 3" },
  { name: "Hand tracking", icon: Hand, phase: "Phase 6" },
  { name: "Voice", icon: Mic, phase: "Phase 7" },
];

function Panel({ title, action, children, className }: { title: string; action?: React.ReactNode; children: React.ReactNode; className?: string }) {
  return (
    <section aria-label={title} className={`rounded-[var(--radius-card)] border border-line bg-surface ${className ?? ""}`}>
      <div className="flex items-center justify-between gap-3 border-b border-line px-5 py-3.5">
        <h2 className="text-[0.9375rem] font-semibold text-fg">{title}</h2>
        {action}
      </div>
      <div className="px-5 py-3">{children}</div>
    </section>
  );
}

export default function DashboardPage() {
  return (
    <div className="mx-auto max-w-6xl px-4 py-8 sm:px-6 sm:py-10">
      <div className="flex flex-col gap-4 sm:flex-row sm:items-end sm:justify-between">
        <div>
          <h1 className="text-2xl font-semibold text-fg sm:text-3xl">Dashboard</h1>
          <p className="mt-1 text-muted">Live status of every input engine on this device.</p>
        </div>
        <Button asChild>
          <Link href="/control-studio">Open Control Studio <ArrowRight /></Link>
        </Button>
      </div>

      <div className="mt-8 grid gap-5 lg:grid-cols-3">
        <Panel title="Input engines" className="lg:col-span-2" action={<span className="text-xs text-muted">Active mode: none</span>}>
          <ul className="divide-y divide-line">
            {engines.map(({ name, icon: Icon, phase, ready }) => (
              <li key={name} className="flex items-center gap-3 py-3">
                <span className="inline-flex size-9 items-center justify-center rounded-lg bg-surface-2 text-muted">
                  <Icon aria-hidden className="size-[18px]" />
                </span>
                <span className="flex-1 font-medium text-fg">{name}</span>
                {ready ? (
                  <Link href="/camera-test" className="text-sm font-medium text-accent underline-offset-4 hover:underline">Available · Test now</Link>
                ) : (
                  <Badge tone="neutral">Not built yet · {phase}</Badge>
                )}
              </li>
            ))}
          </ul>
        </Panel>

        <Panel title="Calibration">
          <div className="py-3">
            <p className="font-medium text-fg">No calibration on this device</p>
            <p className="mt-1 text-sm leading-relaxed text-muted">
              Eye calibration arrives with eye tracking in Phase 3. Profiles will be saved in this browser.
            </p>
          </div>
        </Panel>

        <Panel title="Quick actions">
          <ul className="grid gap-1 py-1">
            {[
              { href: "/control-studio", label: "Run the device check", icon: Sparkles },
              { href: "/accessibility", label: "Display and accessibility settings", icon: Accessibility },
              { href: "/how-it-works", label: "How eye tracking works", icon: Eye },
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

        <Panel title="Recent activity">
          <div className="flex flex-col items-center py-8 text-center">
            <History aria-hidden className="size-8 text-muted/60" />
            <p className="mt-3 font-medium text-fg">No activity yet</p>
            <p className="mt-1 max-w-56 text-sm text-muted">Commands you perform with eyes, gestures or voice will appear here.</p>
          </div>
        </Panel>

        <Panel title="This device">
          <DeviceInfo />
        </Panel>
      </div>
    </div>
  );
}
