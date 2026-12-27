import { z } from "zod";
import { db } from "@/lib/server/db";
import { guard, requireAdmin } from "@/lib/server/session";

export const dynamic = "force-dynamic";

export async function GET(req: Request) {
  return guard(async () => {
    await requireAdmin();
    const q = new URL(req.url).searchParams.get("q")?.trim() ?? "";
    const users = await db().user.findMany({
      where: q ? { OR: [{ email: { contains: q, mode: "insensitive" } }, { name: { contains: q, mode: "insensitive" } }] } : undefined,
      orderBy: { createdAt: "desc" },
      take: 100,
      select: { id: true, name: true, email: true, emailVerified: true, role: true, banned: true, createdAt: true, subscription: { select: { plan: true, status: true } } },
    });
    const total = await db().user.count();
    return Response.json({ users, total });
  });
}

const Patch = z.object({ id: z.string().min(1), role: z.enum(["user", "admin"]).optional(), banned: z.boolean().optional(), plan: z.enum(["personal", "organisation"]).optional() });

export async function PATCH(req: Request) {
  return guard(async () => {
    const s = await requireAdmin();
    const parsed = Patch.safeParse(await req.json().catch(() => null));
    if (!parsed.success) return Response.json({ error: "Invalid input" }, { status: 400 });
    const { id, role, banned, plan } = parsed.data;
    if (id === s.user.id && (role === "user" || banned)) return Response.json({ error: "You can't remove your own admin access." }, { status: 400 });
    if (role || banned !== undefined) await db().user.update({ where: { id }, data: { ...(role ? { role } : {}), ...(banned !== undefined ? { banned } : {}) } });
    if (banned) await db().session.deleteMany({ where: { userId: id } });
    if (plan) await db().subscription.upsert({ where: { userId: id }, create: { userId: id, plan }, update: { plan } });
    await db().auditLog.create({ data: { actorId: s.user.id, action: "users.update", target: id, meta: { role, banned, plan } } });
    return Response.json({ ok: true });
  });
}
