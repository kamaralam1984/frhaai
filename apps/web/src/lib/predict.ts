import { learningOn } from "@/lib/memory/learning";

/**
 * Word predictions: built-in common words + the user's own vocabulary learned on this
 * device (frequency counts in localStorage — never uploaded), only when learning is turned on.
 */
const EN = "the be to of and a in that have i it for not on with he as you do at this but his by from they we say her she or an will my one all would there their what so up out if about who get which go me when make can like time no just him know take people into year your good some could them see other than then now look only come its over think also back after use two how our work first well way even new want because any these give day most us is are was am were been has had did does said yes please thank thanks sorry help water food hungry thirsty pain doctor medicine bathroom toilet tired sleep cold hot happy sad mother father mom dad brother sister son daughter wife husband friend home today tomorrow yesterday morning evening night later soon wait stop more less again call phone tv music light fan open close turn off on hello hi bye love okay fine".split(" ");
const HI = "मैं मुझे मेरा मेरी आप तुम हम है हैं था थी हूँ हो क्या कहाँ कब कैसे क्यों नहीं हाँ ठीक अच्छा बहुत थोड़ा पानी खाना दवाई दर्द डॉक्टर बाथरूम नींद ठंड गर्मी माँ पापा भाई बहन बेटा बेटी दोस्त घर आज कल सुबह शाम रात अभी बाद में रुको चाहिए जाना आना देना लेना करना बोलो सुनो धन्यवाद कृपया मदद टीवी पंखा लाइट बंद चालू फोन प्यार नमस्ते".split(" ");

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
