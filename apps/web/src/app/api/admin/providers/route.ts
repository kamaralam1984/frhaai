import { z } from "zod";
import { db } from "@/lib/server/db";
import { PROVIDER_KINDS, getMode, setMode, spendThisMonth } from "@/lib/server/providers";
import { decryptSecret, encryptSecret, maskSecret } from "@/lib/server/secrets";
import { guard, requireAdmin } from "@/lib/server/session";

export const dynamic = "force-dynamic";

export async function GET() {
  return guard(async () => {
    await requireAdmin();
    const rows = await db().providerConfiguration.findMany({ orderBy: { priority: "asc" } });
    const providers = await Promise.all(
      rows.map(async (p) => {
        let keyPreview: string | null = null;
        try {
          keyPreview = p.encryptedKey ? maskSecret(decryptSecret(p.encryptedKey)) : null;
        } catch {
          keyPreview = "(cannot decrypt — SECRETS_KEY changed?)";
        }
        const { encryptedKey: _omit, ...safe } = p;
        void _omit;
        return { ...safe, keyPreview, spentThisMonthUsd: await spendThisMonth(p.id) };
      }),
    );
    return Response.json({ mode: await getMode(), kinds: PROVIDER_KINDS, providers, secretsConfigured: !!process.env.SECRETS_KEY });
  });
}

const Body = z.object({
  mode: z.enum(["FREE", "PAID", "AUTO"]).optional(),
  provider: z
    .object({
      id: z.string().min(1).max(40).regex(/^[a-z0-9-]+$/),
      kind: z.enum(["openai", "gemini", "custom"]),
      label: z.string().min(1).max(60),
      enabled: z.boolean(),
      apiKey: z.string().max(500).optional(),
      clearKey: z.boolean().optional(),
      baseUrl: z.string().url().max(300).optional().or(z.literal("")),
      model: z.string().max(100).optional(),
      priority: z.number().int().min(0).max(1000),
      monthlyLimitUsd: z.number().min(0).max(100000),
      pricePer1kTokensUsd: z.number().min(0).max(100),
    })
    .optional(),
});

export async function PUT(req: Request) {
  return guard(async () => {
    const s = await requireAdmin();
    const parsed = Body.safeParse(await req.json().catch(() => null));
    if (!parsed.success) return Response.json({ error: "Invalid input", issues: parsed.error.issues.slice(0, 3) }, { status: 400 });
    const { mode, provider } = parsed.data;
    if (mode) {
      await setMode(mode);
      await db().auditLog.create({ data: { actorId: s.user.id, action: "providers.mode", meta: { mode } } });
    }
    if (provider) {
      const { apiKey, clearKey, ...rest } = provider;
      const encryptedKey = apiKey ? encryptSecret(apiKey) : undefined;
      await db().providerConfiguration.upsert({
        where: { id: provider.id },
        create: { ...rest, baseUrl: rest.baseUrl || null, encryptedKey: encryptedKey ?? null },
        update: { ...rest, baseUrl: rest.baseUrl || null, ...(encryptedKey ? { encryptedKey } : {}), ...(clearKey ? { encryptedKey: null } : {}) },
      });
      await db().auditLog.create({ data: { actorId: s.user.id, action: "providers.update", target: provider.id, meta: { enabled: provider.enabled, keyChanged: !!apiKey || !!clearKey, limit: provider.monthlyLimitUsd } } });
    }
    return Response.json({ ok: true });
  });
}

export async function DELETE(req: Request) {
  return guard(async () => {
    const s = await requireAdmin();
    const id = new URL(req.url).searchParams.get("id");
    if (!id) return Response.json({ error: "Missing id" }, { status: 400 });
    await db().providerConfiguration.delete({ where: { id } }).catch(() => null);
    await db().auditLog.create({ data: { actorId: s.user.id, action: "providers.delete", target: id } });
    return Response.json({ ok: true });
  });
}
