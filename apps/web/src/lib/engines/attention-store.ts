import type { AttentionData } from "@frha/engines/gaze-tools";

/** Attention maps: looking time per 40 px square of a page. Numbers only, in this browser only. */
const PREFIX = "frha-attention:";
const MAX_PAGES = 30;

type Stored = { at: number; cells: AttentionData };
const keys = () => Object.keys(localStorage).filter((k) => k.startsWith(PREFIX));
const read = (k: string): Stored | null => {
  try {
    return JSON.parse(localStorage.getItem(k) ?? "null") as Stored | null;
  } catch {
    return null;
  }
};

export async function loadAttention(page: string) {
  return read(PREFIX + page)?.cells ?? null;
}

export function saveAttention(page: string, cells: AttentionData | null) {
  try {
    if (!cells) return localStorage.removeItem(PREFIX + page);
    localStorage.setItem(PREFIX + page, JSON.stringify({ at: Date.now(), cells } satisfies Stored));
    const old = keys().sort((a, b) => (read(b)?.at ?? 0) - (read(a)?.at ?? 0)).slice(MAX_PAGES);
    old.forEach((k) => localStorage.removeItem(k));
  } catch {}
}

export function clearAttention() {
  const all = keys();
  all.forEach((k) => localStorage.removeItem(k));
  return all.length;
}
