/**
 * Teach Mode: record a sequence of screens and button presses once, save it with a name
 * (and optional spoken phrase), replay it later — always after confirmation.
 * Only element labels and paths are stored; never typed text or page content.
 */
export interface MacroStep {
  path: string;
  /** Visible label of the control that was pressed, used to find it again */
  label?: string;
  tag?: string;
}

export interface Macro {
  id: string;
  name: string;
  phrase: string;
  steps: MacroStep[];
  createdAt: number;
}

const KEY = "frha-macros";

export function loadMacros(): Macro[] {
  try {
    return JSON.parse(localStorage.getItem(KEY) ?? "[]") as Macro[];
  } catch {
    return [];
  }
}

export function saveMacros(m: Macro[]) {
  try {
    localStorage.setItem(KEY, JSON.stringify(m));
  } catch {}
}

export function labelOf(el: Element): string {
  return ((el.getAttribute("aria-label") || el.textContent || "").replace(/\s+/g, " ").trim()).slice(0, 80);
}

/** Find a control on the current page by its recorded label. */
export function findByLabel(label: string, tag?: string): HTMLElement | null {
  const sel = tag ? `${tag}, [role="button"], a, button` : "a, button, [role='button'], [role='tab']";
  const all = Array.from(document.querySelectorAll<HTMLElement>(sel));
  return all.find((el) => labelOf(el) === label) ?? all.find((el) => labelOf(el).startsWith(label.slice(0, 20))) ?? null;
}

export function normalizePhrase(s: string) {
  return s.toLowerCase().normalize("NFC").replace(/[.,!?।]/g, "").replace(/\s+/g, " ").trim();
}
