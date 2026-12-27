/**
 * On-device learning controls (Phase 13). Learning is OPT-IN: nothing is learned until the
 * user turns it on. Everything stays in this browser and can be viewed and deleted on /memory.
 */
const KEY = "frha-learning";
const ROUTINE_KEY = "frha-routines";

export interface LearningPrefs {
  enabled: boolean;
  /** Learn which screens are used at which time of day to suggest them */
  routines: boolean;
}

export const defaultLearning: LearningPrefs = { enabled: false, routines: true };

export function getLearning(): LearningPrefs {
  try {
    return { ...defaultLearning, ...(JSON.parse(localStorage.getItem(KEY) ?? "{}") as Partial<LearningPrefs>) };
  } catch {
    return defaultLearning;
  }
}

export function setLearning(p: LearningPrefs) {
  try {
    localStorage.setItem(KEY, JSON.stringify(p));
  } catch {}
}

export function learningOn() {
  return typeof window !== "undefined" && getLearning().enabled;
}

/** Paths that are never recorded. */
const NEVER = ["/login", "/register", "/forgot-password", "/reset-password", "/admin"];

type Routines = Record<string, number[]>; // path → 24 hourly counts

export function recordVisit(path: string, date = new Date()) {
  const l = getLearning();
  if (!l.enabled || !l.routines || NEVER.some((p) => path.startsWith(p))) return;
  try {
    const r = JSON.parse(localStorage.getItem(ROUTINE_KEY) ?? "{}") as Routines;
    const arr = r[path] ?? new Array<number>(24).fill(0);
    arr[date.getHours()] = (arr[date.getHours()] ?? 0) + 1;
    r[path] = arr;
    localStorage.setItem(ROUTINE_KEY, JSON.stringify(r));
  } catch {}
}

export function getRoutines(): Routines {
  try {
    return JSON.parse(localStorage.getItem(ROUTINE_KEY) ?? "{}") as Routines;
  } catch {
    return {};
  }
}

export function clearRoutines() {
  try {
    localStorage.removeItem(ROUTINE_KEY);
  } catch {}
}

/** A screen the user often opens around this hour (seen on ≥3 days-worth of visits). */
export function routineSuggestion(current: string, date = new Date()): { path: string; count: number } | null {
  const r = getRoutines();
  const h = date.getHours();
  let best: { path: string; count: number } | null = null;
  for (const [path, arr] of Object.entries(r)) {
    if (path === current) continue;
    const c = (arr[h] ?? 0) + (arr[(h + 23) % 24] ?? 0) * 0.5 + (arr[(h + 1) % 24] ?? 0) * 0.5;
    if (c >= 3 && (!best || c > best.count)) best = { path, count: Math.round(c) };
  }
  return best;
}
