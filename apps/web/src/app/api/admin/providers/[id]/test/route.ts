import { db } from "@/lib/server/db";
import { testProvider } from "@/lib/server/providers";
import { guard, requireAdmin } from "@/lib/server/session";

export const dynamic = "force-dynamic";

export async function POST(_req: Request, ctx: { params: Promise<{ id: string }> }) {
  return guard(async () => {
    const s = await requireAdmin();
    const { id } = await ctx.params;
    const r = await testProvider(id);
    await db().auditLog.create({ data: { actorId: s.user.id, action: "providers.test", target: id, meta: { ok: r.ok } } });
    return Response.json(r);
  });
}
