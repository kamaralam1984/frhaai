/**
 * Bilingual (English + Hindi, Devanagari and romanised) command grammar and matcher.
 * Pure functions — unit tested.
 */

export type VoiceIntent =
  | "start-tracking"
  | "stop"
  | "dashboard"
  | "scroll-down"
  | "scroll-up"
  | "back"
  | "forward"
  | "home"
  | "click"
  | "open-keyboard"
  | "read-page"
  | "search"
  | "yes"
  | "no"
  | "help"
  | "sos";

export interface IntentDef {
  intent: VoiceIntent;
  phrases: string[];
  /** Needs explicit confirmation before executing */
  sensitive?: boolean;
  /** Captures the rest of the utterance (e.g. search query) */
  slot?: "query";
}

export const INTENTS: IntentDef[] = [
  { intent: "stop", phrases: ["stop", "stop tracking", "stop everything", "ruko", "ruk jao", "band karo", "bas", "रुको", "रुक जाओ", "बंद करो", "बस", "स्टॉप"] },
  { intent: "start-tracking", phrases: ["start tracking", "start eye control", "tracking shuru karo", "shuru karo", "ट्रैकिंग शुरू करो", "शुरू करो", "चालू करो", "chalu karo"] },
  { intent: "dashboard", phrases: ["open dashboard", "dashboard", "go to dashboard", "dashboard kholo", "डैशबोर्ड", "डैशबोर्ड खोलो"] },
  { intent: "scroll-down", phrases: ["scroll down", "down", "go down", "page down", "neeche", "niche", "neeche karo", "नीचे", "नीचे करो", "नीचे जाओ", "स्क्रॉल डाउन"] },
  { intent: "scroll-up", phrases: ["scroll up", "up", "go up", "page up", "upar", "upar karo", "ऊपर", "ऊपर करो", "ऊपर जाओ", "स्क्रॉल अप"] },
  { intent: "back", phrases: ["go back", "back", "previous page", "peeche", "peeche jao", "wapas", "vapas jao", "पीछे", "पीछे जाओ", "वापस", "वापस जाओ"] },
  { intent: "forward", phrases: ["go forward", "forward", "next page", "aage", "aage jao", "आगे", "आगे जाओ"] },
  { intent: "home", phrases: ["go home", "home", "home page", "home par jao", "होम", "होम पेज", "मुख्य पेज"] },
  { intent: "click", phrases: ["click", "select", "click selected", "press", "open this", "dabao", "click karo", "chuno", "दबाओ", "क्लिक", "क्लिक करो", "चुनो", "इसे खोलो"] },
  { intent: "open-keyboard", phrases: ["open keyboard", "keyboard", "show keyboard", "keyboard kholo", "कीबोर्ड", "कीबोर्ड खोलो"] },
  { intent: "read-page", phrases: ["read page", "read this page", "read aloud", "padh kar sunao", "padho", "पढ़ो", "पढ़कर सुनाओ", "पेज पढ़ो"] },
  { intent: "search", phrases: ["search", "search for", "find", "khojo", "dhundho", "खोजो", "ढूंढो", "सर्च"], slot: "query" },
  { intent: "yes", phrases: ["yes", "yeah", "confirm", "haan", "ha", "ji haan", "theek hai", "हाँ", "हां", "जी हाँ", "ठीक है"] },
  { intent: "no", phrases: ["no", "cancel", "nahi", "nahin", "mat karo", "नहीं", "मत करो", "रद्द करो"] },
  { intent: "help", phrases: ["help", "what can i say", "commands", "madad", "मदद", "क्या बोलूं"] },
  { intent: "sos", phrases: ["emergency", "help me", "sos", "bachao", "बचाओ", "इमरजेंसी"], sensitive: true },
];

export function normalize(s: string): string {
  return s
    .toLowerCase()
    .normalize("NFC")
    .replace(/़/g, "") // drop nukta so ड़/ड match
    .replace(/[.,!?।"'“”‘’()\-–]/g, " ")
    .replace(/\s+/g, " ")
    .trim();
}

function levenshtein(a: string, b: string): number {
  if (a === b) return 0;
  const m = a.length, n = b.length;
  if (!m) return n;
  if (!n) return m;
  let prev = Array.from({ length: n + 1 }, (_, i) => i);
  for (let i = 1; i <= m; i++) {
    const cur = [i];
    for (let j = 1; j <= n; j++) cur[j] = Math.min(prev[j]! + 1, cur[j - 1]! + 1, prev[j - 1]! + (a[i - 1] === b[j - 1] ? 0 : 1));
    prev = cur;
  }
  return prev[n]!;
}

/** Similarity 0..1 */
function similarity(a: string, b: string) {
  const d = levenshtein(a, b);
  return 1 - d / Math.max(a.length, b.length, 1);
}

export interface IntentMatch {
  intent: VoiceIntent;
  /** 0..1: combines matcher score and recogniser confidence */
  confidence: number;
  phrase: string;
  query?: string;
  sensitive: boolean;
}

/**
 * Match an utterance to an intent. Exact/contained phrases score highest; fuzzy matches
 * score lower so the caller can ask for confirmation.
 */
export function matchIntent(transcript: string, recognizerConfidence = 1): IntentMatch | null {
  const text = normalize(transcript);
  if (!text) return null;
  let best: IntentMatch | null = null;
  for (const def of INTENTS) {
    for (const raw of def.phrases) {
      const p = normalize(raw);
      let score = 0;
      let query: string | undefined;
      if (def.slot === "query") {
        // "search <query>" / "<query> khojo"
        if (text.startsWith(p + " ")) {
          score = 0.97;
          query = text.slice(p.length + 1).trim();
        } else if (text.endsWith(" " + p)) {
          score = 0.95;
          query = text.slice(0, -p.length - 1).trim();
        } else if (text === p) {
          score = 0.9;
        }
      } else if (text === p) {
        score = 1;
      } else if (` ${text} `.includes(` ${p} `)) {
        // phrase inside a longer sentence; longer phrases are more specific
        score = 0.82 + Math.min(p.length, 20) / 200;
      } else if (text.split(" ").length <= p.split(" ").length + 1) {
        const sim = similarity(text, p);
        if (sim >= 0.72) score = sim * 0.85;
      }
      if (score > (best?.confidence ?? 0)) {
        best = { intent: def.intent, confidence: score, phrase: raw, query, sensitive: !!def.sensitive };
      }
    }
  }
  if (!best) return null;
  best.confidence = Math.round(best.confidence * Math.max(0.3, Math.min(1, recognizerConfidence || 1)) * 100) / 100;
  return best;
}

/** Whether to execute directly, ask first, or ignore. */
export function decide(m: IntentMatch | null, threshold = 0.75): "execute" | "confirm" | "ignore" {
  if (!m) return "ignore";
  if (m.intent === "stop") return m.confidence >= 0.5 ? "execute" : "ignore"; // stopping is always safe
  if (m.sensitive) return "confirm";
  if (m.confidence >= threshold) return "execute";
  if (m.confidence >= 0.5) return "confirm";
  return "ignore";
}
