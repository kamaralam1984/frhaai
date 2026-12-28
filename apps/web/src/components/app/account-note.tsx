"use client";

import { authClient } from "@/lib/auth-client";

/** Sidebar footer: says truthfully whether the person is signed in. */
export function AccountNote() {
  const { data } = authClient.useSession();
  return data?.user ? (
    <>
      <p className="truncate font-medium text-fg">{data.user.name || data.user.email}</p>
      <p className="mt-1 leading-relaxed">Signed in. Save or load your settings from Account.</p>
    </>
  ) : (
    <>
      <p className="font-medium text-fg">Guest mode</p>
      <p className="mt-1 leading-relaxed">Settings are saved in this browser only.</p>
    </>
  );
}
