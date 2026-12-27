"use client";

import { useEffect, useRef, useState } from "react";

/**
 * Row/column scanning for people who can't point reliably: rows highlight one by one,
 * a "select" (Space/Enter key, a switch, a blink or a voice "click") picks the row,
 * then keys in that row highlight; another select presses the key.
 *
 * Markup: container with [data-scan-root]; rows with [data-scan-row]; keys are buttons inside rows.
 */
export function useScanning(rootRef: React.RefObject<HTMLElement | null>, enabled: boolean, intervalMs: number) {
  const [level, setLevel] = useState<"row" | "key">("row");
  const idx = useRef({ row: 0, key: 0 });
  const levelRef = useRef(level);
  useEffect(() => {
    levelRef.current = level;
  }, [level]);

  useEffect(() => {
    const root = rootRef.current;
    if (!enabled || !root) return;
    root.setAttribute("data-scan-active", "");
    const rows = () => Array.from(root.querySelectorAll<HTMLElement>("[data-scan-row]"));
    const keys = (row: HTMLElement) => Array.from(row.querySelectorAll<HTMLElement>("button:not([disabled])"));
    const clear = () => root.querySelectorAll("[data-scan-hl]").forEach((el) => el.removeAttribute("data-scan-hl"));
    const paint = () => {
      clear();
      const r = rows();
      if (!r.length) return;
      idx.current.row %= r.length;
      const row = r[idx.current.row]!;
      if (levelRef.current === "row") {
        row.setAttribute("data-scan-hl", "row");
      } else {
        const k = keys(row);
        if (!k.length) return;
        idx.current.key %= k.length;
        const key = k[idx.current.key]!;
        key.setAttribute("data-scan-hl", "key");
        key.focus({ preventScroll: true });
      }
    };
    paint();
    let keyLoops = 0;
    const tick = setInterval(() => {
      if (levelRef.current === "row") {
        idx.current.row++;
      } else {
        const row = rows()[idx.current.row];
        const k = row ? keys(row) : [];
        idx.current.key++;
        if (idx.current.key >= k.length) {
          idx.current.key = 0;
          keyLoops++;
          // after two passes without a choice, go back to row scanning
          if (keyLoops >= 2) {
            keyLoops = 0;
            setLevel("row");
            levelRef.current = "row";
          }
        }
      }
      paint();
    }, intervalMs);

    const select = (e?: Event) => {
      e?.preventDefault();
      if (levelRef.current === "row") {
        idx.current.key = 0;
        keyLoops = 0;
        setLevel("key");
        levelRef.current = "key";
      } else {
        const row = rows()[idx.current.row];
        const key = row ? keys(row)[idx.current.key] : undefined;
        key?.click();
        setLevel("row");
        levelRef.current = "row";
      }
      paint();
    };
    const onKey = (e: KeyboardEvent) => {
      if (e.key === " " || e.key === "Enter") select(e);
    };
    // Other inputs (blink, voice, hand) send a cancelable "frha:select" event via the action runner.
    const onSelect = (e: Event) => select(e);
    window.addEventListener("keydown", onKey, true);
    window.addEventListener("frha:select", onSelect);
    return () => {
      clearInterval(tick);
      window.removeEventListener("keydown", onKey, true);
      window.removeEventListener("frha:select", onSelect);
      clear();
      root.removeAttribute("data-scan-active");
    };
  }, [enabled, intervalMs, rootRef]);

  return level;
}
