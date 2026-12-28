import Link from "next/link";
import { AppMobileNav } from "@/components/app/app-mobile-nav";
import { AppNavList } from "@/components/app/app-sidebar";
import { Logo } from "@/components/site/logo";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { ThemeToggle } from "@/components/ui/theme-toggle";
import { ActionToast } from "@/components/eye/action-toast";
import { ConfirmDialog, PausedBanner, SosOverlay } from "@/components/eye/interaction-overlays";
import { SystemControlRunner } from "@/components/desktop/system-control";
import { AccountNote } from "@/components/app/account-note";
import { GazeCursor } from "@/components/eye/gaze-cursor";
import { TrackingStopButton } from "@/components/eye/tracking-stop-button";
import { TrackingProvider } from "@/lib/engines/tracking-provider";
import { MemoryProvider } from "@/lib/memory/memory-provider";

export default function AppLayout({ children }: { children: React.ReactNode }) {
  return (
    <TrackingProvider>
    <MemoryProvider>
    <div className="flex min-h-dvh">
      <aside className="sticky top-0 hidden h-dvh w-64 shrink-0 flex-col border-r border-line bg-surface lg:flex">
        <div className="flex h-16 items-center px-5">
          <Logo />
        </div>
        <nav aria-label="App" className="flex-1 overflow-y-auto px-3 py-4">
          <AppNavList />
        </nav>
        <div className="border-t border-line p-4 text-sm text-muted">
          <AccountNote />
        </div>
      </aside>
      <div className="flex min-w-0 flex-1 flex-col">
        <header className="sticky top-0 z-30 flex h-16 items-center justify-between gap-3 border-b border-line bg-bg/90 px-4 backdrop-blur-md sm:px-6">
          <div className="flex items-center gap-2">
            <AppMobileNav />
            <div className="lg:hidden"><Logo /></div>
            <Badge tone="accent" className="hidden sm:inline-flex">Early access</Badge>
          </div>
          <div className="flex items-center gap-1.5">
            <ThemeToggle />
            <Button asChild variant="secondary" size="sm">
              <Link href="/account">Account</Link>
            </Button>
          </div>
        </header>
        <main id="main" tabIndex={-1} className="flex-1 outline-none">
          {children}
        </main>
      </div>
    </div>
    <GazeCursor />
    <SystemControlRunner />
    <TrackingStopButton />
    <ActionToast />
    <PausedBanner />
    <ConfirmDialog />
    <SosOverlay />
    </MemoryProvider>
    </TrackingProvider>
  );
}
