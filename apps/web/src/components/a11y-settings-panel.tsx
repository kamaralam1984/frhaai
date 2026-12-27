"use client";

import { useTheme } from "next-themes";
import { useSyncExternalStore } from "react";
import { useA11yPrefs } from "@/components/a11y-prefs-provider";
import { Button } from "@/components/ui/button";
import type { TextSize } from "@/lib/a11y-prefs";
import { cn } from "@/lib/utils";

const subscribe = () => () => {};

function Toggle({
  id,
  label,
  description,
  checked,
  onChange,
}: {
  id: string;
  label: string;
  description: string;
  checked: boolean;
  onChange: (v: boolean) => void;
}) {
  return (
    <div className="flex items-start justify-between gap-6 py-5">
      <div>
        <label htmlFor={id} className="font-medium text-fg">
          {label}
        </label>
        <p id={`${id}-desc`} className="mt-1 text-sm leading-relaxed text-muted">
          {description}
        </p>
      </div>
      <button
        id={id}
        type="button"
        role="switch"
        aria-checked={checked}
        aria-describedby={`${id}-desc`}
        onClick={() => onChange(!checked)}
        className={cn(
          "relative inline-flex h-7 w-12 shrink-0 items-center rounded-full border-2 border-transparent transition-colors",
          checked ? "bg-accent" : "bg-line-strong",
        )}
      >
        <span
          aria-hidden
          className={cn(
            "inline-block size-5 rounded-full bg-white shadow-soft transition-transform",
            checked ? "translate-x-5" : "translate-x-0.5",
          )}
        />
      </button>
    </div>
  );
}

function Segmented<T extends string>({
  legend,
  value,
  options,
  onChange,
}: {
  legend: string;
  value: T | undefined;
  options: { value: T; label: string }[];
  onChange: (v: T) => void;
}) {
  return (
    <fieldset className="py-5">
      <legend className="font-medium text-fg">{legend}</legend>
      <div className="mt-3 inline-flex flex-wrap gap-1 rounded-[var(--radius-control)] border border-line bg-surface-2 p-1">
        {options.map((o) => (
          <label
            key={o.value}
            className={cn(
              "cursor-pointer rounded-md px-4 py-2 text-sm font-medium transition-colors has-[:focus-visible]:outline-2 has-[:focus-visible]:outline-ring",
              value === o.value ? "bg-surface text-fg shadow-soft" : "text-muted hover:text-fg",
            )}
          >
            <input
              type="radio"
              className="sr-only"
              name={legend}
              value={o.value}
              checked={value === o.value}
              onChange={() => onChange(o.value)}
            />
            {o.label}
          </label>
        ))}
      </div>
    </fieldset>
  );
}

export function A11ySettingsPanel() {
  const { prefs, update, reset, ready } = useA11yPrefs();
  const { theme, setTheme } = useTheme();
  const mounted = useSyncExternalStore(subscribe, () => true, () => false);

  return (
    <div className="rounded-[var(--radius-card)] border border-line bg-surface p-6 shadow-card sm:p-8">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h2 className="text-xl font-semibold text-fg">Display settings</h2>
        <Button variant="ghost" size="sm" onClick={reset} disabled={!ready}>
          Reset to default
        </Button>
      </div>
      <p className="mt-1 text-sm text-muted">Changes apply instantly across the site and are saved on this device.</p>
      <div className="mt-2 divide-y divide-line">
        <Segmented<TextSize>
          legend="Text size"
          value={ready ? prefs.textSize : undefined}
          onChange={(v) => update({ textSize: v })}
          options={[
            { value: "default", label: "Default" },
            { value: "large", label: "Large" },
            { value: "xlarge", label: "Extra large" },
          ]}
        />
        <Segmented
          legend="Theme"
          value={mounted ? (theme as "light" | "dark" | "system") : undefined}
          onChange={(v) => setTheme(v)}
          options={[
            { value: "system", label: "Match system" },
            { value: "light", label: "Light" },
            { value: "dark", label: "Dark" },
          ]}
        />
        <Toggle
          id="a11y-contrast"
          label="High contrast"
          description="Darker text, stronger borders and focus outlines."
          checked={prefs.highContrast}
          onChange={(v) => update({ highContrast: v })}
        />
        <Toggle
          id="a11y-motion"
          label="Reduce motion"
          description="Turns off animations and transitions, even if your system setting allows them."
          checked={prefs.reduceMotion}
          onChange={(v) => update({ reduceMotion: v })}
        />
        <Toggle
          id="a11y-targets"
          label="Larger buttons"
          description="Makes buttons taller and wider. Helpful for eye, head and touch control."
          checked={prefs.largeTargets}
          onChange={(v) => update({ largeTargets: v })}
        />
      </div>
    </div>
  );
}
