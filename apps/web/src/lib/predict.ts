import { COMMON_EN as EN, COMMON_HI as HI } from "@frha/engines/gaze-tools";
import { learningOn } from "@/lib/memory/learning";

/**
 * Word predictions: built-in common words + the user's own vocabulary learned on this
 * device (frequency counts in localStorage — never uploaded), only when learning is turned on.
 */

const KEY = "frha-vocab";

function learned(): Record<string, number> {
  try {
    return JSON.parse(localStorage.getItem(KEY) ?? "{}") as Record<string, number>;
  } catch {
    return {};
  }
}

export function learnWords(text: string) {
  if (!learningOn()) return; // learning is opt-in
  const counts = learned();
  for (const w of text.toLowerCase().split(/\s+/)) {
    const word = w.replace(/[.,!?।]/g, "");
    if (word.length < 2 || word.length > 30) continue;
    counts[word] = (counts[word] ?? 0) + 1;
  }
  // keep the 2,000 most used words
  const top = Object.entries(counts).sort((a, b) => b[1] - a[1]).slice(0, 2000);
  try {
    localStorage.setItem(KEY, JSON.stringify(Object.fromEntries(top)));
  } catch {}
}

export function forgetVocabulary() {
  try {
    localStorage.removeItem(KEY);
  } catch {}
}

export function learnedWordCount() {
  return Object.keys(learned()).length;
}

/** Up to n suggestions for the word being typed (or the next word when prefix is empty). */
export function suggest(prefix: string, n = 5): string[] {
  const p = prefix.toLowerCase();
  const user = learned();
  const isHindi = /[ऀ-ॿ]/.test(p);
  const base = isHindi ? HI : p ? EN : [];
  const scored = new Map<string, number>();
  for (const [w, c] of Object.entries(user)) if (!p || (w.startsWith(p) && w !== p)) scored.set(w, 1000 + c);
  base.forEach((w, i) => {
    if (w.startsWith(p) && w !== p && !scored.has(w)) scored.set(w, 500 - i);
  });
  if (!p) for (const w of ["I", "मुझे", "please", "पानी", "help", "yes", "no"]) if (!scored.has(w)) scored.set(w, 1);
  return [...scored.entries()].sort((a, b) => b[1] - a[1]).slice(0, n).map(([w]) => w);
}
