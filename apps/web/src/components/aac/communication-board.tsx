"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import {
  GlassWater, Soup, Bath, Pill, Activity, Snowflake, Sun, Moon, RefreshCw, HandHelping, Siren, Smile, Frown, BatteryLow, ShieldAlert, Meh, Heart, Brain, CircleDot, HeartPulse, PersonStanding, Wind, Hand, UserRound, Stethoscope, BriefcaseMedical, Check, HeartHandshake, Hourglass, CircleHelp, Repeat, Tv, Music, Lightbulb, Fan, Trees, Smartphone, MessageSquare,
  Plus, Sparkles, Trash2, Volume2, X, type LucideIcon,
} from "lucide-react";
import { Button } from "@/components/ui/button";
import { Field, Input } from "@/components/ui/field";
import { BUILT_IN_TILES, CATEGORY_LABELS, loadCustomTiles, recordUse, saveCustomTiles, suggestedNow, type AacCategory, type AacTile } from "@/lib/aac";
import { useTracking } from "@/lib/engines/tracking-provider";
import { useScanning } from "@/lib/scanning";
import { speak } from "@/lib/speech";
import { cn } from "@/lib/utils";

type SpeakLang = "hi" | "en" | "both";

/** Only the icons the board uses, so the page doesn't ship the whole icon library. */
const ICONS: Record<string, LucideIcon> = { GlassWater, Soup, Bath, Pill, Activity, Snowflake, Sun, Moon, RefreshCw, HandHelping, Siren, Smile, Frown, BatteryLow, ShieldAlert, Meh, Heart, Brain, CircleDot, HeartPulse, PersonStanding, Wind, Hand, UserRound, Stethoscope, BriefcaseMedical, Check, X, HeartHandshake, Hourglass, CircleHelp, Repeat, Tv, Music, Lightbulb, Fan, Trees, Smartphone, MessageSquare };

function TileIcon({ name, className }: { name: string; className?: string }) {
  const I = ICONS[name] ?? MessageSquare;
  return <I aria-hidden className={className} />;
}

export function CommunicationBoard() {
  const t = useTracking();
  const [custom, setCustom] = useState<AacTile[]>([]);
  const [category, setCategory] = useState<AacCategory | "all">("needs");
  const [lang, setLang] = useState<SpeakLang>("hi");
  const [last, setLast] = useState<AacTile | null>(null);
  const [editing, setEditing] = useState(false);
  const [draft, setDraft] = useState({ en: "", hi: "", category: "people" as AacCategory });
  const [scanning, setScanning] = useState(false);
  const [suggested, setSuggested] = useState<AacTile[]>([]);
  const rootRef = useRef<HTMLDivElement>(null);
  useScanning(rootRef, scanning, 1500);

  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect -- load saved tiles and preferences once
    setCustom(loadCustomTiles());
    try {
      const l = localStorage.getItem("frha-aac-lang") as SpeakLang | null;
      if (l) setLang(l);
    } catch {}
  }, []);

  const all = useMemo(() => [...BUILT_IN_TILES, ...custom], [custom]);
  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect -- recompute suggestions from on-device usage
    setSuggested(suggestedNow(all));
  }, [all, last]);

  const visible = category === "all" ? all : all.filter((x) => x.category === category);

  const say = (tile: AacTile) => {
    setLast(tile);
    recordUse(tile.id);
    if (tile.sos) {
      t.dispatch("touch", "sos", { metadata: { gesture: "communication board" } });
    }
    const text = lang === "hi" ? tile.hi : lang === "en" ? tile.en : `${tile.hi}. ${tile.en}`;
    speak(text, lang === "en" ? "en-IN" : "hi-IN");
  };

  const tileCls = "group flex min-h-32 flex-col items-center justify-center gap-2 rounded-2xl border-2 border-line bg-surface p-3 text-center shadow-soft transition-colors hover:border-accent hover:bg-accent-soft sm:min-h-36";

  // Group visible tiles into rows of 4 for scanning
  const rows: AacTile[][] = [];
  for (let i = 0; i < visible.length; i += 4) rows.push(visible.slice(i, i + 4));

  return (
    <div className="grid gap-5">
      <div className="flex min-h-20 items-center gap-4 rounded-[var(--radius-card)] border border-line bg-surface p-4 shadow-card" aria-live="assertive">
        {last ? (
          <>
            <span className={cn("inline-flex size-14 shrink-0 items-center justify-center rounded-xl", last.sos ? "bg-error text-white" : "bg-accent-soft text-accent")}>
              <TileIcon name={last.icon} className="size-7" />
            </span>
            <div className="min-w-0 flex-1">
              <p className="text-2xl font-semibold text-fg" lang="hi">{last.hi}</p>
              <p className="text-muted">{last.en}</p>
            </div>
            <Button size="lg" variant="secondary" onClick={() => say(last)}><Volume2 /> Again</Button>
          </>
        ) : (
          <p className="text-lg text-muted">Look at a tile, tap it, or scan to it. It will be spoken aloud.</p>
        )}
      </div>

      <div className="flex flex-wrap items-center gap-2" role="tablist" aria-label="Categories">
        {(["all", ...Object.keys(CATEGORY_LABELS)] as (AacCategory | "all")[]).map((c) => (
          <button
            key={c}
            type="button"
            role="tab"
            aria-selected={category === c}
            onClick={() => setCategory(c)}
            className={cn("min-h-12 rounded-full border px-4 text-base font-medium", category === c ? "border-accent bg-accent text-on-accent" : "border-line bg-surface text-fg hover:border-line-strong")}
          >
            {c === "all" ? "All · सभी" : `${CATEGORY_LABELS[c].en} · ${CATEGORY_LABELS[c].hi}`}
          </button>
        ))}
      </div>

      {suggested.length > 0 && (
        <section aria-labelledby="suggested">
          <h2 id="suggested" className="mb-2 flex items-center gap-2 text-sm font-semibold text-muted"><Sparkles aria-hidden className="size-4 text-accent" /> Often used around this time (learned on this device)</h2>
          <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
            {suggested.map((tile) => (
              <button key={`s-${tile.id}`} type="button" onClick={() => say(tile)} className={cn(tileCls, "min-h-24 sm:min-h-24")}>
                <span className="font-semibold text-fg" lang="hi">{tile.hi}</span>
              </button>
            ))}
          </div>
        </section>
      )}

      <div ref={rootRef} data-scan-root className="grid gap-3">
        {rows.map((row, i) => (
          <div key={i} data-scan-row className="grid grid-cols-2 gap-3 sm:grid-cols-4">
            {row.map((tile) => (
              <button key={tile.id} type="button" onClick={() => say(tile)} className={cn(tileCls, tile.sos && "border-error/40 bg-error-soft hover:border-error hover:bg-error-soft")}>
                <TileIcon name={tile.icon} className={cn("size-9", tile.sos ? "text-error-text" : "text-accent")} />
                <span className="text-lg font-semibold leading-snug text-fg" lang="hi">{tile.hi}</span>
                <span className="text-sm text-muted">{tile.en}</span>
              </button>
            ))}
          </div>
        ))}
      </div>

      <div className="flex flex-wrap items-center gap-4 rounded-[var(--radius-card)] border border-line bg-surface p-4 text-sm">
        <label className="flex items-center gap-2 text-fg">
          Speak in
          <select
            className="h-10 rounded-[var(--radius-control)] border border-line-strong bg-surface px-3"
            value={lang}
            onChange={(e) => {
              const l = e.target.value as SpeakLang;
              setLang(l);
              try {
                localStorage.setItem("frha-aac-lang", l);
              } catch {}
            }}
          >
            <option value="hi">हिंदी</option>
            <option value="en">English</option>
            <option value="both">दोनों / Both</option>
          </select>
        </label>
        <label className="flex items-center gap-2 text-fg">
          <input type="checkbox" className="size-4 accent-[var(--accent)]" checked={scanning} onChange={(e) => setScanning(e.target.checked)} />
          Scanning mode
        </label>
        <Button variant="secondary" size="sm" onClick={() => setEditing((e) => !e)}>{editing ? <X /> : <Plus />} {editing ? "Close" : "Add my own tile"}</Button>
      </div>

      {editing && (
        <section aria-labelledby="custom" className="rounded-[var(--radius-card)] border border-line bg-surface p-5">
          <h2 id="custom" className="font-display font-semibold text-fg">My tiles</h2>
          <p className="mt-1 text-sm text-muted">Add names of family members, favourite foods or anything you say often. Saved on this device.</p>
          <form
            className="mt-4 grid gap-4 sm:grid-cols-[1fr_1fr_auto_auto] sm:items-end"
            onSubmit={(e) => {
              e.preventDefault();
              if (!draft.en.trim() && !draft.hi.trim()) return;
              const tile: AacTile = { id: `c-${Date.now()}`, en: draft.en.trim() || draft.hi.trim(), hi: draft.hi.trim() || draft.en.trim(), icon: "MessageSquare", category: draft.category, custom: true };
              const next = [...custom, tile];
              setCustom(next);
              saveCustomTiles(next);
              setDraft({ en: "", hi: "", category: draft.category });
            }}
          >
            <Field label="Hindi text" htmlFor="c-hi"><Input id="c-hi" lang="hi" value={draft.hi} onChange={(e) => setDraft({ ...draft, hi: e.target.value })} placeholder="राहुल को बुलाओ" /></Field>
            <Field label="English text" htmlFor="c-en"><Input id="c-en" value={draft.en} onChange={(e) => setDraft({ ...draft, en: e.target.value })} placeholder="Call Rahul" /></Field>
            <Field label="Category" htmlFor="c-cat">
              <select id="c-cat" className="h-11 rounded-[var(--radius-control)] border border-line-strong bg-surface px-3" value={draft.category} onChange={(e) => setDraft({ ...draft, category: e.target.value as AacCategory })}>
                {(Object.keys(CATEGORY_LABELS) as AacCategory[]).map((c) => <option key={c} value={c}>{CATEGORY_LABELS[c].en}</option>)}
              </select>
            </Field>
            <Button type="submit">Add tile</Button>
          </form>
          {custom.length > 0 && (
            <ul className="mt-5 divide-y divide-line">
              {custom.map((c) => (
                <li key={c.id} className="flex items-center justify-between gap-3 py-2.5 text-sm">
                  <span><span className="font-medium text-fg" lang="hi">{c.hi}</span> <span className="text-muted">· {c.en} · {CATEGORY_LABELS[c.category].en}</span></span>
                  <Button
                    size="sm"
                    variant="ghost"
                    aria-label={`Delete ${c.en}`}
                    onClick={() => {
                      const next = custom.filter((x) => x.id !== c.id);
                      setCustom(next);
                      saveCustomTiles(next);
                    }}
                  >
                    <Trash2 />
                  </Button>
                </li>
              ))}
            </ul>
          )}
        </section>
      )}
    </div>
  );
}
