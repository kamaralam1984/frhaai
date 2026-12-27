"use client";

import { REACTION_EMOJI, SITE_GUIDE, SMART_ACTION_LABELS, showReactionBurst, type ReactionAction, type SmartAction } from "@frha/engines/actions";

/** What each smart action does on popular apps, plus a live preview of the reaction effects. */
export function SiteGuide() {
  return (
    <section aria-labelledby="apps" className="rounded-[var(--radius-card)] border border-line bg-surface p-5">
      <h2 id="apps" className="font-display font-semibold text-fg">Works the right way in each app</h2>
      <p className="mt-1 text-sm text-muted">
        Pick a reaction or video action for any gesture. With the Frha AI extension it presses the matching button on the site you&apos;re on. If a site has no such reaction, it&apos;s shown on screen only, and Frha AI says so. A second like never un-likes.
      </p>

      <h3 className="mt-5 text-sm font-semibold text-fg">Try the reaction effects</h3>
      <div className="mt-2 flex flex-wrap gap-2">
        {(Object.keys(REACTION_EMOJI) as ReactionAction[]).map((r) => (
          <button
            key={r}
            type="button"
            onClick={(e) => {
              const b = e.currentTarget.getBoundingClientRect();
              showReactionBurst(REACTION_EMOJI[r], { x: b.left + b.width / 2, y: b.top });
            }}
            className="inline-flex min-h-11 items-center gap-1.5 rounded-full border border-line bg-surface-2 px-3.5 text-sm font-medium text-fg transition hover:border-accent hover:bg-accent-soft"
          >
            {SMART_ACTION_LABELS[r]}
          </button>
        ))}
      </div>

      <div className="mt-6 grid gap-4 sm:grid-cols-2 xl:grid-cols-3">
        {SITE_GUIDE.map((g) => (
          <div key={g.site} className="rounded-lg border border-line p-4">
            <h3 className="font-semibold text-fg">{g.site}</h3>
            <dl className="mt-2 grid gap-1.5 text-sm">
              {(Object.entries(g.actions) as [SmartAction, string][]).map(([a, what]) => (
                <div key={a} className="grid grid-cols-[minmax(0,1fr)_minmax(0,1.2fr)] gap-2">
                  <dt className="text-muted">{SMART_ACTION_LABELS[a]}</dt>
                  <dd className="text-fg">{what}</dd>
                </div>
              ))}
            </dl>
          </div>
        ))}
      </div>
    </section>
  );
}
