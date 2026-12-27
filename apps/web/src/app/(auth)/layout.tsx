import Image from "next/image";
import { Logo } from "@/components/site/logo";
import { ThemeToggle } from "@/components/ui/theme-toggle";
import photo from "../../../public/images/laptop-at-home.jpg";

export default function AuthLayout({ children }: { children: React.ReactNode }) {
  return (
    <div className="grid min-h-dvh lg:grid-cols-2">
      <div className="flex flex-col">
        <header className="flex h-16 items-center justify-between px-4 sm:px-8">
          <Logo />
          <ThemeToggle />
        </header>
        <main id="main" tabIndex={-1} className="flex flex-1 items-center justify-center px-4 py-10 outline-none sm:px-8">
          <div className="w-full max-w-[400px]">{children}</div>
        </main>
      </div>
      <div className="relative hidden bg-surface-2 lg:block">
        <Image src={photo} alt="" fill priority placeholder="blur" sizes="50vw" className="object-cover" />
        <div className="absolute inset-x-8 bottom-8 rounded-[var(--radius-card)] bg-black/55 p-6 text-white backdrop-blur-sm">
          <p className="text-lg font-medium leading-snug">No account needed for the essentials.</p>
          <p className="mt-1.5 text-sm text-white/80">
            Accounts will only sync your settings between devices. Your camera never leaves your computer.
          </p>
        </div>
      </div>
    </div>
  );
}
