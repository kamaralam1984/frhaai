"use client";

import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState } from "react";
import { usePathname, useRouter } from "next/navigation";
import { activate } from "@frha/engines/actions";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/field";
import { useTracking } from "@/lib/engines/tracking-provider";
import { recordVisit } from "@/lib/memory/learning";
import { findByLabel, labelOf, loadMacros, normalizePhrase, saveMacros, type Macro, type MacroStep } from "@/lib/memory/macros";

interface MemoryCtx {
  recording: boolean;
  steps: MacroStep[];
  startRecording: () => void;
  cancelRecording: () => void;
  macros: Macro[];
  deleteMacro: (id: string) => void;
  requestRun: (m: Macro) => void;
}

const Ctx = createContext<MemoryCtx | null>(null);

const wait = (ms: number) => new Promise((r) => setTimeout(r, ms));

/** Teach Mode recorder/runner + routine recording, for the app shell. */
export function MemoryProvider({ children }: { children: React.ReactNode }) {
  const router = useRouter();
  const pathname = usePathname();
  const { subscribeTranscript, announce } = useTracking();
  const [recording, setRecording] = useState(false);
  const [steps, setSteps] = useState<MacroStep[]>([]);
  const [macros, setMacros] = useState<Macro[]>([]);
  const [pending, setPending] = useState<Macro | null>(null);
  const [running, setRunning] = useState<string | null>(null);
  const [name, setName] = useState("");
  const [phrase, setPhrase] = useState("");
  const macrosRef = useRef(macros);

  useEffect(() => {
    macrosRef.current = macros;
  }, [macros]);

  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect -- load saved macros once
    setMacros(loadMacros());
  }, []);

  // Routine learning (opt-in, checked inside recordVisit).
  useEffect(() => {
    recordVisit(pathname);
  }, [pathname]);

  // Record screens visited while recording.
  useEffect(() => {
    if (!recording) return;
    // eslint-disable-next-line react-hooks/set-state-in-effect -- add a navigation step while recording
    setSteps((s) => (s[s.length - 1]?.path === pathname && !s[s.length - 1]?.label ? s : [...s, { path: pathname }]));
  }, [pathname, recording]);

  // Record control presses while recording (labels only; never typed text).
  useEffect(() => {
    if (!recording) return;
    const onClick = (e: MouseEvent) => {
      const el = (e.target as Element | null)?.closest("a, button, [role='button'], [role='tab']");
      if (!el || el.closest("[data-macro-ignore]")) return;
      const label = labelOf(el);
      if (!label) return;
      setSteps((s) => [...s, { path: location.pathname, label, tag: el.tagName.toLowerCase() }]);
    };
    document.addEventListener("click", onClick, true);
    return () => document.removeEventListener("click", onClick, true);
  }, [recording]);

  // Spoken macro phrases (only exact phrase matches; always confirmed before running).
  useEffect(() => {
    return subscribeTranscript((tr) => {
      if (!tr.isFinal) return;
      const p = normalizePhrase(tr.text);
      const m = macrosRef.current.find((x) => x.phrase && normalizePhrase(x.phrase) === p);
      if (m) setPending(m);
    });
  }, [subscribeTranscript]);

  const run = useCallback(
    async (m: Macro) => {
      setRunning(m.name);
      try {
        for (const step of m.steps) {
          if (location.pathname !== step.path) {
            router.push(step.path);
            for (let i = 0; i < 30 && location.pathname !== step.path; i++) await wait(100);
            await wait(400);
          }
          if (step.label) {
            const el = findByLabel(step.label, step.tag);
            if (!el) {
              announce(`Couldn't find “${step.label}”. Stopped the routine.`);
              return;
            }
            activate(el);
            await wait(500);
          }
        }
        announce(`Done: ${m.name}`);
      } finally {
        setRunning(null);
      }
    },
    [router, announce],
  );

  const value = useMemo<MemoryCtx>(
    () => ({
      recording,
      steps,
      startRecording: () => {
        setSteps([{ path: location.pathname }]);
        setName("");
        setPhrase("");
        setRecording(true);
      },
      cancelRecording: () => {
        setRecording(false);
        setSteps([]);
      },
      macros,
      deleteMacro: (id) => {
        const next = macros.filter((m) => m.id !== id);
        setMacros(next);
        saveMacros(next);
      },
      requestRun: (m) => setPending(m),
    }),
    [recording, steps, macros],
  );

  return (
    <Ctx.Provider value={value}>
      {children}
      {recording && (
        <div data-macro-ignore data-gaze-ignore className="fixed inset-x-0 bottom-0 z-[92] border-t border-line bg-surface p-4 shadow-float">
          <form
            className="mx-auto flex max-w-5xl flex-wrap items-end gap-3"
            onSubmit={(e) => {
              e.preventDefault();
              if (!name.trim() || steps.length < 2) return;
              const m: Macro = { id: `m-${Date.now()}`, name: name.trim(), phrase: phrase.trim(), steps, createdAt: Date.now() };
              const next = [...macros, m];
              setMacros(next);
              saveMacros(next);
              setRecording(false);
              setSteps([]);
              announce(`Saved routine “${m.name}”`);
            }}
          >
            <p className="mr-auto text-sm font-medium text-fg" aria-live="polite">
              <span className="mr-2 inline-block size-2.5 animate-pulse rounded-full bg-error" aria-hidden />
              Recording · {steps.length} step{steps.length === 1 ? "" : "s"}. Do the task now, then save.
            </p>
            <label className="grid gap-1 text-xs text-muted">Name<Input value={name} onChange={(e) => setName(e.target.value)} placeholder="Open my board" className="h-10" /></label>
            <label className="grid gap-1 text-xs text-muted">Voice phrase (optional)<Input value={phrase} onChange={(e) => setPhrase(e.target.value)} placeholder="mera board kholo" className="h-10" /></label>
            <Button type="submit" disabled={!name.trim() || steps.length < 2}>Save routine</Button>
            <Button type="button" variant="ghost" onClick={value.cancelRecording}>Cancel</Button>
          </form>
        </div>
      )}
      {pending && (
        <div className="fixed inset-0 z-[96] flex items-center justify-center bg-black/50 p-4" role="alertdialog" aria-modal="true" aria-labelledby="macro-title" data-macro-ignore>
          <div className="w-full max-w-md rounded-[var(--radius-card)] bg-surface p-6 shadow-float">
            <h2 id="macro-title" className="text-xl font-semibold text-fg">Run “{pending.name}”?</h2>
            <p className="mt-1 text-muted">{pending.steps.length} steps. Learned routines never run without asking.</p>
            <div className="mt-6 grid grid-cols-2 gap-3">
              <Button size="lg" className="min-h-16" onClick={() => { const m = pending; setPending(null); void run(m); }}>Yes · हाँ</Button>
              <Button size="lg" variant="secondary" className="min-h-16" onClick={() => setPending(null)} autoFocus>No · नहीं</Button>
            </div>
          </div>
        </div>
      )}
      {running && <p role="status" className="fixed left-1/2 top-3 z-[93] -translate-x-1/2 rounded-full bg-fg px-4 py-2 text-sm text-bg">Running “{running}”…</p>}
    </Ctx.Provider>
  );
}

export function useMemoryCtx() {
  const c = useContext(Ctx);
  if (!c) throw new Error("useMemoryCtx must be used inside MemoryProvider");
  return c;
}
