import { db } from "@/lib/server/db";
import { guard, requireUser } from "@/lib/server/session";

export const dynamic = "force-dynamic";

/** Permanently delete the account and all related data (cascades). */
export async function DELETE() {
  return guard(async () => {
    const s = await requireUser();
    await db().auditLog.create({ data: { action: "account.deleted", target: "user", meta: { at: new Date().toISOString() } } });
    await db().user.delete({ where: { id: s.user.id } });
    return Response.json({ ok: true });
  });
}
