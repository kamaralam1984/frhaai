import { db } from "@/lib/server/db";
import { guard, requireUser } from "@/lib/server/session";

export const dynamic = "force-dynamic";

/** Download everything stored about the signed-in user (data portability). Secrets are excluded. */
export async function GET() {
  return guard(async () => {
    const s = await requireUser();
    const u = await db().user.findUnique({
      where: { id: s.user.id },
      include: { profile: true, preference: true, devices: true, calibrations: true, gestureProfiles: { include: { mappings: true } }, subscription: true, aacTiles: true, sosContacts: true },
    });
    const sessions = await db().session.findMany({ where: { userId: s.user.id }, select: { createdAt: true, expiresAt: true, userAgent: true } });
    return new Response(JSON.stringify({ exportedAt: new Date().toISOString(), user: u, sessions }, null, 2), {
      headers: { "Content-Type": "application/json", "Content-Disposition": 'attachment; filename="frha-ai-my-data.json"' },
    });
  });
}
