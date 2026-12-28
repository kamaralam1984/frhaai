"use client";

import { useEffect, useRef, useState } from "react";
import { Monitor, ShieldAlert } from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { GlidePointer } from "@frha/engines/actions";
import { useTracking } from "@/lib/engines/tracking-provider";

interface FrhaDesktop {
  version: string;
  platform: string;
  screen: () => Promise<{ width: number; height: number; scaleFactor: number }>;
  accessibility: (prompt: boolean) => Promise<boolean>;
  moveCursor: (x: number, y: number) => void;
  click: () => Promise<boolean>;
  fullscreen: (on: boolean) => Promise<boolean>;
  onStop: (cb: () => void) => () => void;
}

declare global {
  interface Window {
    frhaDesktop?: FrhaDesktop;
  }
}

/**
 * Only shown inside the Frha AI desktop app. Moves the real OS cursor with gaze and clicks
 * after a steady dwell (or a long blink), so other applications can be used hands-free.
 */
export function SystemControl() {
  const t = useTracking();
  const [desktop, setDesktop] = useState<FrhaDesktop | null>(null);
  const [trusted, setTrusted] = useState<boolean | null>(null);
  const [on, setOn] = useState(false);
  const [dwellMs, setDwellMs] = useState(1200);
  const onRef = useRef(on);
  useEffect(() => {
    onRef.current = on;
  }, [on]);

  useEffect(() => {
    if (!window.frhaDesktop) return;
    // eslint-disable-next-line react-hooks/set-state-in-effect -- detect the desktop bridge once
    setDesktop(window.frhaDesktop);
    void window.frhaDesktop.accessibility(false).then(setTrusted);
    return window.frhaDesktop.onStop(() => {
      setOn(false);
      t.emergencyStop();
    });
  }, [t]);

  // Gaze → OS cursor, steady dwell → click.
  useEffect(() => {
    if (!desktop || !on) return;
    let anchor: { x: number; y: number; since: number } | null = null;
    let lastClick = 0;
    let armed = true;
    let last = 0;
    const glide = new GlidePointer();
    // Calibrated in full screen: gaze is already in display coordinates, wherever this window is now.
    const cal = t.calibration?.screen;
    const fullScreen = !!cal && Math.abs(cal.width - window.screen.width) < 20 && window.screen.height - cal.height < 60;
    const toScreen = (x: number, y: number) =>
      fullScreen
        ? { x, y: y + window.screen.height - cal.height }
        : { x: window.screenX + x, y: window.screenY + (window.outerHeight - window.innerHeight) + y };
    const unGaze = t.subscribeGaze((g) => {
      if (t.paused || g.confidence < 0.35) return;
      const now = performance.now();
      const p = toScreen(g.x, g.y);
      if (now - last > 33) {
        last = now;
        const s = glide.step(p, now);
        desktop.moveCursor(s.x, s.y);
      }
      if (!anchor || Math.hypot(p.x - anchor.x, p.y - anchor.y) > 45) {
        if (anchor && Math.hypot(p.x - anchor.x, p.y - anchor.y) > 90) armed = true;
        anchor = { ...p, since: now };
        return;
      }
      if (armed && now - anchor.since >= dwellMs && now - lastClick > 1200) {
        lastClick = now;
        armed = false; // must look elsewhere before the next dwell click
        void desktop.click();
      }
    });
    const unBlink = t.subscribeBlinkGesture((b) => {
      if (b.gesture === "long-blink" && onRef.current && !t.paused) void desktop.click();
    });
    return () => {
      unGaze();
      unBlink();
    };
  }, [desktop, on, dwellMs, t]);

  // Turn off if tracking stops.
  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect -- follow tracking state
    if (t.phase !== "running") setOn(false);
  }, [t.phase]);

  if (!desktop) return null;
  const canStart = t.phase === "running" && !!t.calibration && trusted !== false;

  return (
    <section aria-labelledby="sys" className="rounded-[var(--radius-card)] border border-accent/30 bg-surface p-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h2 id="sys" className="flex items-center gap-2 font-display font-semibold text-fg"><Monitor aria-hidden className="size-5 text-accent" /> System-wide control</h2>
        <Badge tone={on ? "success" : "neutral"}>{on ? "Controlling your computer" : "Off"}</Badge>
      </div>
      <p className="mt-2 text-sm text-muted">Move the real mouse pointer with your eyes and click any app by holding your gaze still, or with a long blink. Emergency stop: <kbd>Alt</kbd>+<kbd>Shift</kbd>+<kbd>S</kbd> works from any app.</p>
      {trusted === false && desktop.platform === "darwin" && (
        <div className="mt-4 flex gap-3 rounded-lg border border-warning/40 bg-warning-soft p-3 text-sm">
          <ShieldAlert aria-hidden className="mt-0.5 size-4 shrink-0 text-warning" />
          <div>
            <p className="text-fg">macOS needs your permission to let Frha AI click in other apps.</p>
            <Button size="sm" variant="secondary" className="mt-2" onClick={async () => setTrusted(await desktop.accessibility(true))}>Open permission prompt</Button>
            <p className="mt-1 text-xs text-muted">System Settings → Privacy &amp; Security → Accessibility → turn on Frha AI, then restart the app.</p>
          </div>
        </div>
      )}
      <div className="mt-4 flex flex-wrap items-center gap-3">
        {on ? (
          <Button variant="danger" onClick={() => setOn(false)}>Stop system-wide control</Button>
        ) : (
          <Button onClick={() => setOn(true)} disabled={!canStart}>Start system-wide control</Button>
        )}
        <Button variant="secondary" onClick={() => void desktop.fullscreen(true)}>Full screen (for calibration)</Button>
      </div>
      {!canStart && !on && <p className="mt-2 text-sm text-muted">{t.phase !== "running" ? "Start the camera first." : !t.calibration ? "Calibrate first, ideally in full screen so the pointer matches the whole screen." : ""}</p>}
      <label className="mt-4 grid max-w-sm gap-1 text-sm">
        <span className="flex justify-between font-medium text-fg">Hold still to click <span className="tabular-nums text-muted">{(dwellMs / 1000).toFixed(1)} s</span></span>
        <input type="range" min={600} max={3000} step={100} value={dwellMs} onChange={(e) => setDwellMs(Number(e.target.value))} className="accent-[var(--accent)]" />
      </label>
    </section>
  );
}
