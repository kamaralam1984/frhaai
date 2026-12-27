import { z } from "zod";
import { db } from "@/lib/server/db";
import { FLAGS } from "@/lib/server/flags";
import { guard, requireAdmin } from "@/lib/server/session";

export const dynamic = "force-dynamic";


export async function GET() {
  return guard(async () => {
    await requireAdmin();
    const rows = await db().featureFlag.findMany();
    return Response.json({ flags: FLAGS.map((f) => ({ ...f, enabled: rows.find((r) => r.key === f.key)?.enabled ?? f.default })) });
  });
}

const Body = z.object({ key: z.enum(["registration", "sync", "cloud-ai"]), enabled: z.boolean() });

export async function PUT(req: Request) {
  return guard(async () => {
    const s = await requireAdmin();
    const parsed = Body.safeParse(await req.json().catch(() => null));
    if (!parsed.success) return Response.json({ error: "Invalid input" }, { status: 400 });
    await db().featureFlag.upsert({ where: { key: parsed.data.key }, create: parsed.data, update: { enabled: parsed.data.enabled } });
    await db().auditLog.create({ data: { actorId: s.user.id, action: "settings.flag", target: parsed.data.key, meta: { enabled: parsed.data.enabled } } });
    return Response.json({ ok: true });
  });
}
