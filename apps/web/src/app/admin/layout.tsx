import Link from "next/link";
import { redirect } from "next/navigation";
import { Logo } from "@/components/site/logo";
import { ThemeToggle } from "@/components/ui/theme-toggle";
import { getSession } from "@/lib/server/session";

export const dynamic = "force-dynamic";
export const metadata = { title: "Admin", robots: { index: false, follow: false } };

const nav = [
  { href: "/admin", label: "Overview" },
  { href: "/admin/users", label: "Users" },
  { href: "/admin/providers", label: "Providers & API keys" },
  { href: "/admin/usage", label: "Usage" },
  { href: "/admin/subscriptions", label: "Subscriptions" },
  { href: "/admin/settings", label: "Settings" },
  { href: "/admin/logs", label: "Logs" },
];

/** Role-gated: only signed-in admins reach any /admin page. */
export default async function AdminLayout({ children }: { children: React.ReactNode }) {
  const session = await getSession();
  if (!session) redirect("/login?next=/admin");
  if ((session.user as { role?: string }).role !== "admin") redirect("/dashboard");
  return (
    <div className="min-h-dvh">
      <header className="flex h-16 items-center justify-between gap-3 border-b border-line bg-surface px-4 sm:px-6">
        <div className="flex items-center gap-3"><Logo /><span className="rounded-full bg-accent-soft px-2.5 py-0.5 text-xs font-semibold text-accent">Admin</span></div>
        <div className="flex items-center gap-2"><ThemeToggle /><Link href="/dashboard" className="text-sm text-muted hover:text-fg">Back to app</Link></div>
      </header>
      <div className="mx-auto grid max-w-6xl gap-6 px-4 py-8 sm:px-6 lg:grid-cols-[13rem_1fr]">
        <nav aria-label="Admin"><ul className="grid gap-1">{nav.map((n) => <li key={n.href}><Link href={n.href} className="block rounded-[var(--radius-control)] px-3 py-2 text-sm text-fg hover:bg-surface-2">{n.label}</Link></li>)}</ul></nav>
        <main id="main" tabIndex={-1} className="min-w-0 outline-none">{children}</main>
      </div>
    </div>
  );
}
