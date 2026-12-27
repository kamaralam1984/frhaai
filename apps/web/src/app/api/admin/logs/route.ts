import { db } from "@/lib/server/db";
import { guard, requireAdmin } from "@/lib/server/session";

export const dynamic = "force-dynamic";

export async function GET() {
  return guard(async () => {
    await requireAdmin();
    const logs = await db().auditLog.findMany({ orderBy: { createdAt: "desc" }, take: 200, include: { actor: { select: { email: true } } } });
    return Response.json({ logs });
  });
}
