import { z } from "zod";
import { db } from "@/lib/server/db";
import { flagOn } from "@/lib/server/flags";
import { clientIp, rateLimit } from "@/lib/server/rate-limit";
import { guard, requireUser } from "@/lib/server/session";

export const dynamic = "force-dynamic";

// Settings are validated in shape and size; calibration only with explicit consent.
const SyncBody = z.object({
  settings: z.record(z.string(), z.unknown()).refine((v) => JSON.stringify(v).length < 64_000, "Settings too large"),
  syncCalibration: z.boolean().default(false),
  calibration: z
    .object({ screenW: z.number().int().positive(), screenH: z.number().int().positive(), model: z.record(z.string(), z.unknown()).transform(({ owner: _face, ...rest }) => rest), rating: z.string().optional(), meanErrorPx: z.number().optional() })
    .optional(),
});

const syncOff = () => Response.json({ error: "Settings sync is turned off on this server." }, { status: 403 });

export async function GET() {
  return guard(async () => {
    const s = await requireUser();
    if (!(await flagOn("sync"))) return syncOff();
    const pref = await db().userPreference.findUnique({ where: { userId: s.user.id } });
    const calibration = pref?.syncCalibration ? await db().calibrationProfile.findFirst({ where: { userId: s.user.id }, orderBy: { createdAt: "desc" } }) : null;
    return Response.json({ settings: pref?.settings ?? null, syncCalibration: pref?.syncCalibration ?? false, calibration, updatedAt: pref?.updatedAt ?? null });
  });
}

export async function PUT(req: Request) {
  return guard(async () => {
    const s = await requireUser();
    if (!(await flagOn("sync"))) return syncOff();
    if (!rateLimit(`sync:${s.user.id}:${clientIp(req)}`, 20, 0.2)) return Response.json({ error: "Too many requests" }, { status: 429 });
    const parsed = SyncBody.safeParse(await req.json().catch(() => null));
    if (!parsed.success) return Response.json({ error: "Invalid settings", issues: parsed.error.issues.slice(0, 3) }, { status: 400 });
    const { settings, syncCalibration, calibration } = parsed.data;
    await db().userPreference.upsert({
      where: { userId: s.user.id },
      create: { userId: s.user.id, settings: settings as object, syncCalibration },
      update: { settings: settings as object, syncCalibration },
    });
    if (syncCalibration && calibration) {
      await db().calibrationProfile.create({ data: { userId: s.user.id, screenW: calibration.screenW, screenH: calibration.screenH, model: calibration.model as object, rating: calibration.rating, meanErrorPx: calibration.meanErrorPx ? Math.round(calibration.meanErrorPx) : null } });
      // Keep a short history instead of one more row for every save.
      const old = await db().calibrationProfile.findMany({ where: { userId: s.user.id }, orderBy: { createdAt: "desc" }, skip: 5, select: { id: true } });
      if (old.length) await db().calibrationProfile.deleteMany({ where: { id: { in: old.map((c) => c.id) } } });
    }
    if (!syncCalibration) await db().calibrationProfile.deleteMany({ where: { userId: s.user.id } });
    return Response.json({ ok: true });
  });
}
