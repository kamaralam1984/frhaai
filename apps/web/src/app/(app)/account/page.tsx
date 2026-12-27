import type { Metadata } from "next";
import Link from "next/link";
import { AccountPanel } from "@/components/account/account-panel";
import { Button } from "@/components/ui/button";
import { authConfigured } from "@/lib/server/auth";
import { getSession } from "@/lib/server/session";

export const metadata: Metadata = { title: "Account", robots: { index: false } };
export const dynamic = "force-dynamic";

export default async function AccountPage() {
  const session = await getSession();
  return (
    <div className="mx-auto max-w-4xl px-4 py-8 sm:px-6 sm:py-10">
      <h1 className="text-2xl font-semibold text-fg sm:text-3xl">Account</h1>
      {session ? (
        <div className="mt-8"><AccountPanel user={{ name: session.user.name, email: session.user.email, role: (session.user as { role?: string }).role }} /></div>
      ) : (
        <div className="mt-6 rounded-[var(--radius-card)] border border-line bg-surface p-6">
          <p className="text-muted">
            {authConfigured() ? "Sign in to sync settings between devices. Everything works without an account too." : "Accounts aren't enabled on this server. Everything works in Guest Mode."}
          </p>
          {authConfigured() && (
            <div className="mt-4 flex gap-3">
              <Button asChild><Link href="/login?next=/account">Sign in</Link></Button>
              <Button asChild variant="secondary"><Link href="/register">Create account</Link></Button>
            </div>
          )}
        </div>
      )}
    </div>
  );
}
