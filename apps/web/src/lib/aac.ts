import { learningOn } from "@/lib/memory/learning";

/**
 * Communication board data: built-in tiles + the user's custom tiles, and on-device usage
 * learning (which tiles are used at which time of day) to surface "suggested now".
 */
export interface AacTile {
  id: string;
  en: string;
  hi: string;
  icon: string; // lucide icon name
  category: AacCategory;
  custom?: boolean;
  /** Dispatches the emergency flow instead of only speaking */
  sos?: boolean;
}

export type AacCategory = "needs" | "feelings" | "body" | "people" | "answers" | "activities";

export const CATEGORY_LABELS: Record<AacCategory, { en: string; hi: string }> = {
  needs: { en: "Needs", hi: "ज़रूरतें" },
  feelings: { en: "Feelings", hi: "भावनाएँ" },
  body: { en: "Pain / Body", hi: "दर्द / शरीर" },
  people: { en: "People", hi: "लोग" },
  answers: { en: "Quick answers", hi: "जवाब" },
  activities: { en: "Activities", hi: "गतिविधियाँ" },
};

export const BUILT_IN_TILES: AacTile[] = [
  { id: "water", en: "I want water", hi: "मुझे पानी चाहिए", icon: "GlassWater", category: "needs" },
  { id: "food", en: "I am hungry", hi: "मुझे भूख लगी है", icon: "Soup", category: "needs" },
  { id: "washroom", en: "I need the washroom", hi: "मुझे बाथरूम जाना है", icon: "Bath", category: "needs" },
  { id: "medicine", en: "I need my medicine", hi: "मुझे दवाई चाहिए", icon: "Pill", category: "needs" },
  { id: "pain", en: "I am in pain", hi: "मुझे दर्द हो रहा है", icon: "Activity", category: "needs" },
  { id: "cold", en: "I feel cold", hi: "मुझे ठंड लग रही है", icon: "Snowflake", category: "needs" },
  { id: "hot", en: "I feel hot", hi: "मुझे गर्मी लग रही है", icon: "Sun", category: "needs" },
  { id: "sleep", en: "I want to sleep", hi: "मुझे सोना है", icon: "Moon", category: "needs" },
  { id: "position", en: "Please change my position", hi: "कृपया मेरी करवट बदल दीजिए", icon: "RefreshCw", category: "needs" },
  { id: "help", en: "Please help me", hi: "कृपया मेरी मदद कीजिए", icon: "HandHelping", category: "needs" },
  { id: "sos", en: "Emergency! Call someone now", hi: "इमरजेंसी! तुरंत किसी को बुलाओ", icon: "Siren", category: "needs", sos: true },
  { id: "happy", en: "I am happy", hi: "मैं खुश हूँ", icon: "Smile", category: "feelings" },
  { id: "sad", en: "I am sad", hi: "मैं उदास हूँ", icon: "Frown", category: "feelings" },
  { id: "tired", en: "I am tired", hi: "मैं थक गया हूँ", icon: "BatteryLow", category: "feelings" },
  { id: "scared", en: "I am scared", hi: "मुझे डर लग रहा है", icon: "ShieldAlert", category: "feelings" },
  { id: "bored", en: "I am bored", hi: "मैं बोर हो रहा हूँ", icon: "Meh", category: "feelings" },
  { id: "love", en: "I love you", hi: "मैं तुमसे प्यार करता हूँ", icon: "Heart", category: "feelings" },
  { id: "head", en: "My head hurts", hi: "मेरे सिर में दर्द है", icon: "Brain", category: "body" },
  { id: "stomach", en: "My stomach hurts", hi: "मेरे पेट में दर्द है", icon: "CircleDot", category: "body" },
  { id: "chest", en: "My chest hurts", hi: "मेरे सीने में दर्द है", icon: "HeartPulse", category: "body" },
  { id: "back", en: "My back hurts", hi: "मेरी पीठ में दर्द है", icon: "PersonStanding", category: "body" },
  { id: "breath", en: "I can't breathe well", hi: "मुझे सांस लेने में तकलीफ है", icon: "Wind", category: "body" },
  { id: "itch", en: "It itches", hi: "खुजली हो रही है", icon: "Hand", category: "body" },
  { id: "mother", en: "Call my mother", hi: "माँ को बुलाओ", icon: "UserRound", category: "people" },
  { id: "father", en: "Call my father", hi: "पापा को बुलाओ", icon: "UserRound", category: "people" },
  { id: "doctor", en: "Call the doctor", hi: "डॉक्टर को बुलाओ", icon: "Stethoscope", category: "people" },
  { id: "nurse", en: "Call the nurse", hi: "नर्स को बुलाओ", icon: "BriefcaseMedical", category: "people" },
  { id: "yes", en: "Yes", hi: "हाँ", icon: "Check", category: "answers" },
  { id: "no", en: "No", hi: "नहीं", icon: "X", category: "answers" },
  { id: "thanks", en: "Thank you", hi: "धन्यवाद", icon: "HeartHandshake", category: "answers" },
  { id: "wait", en: "Please wait", hi: "रुकिए", icon: "Hourglass", category: "answers" },
  { id: "dontknow", en: "I don't know", hi: "मुझे नहीं पता", icon: "CircleHelp", category: "answers" },
  { id: "again", en: "Please say that again", hi: "फिर से बोलिए", icon: "Repeat", category: "answers" },
  { id: "tv", en: "Turn on the TV", hi: "टीवी चालू करो", icon: "Tv", category: "activities" },
  { id: "music", en: "Play some music", hi: "गाना चलाओ", icon: "Music", category: "activities" },
  { id: "light", en: "Turn off the light", hi: "लाइट बंद करो", icon: "Lightbulb", category: "activities" },
  { id: "fan", en: "Turn on the fan", hi: "पंखा चालू करो", icon: "Fan", category: "activities" },
  { id: "outside", en: "I want to go outside", hi: "मुझे बाहर जाना है", icon: "Trees", category: "activities" },
  { id: "phone", en: "Give me the phone", hi: "मुझे फोन दो", icon: "Smartphone", category: "activities" },
];

const CUSTOM_KEY = "frha-aac-custom";
const USAGE_KEY = "frha-aac-usage";

export function loadCustomTiles(): AacTile[] {
  try {
    return JSON.parse(localStorage.getItem(CUSTOM_KEY) ?? "[]") as AacTile[];
  } catch {
    return [];
  }
}

export function saveCustomTiles(t: AacTile[]) {
  try {
    localStorage.setItem(CUSTOM_KEY, JSON.stringify(t));
  } catch {}
}

type Usage = Record<string, number[]>; // tile id → 24 hourly counts

function loadUsage(): Usage {
  try {
    return JSON.parse(localStorage.getItem(USAGE_KEY) ?? "{}") as Usage;
  } catch {
    return {};
  }
}

export function recordUse(id: string, date = new Date()) {
  if (!learningOn()) return; // learning is opt-in
  const u = loadUsage();
  const arr = u[id] ?? new Array<number>(24).fill(0);
  arr[date.getHours()] = (arr[date.getHours()] ?? 0) + 1;
  u[id] = arr;
  try {
    localStorage.setItem(USAGE_KEY, JSON.stringify(u));
  } catch {}
}

export function getUsage(): Usage {
  return loadUsage();
}

export function clearUsage() {
  try {
    localStorage.removeItem(USAGE_KEY);
  } catch {}
}

/** Tiles most used around this hour (±1 h), learned on this device. */
export function suggestedNow(tiles: AacTile[], date = new Date(), n = 4): AacTile[] {
  const u = loadUsage();
  const h = date.getHours();
  const score = (id: string) => {
    const a = u[id];
    if (!a) return 0;
    return (a[h] ?? 0) * 2 + (a[(h + 23) % 24] ?? 0) + (a[(h + 1) % 24] ?? 0) + a.reduce((s, x) => s + x, 0) * 0.1;
  };
  return tiles
    .filter((t) => !t.sos)
    .map((t) => ({ t, s: score(t.id) }))
    .filter((x) => x.s >= 2)
    .sort((a, b) => b.s - a.s)
    .slice(0, n)
    .map((x) => x.t);
}
