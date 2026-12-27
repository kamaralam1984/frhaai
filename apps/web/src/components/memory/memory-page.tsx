"use client";

import { useEffect, useState } from "react";
import { Bot, Brain, CircleStop, Play, Trash2 } from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Input, Textarea } from "@/components/ui/field";
import { BUILT_IN_TILES, clearUsage, getUsage, loadCustomTiles } from "@/lib/aac";
import { clearRoutines, getLearning, getRoutines, setLearning, type LearningPrefs } from "@/lib/memory/learning";
import { askLocalAI, detectOllama, extractRemember, getFacts, getModelChoice, saveFacts, setModelChoice, type OllamaStatus } from "@/lib/memory/local-ai";
import { useMemoryCtx } from "@/lib/memory/memory-provider";
import { forgetVocabulary } from "@/lib/predict";

function readVocab(): [string, number][] {
  try {
    return Object.entries(JSON.parse(localStorage.getItem("frha-vocab") ?? "{}") as Record<string, number>).sort((a, b) => b[1] - a[1]);
  } catch {
    return [];
  }
}

const screenNames: Record<string, string> = {
  "/dashboard": "Dashboard",
  "/communicate": "Communication board",
  "/eye-keyboard": "Eye keyboard",
  "/control-studio": "Control Studio",
  "/smart-browser": "Smart browser",
  "/voice": "Voice",
};

export function MemoryPage() {
  const mem = useMemoryCtx();
  const [prefs, setPrefs] = useState<LearningPrefs>({ enabled: false, routines: true });
  const [vocab, setVocab] = useState<[string, number][]>([]);
  const [usage, setUsageState] = useState<{ label: string; count: number }[]>([]);
  const [routines, setRoutinesState] = useState<{ path: string; total: number; peak: number }[]>([]);
  const [facts, setFactsState] = useState<string[]>([]);
  const [newFact, setNewFact] = useState("");
  const [ollama, setOllama] = useState<OllamaStatus | null>(null);
  const [model, setModel] = useState("");
  const [question, setQuestion] = useState("");
  const [answer, setAnswer] = useState<string | null>(null);
  const [asking, setAsking] = useState(false);

  const refresh = () => {
    setPrefs(getLearning());
    setVocab(readVocab());
    const tiles = [...BUILT_IN_TILES, ...loadCustomTiles()];
    setUsageState(
      Object.entries(getUsage())
        .map(([id, arr]) => ({ label: tiles.find((x) => x.id === id)?.en ?? id, count: arr.reduce((a, b) => a + b, 0) }))
        .sort((a, b) => b.count - a.count)
        .slice(0, 12),
    );
    setRoutinesState(
      Object.entries(getRoutines())
        .map(([path, arr]) => ({ path, total: arr.reduce((a, b) => a + b, 0), peak: arr.indexOf(Math.max(...arr)) }))
        .sort((a, b) => b.total - a.total),
    );
    setFactsState(getFacts());
  };

  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect -- read on-device memory once
    refresh();
    setModel(getModelChoice());
  }, []);

  const [checking, setChecking] = useState(false);
  const checkOllama = async () => {
    setChecking(true);
    const s = await detectOllama();
    setOllama(s);
    if (s.ok && !getModelChoice()) setModel(s.models[0]!);
    setChecking(false);
  };

  const updatePrefs = (p: Partial<LearningPrefs>) => {
    const next = { ...prefs, ...p };
    setPrefs(next);
    setLearning(next);
  };

  const ask = async () => {
    const q = question.trim();
    if (!q) return;
    const fact = extractRemember(q);
    if (fact) {
      const next = [...facts, fact];
      saveFacts(next);
      setFactsState(next);
      setAnswer(`Okay, I'll remember: “${fact}”`);
      setQuestion("");
      return;
    }
    if (!ollama?.ok || !model) return;
    setAsking(true);
    setAnswer(null);
    try {
      setAnswer(await askLocalAI(model, q, facts));
    } catch (e) {
      setAnswer((e as Error).message);
    } finally {
      setAsking(false);
    }
  };

  return (
    <div className="grid gap-6">
      <section aria-labelledby="learn" className="rounded-[var(--radius-card)] border border-line bg-surface p-5">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <h2 id="learn" className="flex items-center gap-2 font-display font-semibold text-fg"><Brain aria-hidden className="size-5 text-accent" /> Learning</h2>
          <Badge tone={prefs.enabled ? "success" : "neutral"}>{prefs.enabled ? "On" : "Off"}</Badge>
        </div>
        <label className="mt-4 flex items-start gap-3 rounded-lg border border-line p-3">
          <input type="checkbox" className="mt-1 size-4 accent-[var(--accent)]" checked={prefs.enabled} onChange={(e) => updatePrefs({ enabled: e.target.checked })} />
          <span>
            <span className="font-medium text-fg">Let Frha AI learn from how I use it</span>
            <span className="block text-sm text-muted">Learns your words for keyboard suggestions, which board tiles you use at which time, and which screens you open when. Everything stays in this browser. Nothing is learned on sign-in pages, and no screen content is recorded.</span>
          </span>
        </label>
        <label className="mt-3 flex items-center gap-3 text-sm text-fg">
          <input type="checkbox" className="size-4 accent-[var(--accent)]" disabled={!prefs.enabled} checked={prefs.routines} onChange={(e) => updatePrefs({ routines: e.target.checked })} />
          Learn daily routines (which screens I open at which time)
        </label>
      </section>

      <section aria-labelledby="learned" className="rounded-[var(--radius-card)] border border-line bg-surface p-5">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <h2 id="learned" className="font-display font-semibold text-fg">What Frha AI has learned</h2>
          <Button
            variant="danger"
            size="sm"
            onClick={() => {
              forgetVocabulary();
              clearUsage();
              clearRoutines();
              saveFacts([]);
              refresh();
            }}
          >
            <Trash2 /> Delete everything learned
          </Button>
        </div>
        <div className="mt-5 grid gap-6 md:grid-cols-3">
          <div>
            <div className="flex items-center justify-between"><h3 className="text-sm font-semibold text-fg">My words ({vocab.length})</h3>{vocab.length > 0 && <Button size="sm" variant="ghost" onClick={() => { forgetVocabulary(); refresh(); }}>Delete</Button>}</div>
            <p className="mt-2 flex flex-wrap gap-1.5 text-sm">{vocab.length ? vocab.slice(0, 30).map(([w, c]) => <span key={w} className="rounded-full bg-surface-2 px-2 py-0.5 text-fg">{w} <span className="text-muted">{c}</span></span>) : <span className="text-muted">Nothing yet.</span>}</p>
          </div>
          <div>
            <div className="flex items-center justify-between"><h3 className="text-sm font-semibold text-fg">Board tiles used</h3>{usage.length > 0 && <Button size="sm" variant="ghost" onClick={() => { clearUsage(); refresh(); }}>Delete</Button>}</div>
            <ul className="mt-2 grid gap-1 text-sm">{usage.length ? usage.map((u) => <li key={u.label} className="flex justify-between"><span className="text-fg">{u.label}</span><span className="tabular-nums text-muted">{u.count}×</span></li>) : <li className="text-muted">Nothing yet.</li>}</ul>
          </div>
          <div>
            <div className="flex items-center justify-between"><h3 className="text-sm font-semibold text-fg">Routines</h3>{routines.length > 0 && <Button size="sm" variant="ghost" onClick={() => { clearRoutines(); refresh(); }}>Delete</Button>}</div>
            <ul className="mt-2 grid gap-1 text-sm">{routines.length ? routines.map((r) => <li key={r.path} className="flex justify-between"><span className="text-fg">{screenNames[r.path] ?? r.path}</span><span className="text-muted">most at {r.peak}:00 · {r.total}×</span></li>) : <li className="text-muted">Nothing yet.</li>}</ul>
          </div>
        </div>
      </section>

      <section aria-labelledby="teach" className="rounded-[var(--radius-card)] border border-line bg-surface p-5">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <h2 id="teach" className="font-display font-semibold text-fg">Teach Mode · routines you record</h2>
          {mem.recording ? (
            <Button variant="danger" onClick={mem.cancelRecording}><CircleStop /> Cancel recording</Button>
          ) : (
            <Button onClick={mem.startRecording}><Play /> Record a new routine</Button>
          )}
        </div>
        <p className="mt-2 max-w-3xl text-sm text-muted">Press Record, then do the task once, for example open the communication board and choose “People”. Save it with a name and an optional phrase like “mera board kholo”. Saying the phrase asks before running.</p>
        <ul className="mt-4 divide-y divide-line">
          {mem.macros.length === 0 && <li className="py-3 text-sm text-muted">No routines yet.</li>}
          {mem.macros.map((m) => (
            <li key={m.id} className="flex flex-wrap items-center justify-between gap-3 py-3">
              <span>
                <span className="font-medium text-fg">{m.name}</span>
                <span className="block text-sm text-muted">{m.steps.length} steps{m.phrase ? ` · say “${m.phrase}”` : ""}</span>
              </span>
              <span className="flex gap-2">
                <Button size="sm" variant="secondary" onClick={() => mem.requestRun(m)}><Play /> Run</Button>
                <Button size="sm" variant="ghost" aria-label={`Delete ${m.name}`} onClick={() => mem.deleteMacro(m.id)}><Trash2 /></Button>
              </span>
            </li>
          ))}
        </ul>
      </section>

      <section aria-labelledby="ai" className="rounded-[var(--radius-card)] border border-line bg-surface p-5">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <h2 id="ai" className="flex items-center gap-2 font-display font-semibold text-fg"><Bot aria-hidden className="size-5 text-accent" /> Local AI assistant (optional)</h2>
          <div className="flex items-center gap-2">
            <Badge tone={ollama?.ok ? "success" : "neutral"}>{ollama === null ? "Not checked" : ollama.ok ? `Ollama connected · ${ollama.models.length} model${ollama.models.length === 1 ? "" : "s"}` : "Not connected"}</Badge>
            <Button size="sm" variant="secondary" onClick={() => void checkOllama()} loading={checking}>{ollama ? "Check again" : "Check for local AI"}</Button>
          </div>
        </div>
        {ollama && !ollama.ok && (
          <div className="mt-3 rounded-lg bg-surface-2 p-4 text-sm text-muted">
            {ollama.error === "no-models" ? (
              <p>Ollama is running but has no models. Install one, for example: <code className="rounded bg-surface px-1">ollama pull llama3.2:3b</code></p>
            ) : (
              <>
                <p>The assistant runs on your own computer with <a className="font-medium text-accent underline" href="https://ollama.com" target="_blank" rel="noopener noreferrer">Ollama</a> (free). Nothing is sent to the internet.</p>
                <ol className="mt-2 list-decimal space-y-1 pl-5">
                  <li>Install Ollama and run <code className="rounded bg-surface px-1">ollama pull llama3.2:3b</code></li>
                  <li>Allow this site: start Ollama with <code className="rounded bg-surface px-1">OLLAMA_ORIGINS={typeof window !== "undefined" ? window.location.origin : "<this site>"}</code></li>
                  <li>Reload this page.</li>
                </ol>
              </>
            )}
          </div>
        )}
        <div className="mt-4 grid gap-3">
          {ollama?.ok && (
            <label className="grid max-w-sm gap-1 text-sm">
              <span className="font-medium text-fg">Model</span>
              <select className="h-10 rounded-[var(--radius-control)] border border-line-strong bg-surface px-3" value={model} onChange={(e) => { setModel(e.target.value); setModelChoice(e.target.value); }}>
                {ollama.models.map((m) => <option key={m} value={m}>{m}</option>)}
              </select>
            </label>
          )}
          <label htmlFor="q" className="text-sm font-medium text-fg">Ask, or say “remember that …” / “याद रखो कि …”</label>
          <Textarea id="q" value={question} onChange={(e) => setQuestion(e.target.value)} placeholder="Remember that my son Rahul calls at 7 pm" className="min-h-20" />
          <div className="flex gap-2">
            <Button onClick={() => void ask()} loading={asking} disabled={!question.trim() || (!ollama?.ok && !extractRemember(question))}>Send</Button>
          </div>
          {answer && <p className="rounded-lg border border-line bg-surface-2 p-3 text-fg" aria-live="polite">{answer}</p>}
        </div>
        <h3 className="mt-6 text-sm font-semibold text-fg">Things I asked it to remember ({facts.length})</h3>
        <form
          className="mt-2 flex gap-2"
          onSubmit={(e) => {
            e.preventDefault();
            if (!newFact.trim()) return;
            const next = [...facts, newFact.trim()];
            saveFacts(next);
            setFactsState(next);
            setNewFact("");
          }}
        >
          <label htmlFor="fact" className="sr-only">Add something to remember</label>
          <Input id="fact" value={newFact} onChange={(e) => setNewFact(e.target.value)} placeholder="I prefer Hindi" />
          <Button type="submit" variant="secondary">Add</Button>
        </form>
        <ul className="mt-3 divide-y divide-line text-sm">
          {facts.map((f, i) => (
            <li key={`${f}-${i}`} className="flex items-center justify-between gap-3 py-2">
              <span className="text-fg">{f}</span>
              <Button size="sm" variant="ghost" aria-label={`Forget ${f}`} onClick={() => { const next = facts.filter((_, j) => j !== i); saveFacts(next); setFactsState(next); }}><Trash2 /></Button>
            </li>
          ))}
        </ul>
      </section>
    </div>
  );
}
