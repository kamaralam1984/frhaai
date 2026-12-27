"use client";

import { useEffect, useState } from "react";
import { Cloud, HardDrive, Mic, MicOff, Send } from "lucide-react";
import type { VoiceCommand } from "@frha/engines/voice";
import { INTENTS } from "@frha/engines/voice";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/field";
import { useTracking } from "@/lib/engines/tracking-provider";

const intentNames: Record<string, string> = {
  "start-tracking": "Start tracking",
  stop: "Stop everything",
  dashboard: "Open dashboard",
  "scroll-down": "Scroll down",
  "scroll-up": "Scroll up",
  back: "Go back",
  forward: "Go forward",
  home: "Go home",
  click: "Click selected",
  "open-keyboard": "Open keyboard",
  "read-page": "Read page aloud",
  search: "Search",
  help: "Help",
  sos: "Emergency alert (asks first)",
};

const decisionText: Record<VoiceCommand["decision"], string> = {
  execute: "Done",
  confirm: "Asked to confirm",
  confirmed: "Confirmed and done",
  cancelled: "Cancelled",
  expired: "Confirmation timed out",
  ignore: "Not understood",
};

export function VoicePanel() {
  const t = useTracking();
  const [interim, setInterim] = useState("");
  const [history, setHistory] = useState<(VoiceCommand & { id: number })[]>([]);
  const [typed, setTyped] = useState("");

  useEffect(() => {
    const a = t.subscribeTranscript((tr) => setInterim(tr.isFinal ? "" : tr.text));
    let id = 0;
    const b = t.subscribeVoiceCommand((c) => setHistory((h) => [{ ...c, id: ++id }, ...h].slice(0, 10)));
    return () => {
      a();
      b();
    };
  }, [t]);

  const v = t.inputs.voice;
  const setVoice = (p: Partial<typeof v>) => t.updateInputs((prev) => ({ ...prev, voice: { ...prev.voice, ...p } }));
  const listening = t.voicePhase === "listening" || t.voicePhase === "starting";

  return (
    <div className="grid gap-6 lg:grid-cols-[1.2fr_1fr]">
      <section aria-labelledby="listen" className="rounded-[var(--radius-card)] border border-line bg-surface p-5">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <h2 id="listen" className="font-display font-semibold text-fg">Voice commands</h2>
          <Badge tone={t.voiceProcessing === "offline" ? "success" : "warning"}>
            {t.voiceProcessing === "offline" ? <HardDrive aria-hidden className="size-3.5" /> : <Cloud aria-hidden className="size-3.5" />}
            {t.voiceProcessing === "offline" ? "Offline: audio stays on this device" : "Cloud: your browser sends audio to its speech service"}
          </Badge>
        </div>

        <label className="mt-4 flex items-start gap-3 rounded-lg border border-line p-3">
          <input type="checkbox" className="mt-1 size-4 accent-[var(--accent)]" checked={v.enabled} onChange={(e) => setVoice({ enabled: e.target.checked })} />
          <span>
            <span className="font-medium text-fg">Let voice commands perform actions</span>
            <span className="block text-sm text-muted">Uncertain or sensitive commands always ask “Did you mean…?” first.</span>
          </span>
        </label>

        <div className="mt-5 flex flex-wrap items-center gap-3">
          {listening ? (
            <Button variant="danger" onClick={t.stopVoice}><MicOff /> Stop listening</Button>
          ) : (
            <Button onClick={() => void t.startVoice()}><Mic /> Start listening</Button>
          )}
          <span className="text-sm text-muted" aria-live="polite">
            {t.voicePhase === "listening" ? "Listening…" : t.voicePhase === "starting" ? "Starting microphone…" : t.voicePhase === "error" ? "" : "Microphone is off"}
          </span>
        </div>
        {t.voiceError && <p role="alert" className="mt-3 text-sm text-error-text">{t.voiceError}</p>}

        <div className="mt-5 min-h-16 rounded-lg border border-line bg-surface-2 p-4" aria-live="polite">
          <p className="text-xs text-muted">Hearing</p>
          <p className="mt-1 text-lg text-fg">{interim || <span className="text-muted">…</span>}</p>
        </div>

        <h3 className="mt-6 text-sm font-semibold text-fg">Recent commands</h3>
        <ol className="mt-2 grid gap-1.5 text-sm" aria-live="polite">
          {history.length === 0 && <li className="text-muted">Try “scroll down”, “नीचे”, “वापस जाओ” or “keyboard kholo”.</li>}
          {history.map((c) => (
            <li key={c.id} className="flex flex-wrap justify-between gap-2">
              <span className="text-fg">“{c.transcript}” → <span className="font-medium">{intentNames[c.match.intent] ?? c.match.intent}</span></span>
              <span className="text-muted">{decisionText[c.decision]} · {Math.round(c.match.confidence * 100)}%</span>
            </li>
          ))}
        </ol>

        <form
          className="mt-6 flex gap-2"
          onSubmit={(e) => {
            e.preventDefault();
            if (!typed.trim()) return;
            if (t.voicePhase === "off") void t.startVoice().then(() => t.typeCommand(typed));
            else t.typeCommand(typed);
            setTyped("");
          }}
        >
          <label htmlFor="typed" className="sr-only">Type a command</label>
          <Input id="typed" placeholder="Or type a command, e.g. scroll down" value={typed} onChange={(e) => setTyped(e.target.value)} />
          <Button type="submit" variant="secondary" aria-label="Send command"><Send /></Button>
        </form>
      </section>

      <section aria-labelledby="vcfg" className="rounded-[var(--radius-card)] border border-line bg-surface p-5">
        <h2 id="vcfg" className="font-display font-semibold text-fg">Language and engine</h2>
        <div className="mt-4 grid gap-4">
          <label className="grid gap-1.5 text-sm">
            <span className="font-medium text-fg">Language</span>
            <select className="h-10 rounded-[var(--radius-control)] border border-line-strong bg-surface px-3 text-fg" value={v.lang} onChange={(e) => setVoice({ lang: e.target.value as typeof v.lang })}>
              <option value="hi-IN">हिंदी (Hindi, India)</option>
              <option value="en-IN">English (India)</option>
              <option value="en-US">English (US)</option>
            </select>
          </label>
          <label className="grid gap-1.5 text-sm">
            <span className="font-medium text-fg">Recognition engine</span>
            <select className="h-10 rounded-[var(--radius-control)] border border-line-strong bg-surface px-3 text-fg" value={v.engine} onChange={(e) => setVoice({ engine: e.target.value as typeof v.engine })}>
              <option value="web-speech">Browser (cloud, Chrome/Edge)</option>
              <option value="vosk">Offline (Vosk, needs model on server)</option>
            </select>
          </label>
          <p className="text-xs text-muted">Changes apply the next time you press Start listening.</p>
        </div>
        <h3 className="mt-6 text-sm font-semibold text-fg">What you can say</h3>
        <ul className="mt-2 grid gap-2 text-sm">
          {INTENTS.filter((i) => intentNames[i.intent]).map((i) => (
            <li key={i.intent}>
              <span className="font-medium text-fg">{intentNames[i.intent]}</span>
              <span className="block text-muted">{i.phrases.slice(0, 5).map((p) => `“${p}”`).join(", ")}</span>
            </li>
          ))}
        </ul>
      </section>
    </div>
  );
}
