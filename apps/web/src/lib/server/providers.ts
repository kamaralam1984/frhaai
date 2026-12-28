import "server-only";
import { db } from "@/lib/server/db";
import { decryptSecret } from "@/lib/server/secrets";

/**
 * Optional paid AI providers. Core features (eye, blink, face, hand, voice, keyboard, AAC)
 * never use this. Rules:
 * - FREE: providers are never called.
 * - PAID: only enabled + configured providers, within their monthly limit.
 * - AUTO: like PAID, but only for features that have no free path, and only within limits.
 * - A provider with monthlyLimitUsd = 0 or unknown price is never called (no unbounded spend).
 */
export type ProcessingMode = "FREE" | "PAID" | "AUTO";
export type ProviderKind = "openai" | "gemini" | "custom";

export const PROVIDER_KINDS: { kind: ProviderKind; label: string; defaultModel: string; defaultBaseUrl?: string }[] = [
  { kind: "openai", label: "OpenAI", defaultModel: "gpt-4o-mini", defaultBaseUrl: "https://api.openai.com/v1" },
  { kind: "gemini", label: "Google Gemini", defaultModel: "gemini-2.0-flash", defaultBaseUrl: "https://generativelanguage.googleapis.com/v1beta" },
  { kind: "custom", label: "Custom (OpenAI-compatible)", defaultModel: "", defaultBaseUrl: "" },
];

export async function getMode(): Promise<ProcessingMode> {
  const s = await db().appSetting.findUnique({ where: { key: "processingMode" } });
  const v = s?.value as ProcessingMode | undefined;
  return v === "PAID" || v === "AUTO" ? v : "FREE";
}

export async function setMode(mode: ProcessingMode) {
  await db().appSetting.upsert({ where: { key: "processingMode" }, create: { key: "processingMode", value: mode }, update: { value: mode } });
}

function monthStart() {
  const d = new Date();
  return new Date(d.getFullYear(), d.getMonth(), 1);
}

export async function spendThisMonth(providerId: string) {
  const r = await db().usageRecord.aggregate({ where: { providerId, createdAt: { gte: monthStart() } }, _sum: { costUsd: true } });
  return r._sum.costUsd ?? 0;
}

export class ProviderUnavailable extends Error {
  constructor(public reason: "free-mode" | "none-configured" | "limit-reached" | "provider-error", message: string) {
    super(message);
  }
}

/** A provider that never answers must not hold the request open. */
const TIMEOUT_MS = 30_000;

async function callProvider(kind: string, baseUrl: string | null, model: string, apiKey: string, prompt: string): Promise<{ text: string; tokens: number }> {
  if (kind === "gemini") {
    const url = `${baseUrl || "https://generativelanguage.googleapis.com/v1beta"}/models/${encodeURIComponent(model)}:generateContent`;
    const r = await fetch(url, { method: "POST", headers: { "Content-Type": "application/json", "x-goog-api-key": apiKey }, signal: AbortSignal.timeout(TIMEOUT_MS), body: JSON.stringify({ contents: [{ parts: [{ text: prompt }] }] }) });
    if (!r.ok) throw new Error(`Gemini error ${r.status}`);
    const j = (await r.json()) as { candidates?: { content?: { parts?: { text?: string }[] } }[]; usageMetadata?: { totalTokenCount?: number } };
    return { text: j.candidates?.[0]?.content?.parts?.map((p) => p.text ?? "").join("") ?? "", tokens: j.usageMetadata?.totalTokenCount ?? 0 };
  }
  const r = await fetch(`${baseUrl || "https://api.openai.com/v1"}/chat/completions`, {
    method: "POST",
    signal: AbortSignal.timeout(TIMEOUT_MS),
    headers: { "Content-Type": "application/json", Authorization: `Bearer ${apiKey}` },
    body: JSON.stringify({ model, messages: [{ role: "user", content: prompt }], max_tokens: 400 }),
  });
  if (!r.ok) throw new Error(`Provider error ${r.status}`);
  const j = (await r.json()) as { choices?: { message?: { content?: string } }[]; usage?: { total_tokens?: number } };
  return { text: j.choices?.[0]?.message?.content ?? "", tokens: j.usage?.total_tokens ?? 0 };
}

/** Run an optional AI feature through the first eligible provider, recording usage. */
export async function runAI(feature: string, prompt: string, userId?: string): Promise<{ text: string; provider: string }> {
  const mode = await getMode();
  if (mode === "FREE") throw new ProviderUnavailable("free-mode", "Paid AI features are turned off (Free mode).");
  const providers = await db().providerConfiguration.findMany({ where: { enabled: true, encryptedKey: { not: null } }, orderBy: { priority: "asc" } });
  if (!providers.length) throw new ProviderUnavailable("none-configured", "No AI provider is configured.");
  let lastError = "";
  for (const p of providers) {
    if (p.monthlyLimitUsd <= 0 || p.pricePer1kTokensUsd <= 0) continue;
    if ((await spendThisMonth(p.id)) >= p.monthlyLimitUsd) continue;
    try {
      const out = await callProvider(p.kind, p.baseUrl, p.model ?? "", decryptSecret(p.encryptedKey!), prompt);
      await db().usageRecord.create({ data: { providerId: p.id, userId, feature, units: out.tokens, costUsd: (out.tokens / 1000) * p.pricePer1kTokensUsd, ok: true } });
      return { text: out.text, provider: p.label };
    } catch (e) {
      lastError = (e as Error).message;
      await db().usageRecord.create({ data: { providerId: p.id, userId, feature, ok: false } });
    }
  }
  throw new ProviderUnavailable(lastError ? "provider-error" : "limit-reached", lastError || "Monthly spending limits are reached or not set.");
}

/** Minimal live check used by the admin "Test connection" button (tiny request). */
export async function testProvider(id: string) {
  const p = await db().providerConfiguration.findUnique({ where: { id } });
  if (!p?.encryptedKey) return { ok: false, message: "No API key saved." };
  try {
    await callProvider(p.kind, p.baseUrl, p.model ?? "", decryptSecret(p.encryptedKey), "Reply with OK.");
    await db().providerConfiguration.update({ where: { id }, data: { lastTestOk: true, lastTestAt: new Date() } });
    return { ok: true, message: "Connected." };
  } catch (e) {
    await db().providerConfiguration.update({ where: { id }, data: { lastTestOk: false, lastTestAt: new Date() } });
    return { ok: false, message: (e as Error).message };
  }
}
