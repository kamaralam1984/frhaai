"use client";

import { useSearchParams } from "next/navigation";
import { useEffect, useState } from "react";
import { BookmarkPlus, ExternalLink, Puzzle, Search, Trash2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/field";

interface Bookmark {
  title: string;
  url: string;
}

const DEFAULTS: Bookmark[] = [
  { title: "YouTube", url: "https://www.youtube.com" },
  { title: "Google", url: "https://www.google.com" },
  { title: "Wikipedia (हिंदी)", url: "https://hi.wikipedia.org" },
  { title: "WhatsApp Web", url: "https://web.whatsapp.com" },
];

function toUrl(input: string) {
  const s = input.trim();
  if (/^https?:\/\//i.test(s)) return s;
  if (/^[\w-]+(\.[\w-]+)+(\/.*)?$/.test(s)) return `https://${s}`;
  return `https://duckduckgo.com/?q=${encodeURIComponent(s)}`;
}

/**
 * Minimal launcher. Websites can't be controlled from inside another website (browser security),
 * so this opens sites in a new tab and points to the browser extension for hands-free control there.
 */
export function SmartBrowser() {
  const params = useSearchParams();
  const [q, setQ] = useState("");
  const [bookmarks, setBookmarks] = useState<Bookmark[]>(DEFAULTS);

  useEffect(() => {
    try {
      const b = localStorage.getItem("frha-bookmarks");
      // eslint-disable-next-line react-hooks/set-state-in-effect -- restore saved bookmarks once
      if (b) setBookmarks(JSON.parse(b) as Bookmark[]);
    } catch {}
    const initial = params.get("q");
    if (initial) setQ(initial);
  }, [params]);

  const save = (b: Bookmark[]) => {
    setBookmarks(b);
    try {
      localStorage.setItem("frha-bookmarks", JSON.stringify(b));
    } catch {}
  };

  return (
    <div className="grid gap-6">
      <form
        className="flex flex-col gap-3 rounded-[var(--radius-card)] border border-line bg-surface p-5 shadow-card sm:flex-row"
        onSubmit={(e) => {
          e.preventDefault();
          if (q.trim()) window.open(toUrl(q), "_blank", "noopener,noreferrer");
        }}
      >
        <label htmlFor="sb-q" className="sr-only">Website or search</label>
        <Input id="sb-q" value={q} onChange={(e) => setQ(e.target.value)} placeholder="Type a website or search…  वेबसाइट या खोज लिखें" className="h-14 text-lg" />
        <div className="flex gap-2">
          <Button type="submit" size="lg" className="h-14"><Search /> Go</Button>
          <Button type="button" size="lg" variant="secondary" className="h-14" disabled={!q.trim()} onClick={() => save([...bookmarks, { title: q.trim(), url: toUrl(q) }])}><BookmarkPlus /> Save</Button>
        </div>
      </form>

      <section aria-labelledby="bm">
        <h2 id="bm" className="text-lg font-semibold text-fg">Bookmarks</h2>
        <ul className="mt-3 grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
          {bookmarks.map((b, i) => (
            <li key={`${b.url}-${i}`} className="flex items-stretch overflow-hidden rounded-xl border border-line bg-surface">
              <a href={b.url} target="_blank" rel="noopener noreferrer" className="flex min-h-20 flex-1 items-center gap-2 px-4 text-lg font-medium text-fg hover:bg-accent-soft">
                <ExternalLink aria-hidden className="size-5 text-accent" /> {b.title}
              </a>
              <button type="button" aria-label={`Remove ${b.title}`} onClick={() => save(bookmarks.filter((_, j) => j !== i))} className="px-3 text-muted hover:bg-surface-2 hover:text-fg">
                <Trash2 className="size-4" />
              </button>
            </li>
          ))}
        </ul>
      </section>

      <section className="flex gap-4 rounded-[var(--radius-card)] border border-line bg-accent-soft p-5">
        <Puzzle aria-hidden className="mt-1 size-6 shrink-0 text-accent" />
        <div>
          <h2 className="font-semibold text-fg">Control other websites hands-free</h2>
          <p className="mt-1 text-sm text-muted">Browsers don&apos;t let one website control another, so sites open in a new tab. The Frha AI browser extension brings eye, blink, head, hand and voice control to every website.</p>
        </div>
      </section>
    </div>
  );
}
