import { db } from "@/lib/server/db";
import { guard, requireAdmin } from "@/lib/server/session";

export const dynamic = "force-dynamic";

export async function GET() {
  return guard(async () => {
    await requireAdmin();
    const since = new Date(Date.now() - 30 * 24 * 3600 * 1000);
    const byProvider = await db().usageRecord.groupBy({ by: ["providerId"], where: { createdAt: { gte: since } }, _sum: { units: true, costUsd: true }, _count: { _all: true } });
    const failures = await db().usageRecord.count({ where: { createdAt: { gte: since }, ok: false } });
    const users = await db().user.count();
    const verified = await db().user.count({ where: { emailVerified: true } });
    const orgs = await db().subscription.count({ where: { plan: "organisation" } });
    return Response.json({ since, byProvider, failures, users, verified, orgs });
  });
}
