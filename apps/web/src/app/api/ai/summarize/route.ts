import { z } from "zod";
import { db } from "@/lib/server/db";
import { ProviderUnavailable, runAI } from "@/lib/server/providers";
import { clientIp, rateLimit } from "@/lib/server/rate-limit";
import { guard, requireUser } from "@/lib/server/session";

export const dynamic = "force-dynamic";

const Body = z.object({ text: z.string().min(1).max(12_000), lang: z.enum(["hi", "en"]).default("en") });

/** Optional cloud summary (text only, never camera data). Off unless an admin enables it with spending limits. */
export async function POST(req: Request) {
  return guard(async () => {
    const s = await requireUser();
    if (!rateLimit(`ai:${s.user.id}:${clientIp(req)}`, 10, 0.05)) return Response.json({ error: "Too many requests" }, { status: 429 });
    const flag = await db().featureFlag.findUnique({ where: { key: "cloud-ai" } });
    if (!flag?.enabled) return Response.json({ error: "Cloud AI features are turned off on this server." }, { status: 403 });
    const parsed = Body.safeParse(await req.json().catch(() => null));
    if (!parsed.success) return Response.json({ error: "Invalid input" }, { status: 400 });
    try {
      const prompt = `Summarise this in 3 short sentences in ${parsed.data.lang === "hi" ? "Hindi" : "English"}:\n\n${parsed.data.text}`;
      return Response.json(await runAI("summarize", prompt, s.user.id));
    } catch (e) {
      if (e instanceof ProviderUnavailable) return Response.json({ error: e.message, reason: e.reason }, { status: 503 });
      throw e;
    }
  });
}
