"use client";

import * as Dialog from "@radix-ui/react-dialog";
import { useState } from "react";
import { Menu, X } from "lucide-react";
import { AppNavList } from "@/components/app/app-sidebar";
import { Logo } from "@/components/site/logo";

export function AppMobileNav() {
  const [open, setOpen] = useState(false);
  return (
    <Dialog.Root open={open} onOpenChange={setOpen}>
      <Dialog.Trigger asChild>
        <button type="button" aria-label="Open navigation" className="inline-flex size-11 shrink-0 items-center justify-center rounded-[var(--radius-control)] hover:bg-surface-2 lg:hidden">
          <Menu className="size-5" />
        </button>
      </Dialog.Trigger>
      <Dialog.Portal>
        <Dialog.Overlay className="fixed inset-0 z-50 bg-black/40" />
        <Dialog.Content className="fixed inset-y-0 left-0 z-50 flex w-[min(20rem,85vw)] flex-col bg-surface shadow-float">
          <div className="flex h-16 items-center justify-between border-b border-line px-4">
            <Logo />
            <Dialog.Close asChild>
              <button type="button" aria-label="Close navigation" className="inline-flex size-10 items-center justify-center rounded-[var(--radius-control)] hover:bg-surface-2">
                <X className="size-5" />
              </button>
            </Dialog.Close>
          </div>
          <Dialog.Title className="sr-only">App navigation</Dialog.Title>
          <Dialog.Description className="sr-only">Move between app sections</Dialog.Description>
          <nav aria-label="App" className="flex-1 overflow-y-auto p-3">
            <AppNavList onNavigate={() => setOpen(false)} />
          </nav>
        </Dialog.Content>
      </Dialog.Portal>
    </Dialog.Root>
  );
}
