/**
 * Optional local AI assistant. Talks to Ollama running on the user's own computer
 * (http://localhost:11434). Nothing is sent anywhere else. If Ollama isn't installed or
 * doesn't allow this site (OLLAMA_ORIGINS), we say so instead of pretending.
 */
export const OLLAMA_URL = "http://localhost:11434";
const FACTS_KEY = "frha-ai-facts";
const MODEL_KEY = "frha-ai-model";

export interface OllamaStatus {
  ok: boolean;
  models: string[];
  error?: "not-running" | "blocked" | "no-models";
}

export async function detectOllama(timeoutMs = 2500): Promise<OllamaStatus> {
  const ctl = new AbortController();
  const t = setTimeout(() => ctl.abort(), timeoutMs);
  try {
    const r = await fetch(`${OLLAMA_URL}/api/tags`, { signal: ctl.signal });
    if (r.status === 403) return { ok: false, models: [], error: "blocked" };
    const j = (await r.json()) as { models?: { name: string }[] };
    const models = (j.models ?? []).map((m) => m.name);
    return models.length ? { ok: true, models } : { ok: false, models, error: "no-models" };
  } catch {
    // A CORS rejection and "not running" look the same from the browser.
    return { ok: false, models: [], error: "not-running" };
  } finally {
    clearTimeout(t);
  }
}

export function getFacts(): string[] {
  try {
    return JSON.parse(localStorage.getItem(FACTS_KEY) ?? "[]") as string[];
  } catch {
    return [];
  }
}

export function saveFacts(f: string[]) {
  try {
    localStorage.setItem(FACTS_KEY, JSON.stringify(f.slice(0, 200)));
  } catch {}
}

export function getModelChoice() {
  try {
    return localStorage.getItem(MODEL_KEY) ?? "";
  } catch {
    return "";
  }
}

export function setModelChoice(m: string) {
  try {
    localStorage.setItem(MODEL_KEY, m);
  } catch {}
}

/** "remember that …" / "याद रखो कि …" → returns the fact to store, else null */
export function extractRemember(text: string): string | null {
  const m = text.match(/^(?:please\s+)?remember(?:\s+that)?\s+(.+)$/i) ?? text.match(/^(?:याद रखो|याद रखना|yaad rakho)(?:\s+(?:कि|ki))?\s+(.+)$/i);
  return m?.[1]?.trim() ?? null;
}

export async function askLocalAI(model: string, question: string, facts: string[]): Promise<string> {
  const system =
    "You are Frha AI's on-device assistant for a person who may have limited movement. Answer briefly and clearly. " +
    "Reply in the same language as the question (Hindi or English). " +
    (facts.length ? `Things the user asked you to remember:\n- ${facts.join("\n- ")}` : "");
  const r = await fetch(`${OLLAMA_URL}/api/chat`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ model, stream: false, messages: [{ role: "system", content: system }, { role: "user", content: question }] }),
  });
  if (!r.ok) throw new Error(`The local model returned an error (${r.status}).`);
  const j = (await r.json()) as { message?: { content?: string } };
  return j.message?.content?.trim() || "(No answer)";
}
