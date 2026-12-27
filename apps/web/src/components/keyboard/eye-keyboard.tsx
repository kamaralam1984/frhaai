"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import { Copy, Delete, Mic, MicOff, Trash2, Volume2 } from "lucide-react";
import { WebSpeechProvider } from "@frha/engines/voice";
import { Button } from "@/components/ui/button";
import { learnWords, suggest } from "@/lib/predict";
import { useScanning } from "@/lib/scanning";
import { speak } from "@/lib/speech";
import { cn } from "@/lib/utils";

type Layout = "en" | "hi" | "num" | "sym";

const LAYOUTS: Record<Layout, string[][]> = {
  en: ["qwertyuiop".split(""), "asdfghjkl".split(""), "zxcvbnm".split("")],
  hi: [
    ["अ", "आ", "इ", "ई", "उ", "ऊ", "ए", "ऐ", "ओ", "औ"],
    ["ा", "ि", "ी", "ु", "ू", "े", "ै", "ो", "ौ", "ं", "्"],
    ["क", "ख", "ग", "घ", "च", "छ", "ज", "झ", "ट", "ठ", "ड"],
    ["ढ", "ण", "त", "थ", "द", "ध", "न", "प", "फ", "ब", "भ"],
    ["म", "य", "र", "ल", "व", "श", "ष", "स", "ह", "ड़", "ज्ञ"],
  ],
  num: ["1234567890".split(""), ["+", "-", "×", "÷", "=", "%", "₹", ".", ","]],
  sym: [["!", "?", "@", "#", "&", "*", "(", ")", "'", "\""], [":", ";", "/", "-", "_", "।", "…", "😊", "👍", "🙏"]],
};

const layoutLabel: Record<Layout, string> = { en: "ABC", hi: "हिंदी", num: "123", sym: "#+=" };

export function EyeKeyboard() {
  const [text, setText] = useState("");
  const [layout, setLayout] = useState<Layout>("en");
  const [shift, setShift] = useState(false);
  const [scanning, setScanning] = useState(false);
  const [scanMs, setScanMs] = useState(1200);
  const [dictating, setDictating] = useState(false);
  const [dictError, setDictError] = useState<string | null>(null);
  const [copied, setCopied] = useState(false);
  const rootRef = useRef<HTMLDivElement>(null);
  const dictRef = useRef<WebSpeechProvider | null>(null);
  const baseText = useRef("");
  useScanning(rootRef, scanning, scanMs);

  // restore draft
  useEffect(() => {
    try {
      // eslint-disable-next-line react-hooks/set-state-in-effect -- restore unsent draft once
      setText(localStorage.getItem("frha-keyboard-draft") ?? "");
    } catch {}
  }, []);
  useEffect(() => {
    try {
      localStorage.setItem("frha-keyboard-draft", text);
    } catch {}
  }, [text]);

  const currentWord = text.split(/\s/).pop() ?? "";
  const suggestions = useMemo(() => suggest(currentWord, 5), [currentWord]);

  const type = (s: string) => {
    setText((t) => t + (shift && layout === "en" ? s.toUpperCase() : s));
    if (shift) setShift(false);
  };
  const applySuggestion = (w: string) => setText((t) => t.slice(0, t.length - currentWord.length) + w + " ");
  const speakText = () => {
    if (!text.trim()) return;
    learnWords(text);
    speak(text, /[ऀ-ॿ]/.test(text) ? "hi-IN" : "en-IN");
  };

  const toggleDictation = async () => {
    setDictError(null);
    if (dictating) {
      dictRef.current?.stop();
      setDictating(false);
      return;
    }
    // fresh provider each time so listeners never stack up
    const p = new WebSpeechProvider();
    dictRef.current = p;
    if (!p.isSupported()) {
      setDictError("Voice typing isn't available in this browser (try Chrome or Edge).");
      return;
    }
    baseText.current = text && !text.endsWith(" ") ? text + " " : text;
    p.onResult((r) => {
      setText(baseText.current + r.transcript);
      if (r.isFinal) baseText.current = baseText.current + r.transcript + " ";
    });
    p.onError((e) => {
      setDictError(e.message);
      setDictating(false);
    });
    await p.start(layout === "hi" ? "hi-IN" : "en-IN");
    setDictating(true);
  };

  useEffect(() => () => dictRef.current?.stop(), []);

  const keyCls = "flex min-h-14 min-w-0 flex-1 items-center justify-center rounded-lg border px-0 sm:min-h-16 sm:rounded-xl border-line bg-surface text-xl font-semibold text-fg shadow-soft transition-colors hover:bg-accent-soft active:bg-accent-soft sm:min-h-[4.5rem] sm:text-2xl";

  return (
    <div className="grid gap-4">
      <div className="rounded-[var(--radius-card)] border border-line bg-surface p-4 shadow-card">
        <label htmlFor="kb-text" className="sr-only">Typed text</label>
        <textarea
          id="kb-text"
          value={text}
          onChange={(e) => setText(e.target.value)}
          rows={3}
          className="w-full resize-none bg-transparent text-2xl leading-relaxed text-fg outline-none sm:text-3xl"
          placeholder="Look at keys to type…  आँखों से टाइप करें…"
          lang={/[ऀ-ॿ]/.test(text) ? "hi" : "en"}
        />
        <div className="mt-3 flex flex-wrap gap-2" data-gaze-target-group>
          <Button size="lg" onClick={speakText} disabled={!text.trim()}><Volume2 /> Speak · बोलें</Button>
          <Button size="lg" variant="secondary" onClick={toggleDictation}>{dictating ? <MicOff /> : <Mic />} {dictating ? "Stop voice typing" : "Voice typing"}</Button>
          <Button
            size="lg"
            variant="secondary"
            onClick={async () => {
              try {
                await navigator.clipboard.writeText(text);
                setCopied(true);
                setTimeout(() => setCopied(false), 1500);
              } catch {}
            }}
            disabled={!text}
          >
            <Copy /> {copied ? "Copied" : "Copy"}
          </Button>
          <Button size="lg" variant="ghost" onClick={() => setText("")} disabled={!text}><Trash2 /> Clear</Button>
        </div>
        {dictError && <p role="alert" className="mt-2 text-sm text-error-text">{dictError}</p>}
        {dictating && <p className="mt-2 text-xs text-muted">Voice typing uses your browser&apos;s speech service (cloud).</p>}
      </div>

      <div ref={rootRef} className="grid gap-1.5 rounded-[var(--radius-card)] border border-line bg-surface-2 p-1.5 sm:gap-2 sm:p-3" data-scan-root>
        <div data-scan-row className="flex gap-2" aria-label="Suggestions">
          {suggestions.map((w) => (
            <button key={w} type="button" onClick={() => applySuggestion(w)} className={cn(keyCls, "bg-accent-soft text-lg text-accent sm:text-xl")}>{w}</button>
          ))}
        </div>
        {LAYOUTS[layout].map((row, i) => (
          <div key={i} data-scan-row className="flex gap-1 sm:gap-2">
            {row.map((k) => (
              <button key={k} type="button" onClick={() => type(k)} className={keyCls} lang={layout === "hi" ? "hi" : undefined}>
                {shift && layout === "en" ? k.toUpperCase() : k}
              </button>
            ))}
          </div>
        ))}
        <div data-scan-row className="flex gap-2">
          {layout === "en" && (
            <button type="button" onClick={() => setShift((s) => !s)} aria-pressed={shift} className={cn(keyCls, "flex-[1.3] text-base", shift && "bg-accent text-on-accent")}>⇧ Shift</button>
          )}
          <button type="button" onClick={() => type(" ")} className={cn(keyCls, "flex-[3] text-base")}>Space · स्पेस</button>
          <button type="button" onClick={() => setText((t) => Array.from(t).slice(0, -1).join(""))} aria-label="Backspace" className={cn(keyCls, "flex-[1.3]")}><Delete aria-hidden className="size-7" /></button>
          <button type="button" onClick={() => type("\n")} className={cn(keyCls, "flex-[1.2] text-base")}>↵ Enter</button>
        </div>
        <div data-scan-row className="flex gap-2">
          {(Object.keys(LAYOUTS) as Layout[]).map((l) => (
            <button key={l} type="button" onClick={() => setLayout(l)} aria-pressed={layout === l} className={cn(keyCls, "text-base", layout === l && "bg-accent text-on-accent")}>{layoutLabel[l]}</button>
          ))}
          <button type="button" onClick={speakText} className={cn(keyCls, "text-base")}>🔊 Speak</button>
        </div>
      </div>

      <div className="flex flex-wrap items-center gap-4 rounded-[var(--radius-card)] border border-line bg-surface p-4 text-sm">
        <label className="flex items-center gap-2 text-fg">
          <input type="checkbox" className="size-4 accent-[var(--accent)]" checked={scanning} onChange={(e) => setScanning(e.target.checked)} />
          Scanning mode
        </label>
        <label className="flex items-center gap-2 text-muted">
          Speed
          <input type="range" min={600} max={3000} step={100} value={scanMs} onChange={(e) => setScanMs(Number(e.target.value))} className="accent-[var(--accent)]" aria-label="Scanning speed" />
          <span className="tabular-nums">{(scanMs / 1000).toFixed(1)} s</span>
        </label>
        <p className="text-muted">Select with Space/Enter, a switch, a long blink or by saying “click”.</p>
      </div>
    </div>
  );
}
