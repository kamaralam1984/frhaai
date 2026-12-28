import "server-only";
import { db } from "@/lib/server/db";

export const FLAGS = [
  { key: "registration", label: "Allow new account sign-ups", default: true },
  { key: "sync", label: "Settings sync for signed-in users", default: true },
  { key: "cloud-ai", label: "Optional cloud AI features (also needs Paid/Auto mode)", default: false },
] as const;

export type FlagKey = (typeof FLAGS)[number]["key"];

/** Current value of an admin switch (its default until an admin changes it). */
export async function flagOn(key: FlagKey): Promise<boolean> {
  const row = await db().featureFlag.findUnique({ where: { key } });
  return row?.enabled ?? FLAGS.find((f) => f.key === key)!.default;
}
