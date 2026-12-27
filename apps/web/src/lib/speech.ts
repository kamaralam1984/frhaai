/** Text-to-speech helper. Picks a voice for the language when one is installed. */
export function speak(text: string, lang: string = "hi-IN", opts?: { rate?: number; onEnd?: () => void }) {
  if (typeof window === "undefined" || !("speechSynthesis" in window)) return false;
  const synth = window.speechSynthesis;
  synth.cancel();
  const u = new SpeechSynthesisUtterance(text);
  const isHindi = /[ऀ-ॿ]/.test(text);
  u.lang = isHindi ? "hi-IN" : lang;
  const voices = synth.getVoices();
  const v = voices.find((x) => x.lang.toLowerCase() === u.lang.toLowerCase()) ?? voices.find((x) => x.lang.toLowerCase().startsWith(u.lang.slice(0, 2).toLowerCase()));
  if (v) u.voice = v;
  u.rate = opts?.rate ?? 0.95;
  if (opts?.onEnd) u.onend = opts.onEnd;
  synth.speak(u);
  return true;
}

export function stopSpeaking() {
  if (typeof window !== "undefined" && "speechSynthesis" in window) window.speechSynthesis.cancel();
}

export function hasVoiceFor(lang: string) {
  if (typeof window === "undefined" || !("speechSynthesis" in window)) return false;
  return window.speechSynthesis.getVoices().some((v) => v.lang.toLowerCase().startsWith(lang.slice(0, 2).toLowerCase()));
}
