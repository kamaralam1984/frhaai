"use client";

import { useEffect, useRef, useState } from "react";
import { Monitor, ShieldAlert } from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { AimMemory, GlidePointer } from "@frha/engines/actions";
import type { FrhaDesktop } from "@/lib/engines/desktop-bridge";
import { gazeToScreen } from "@/lib/engines/gaze-space";
import { useTracking } from "@/lib/engines/tracking-provider";

/**
 * Desktop app only. Moves the real OS cursor with gaze and clicks after a steady dwell (or a long
 * blink). Lives in the app layout so control keeps working whichever Frha page is open.
 */
export function SystemControlRunner() {
  const { systemControl, setSystemControl, emergencyStop, subscribeGaze, subscribeBlinkGesture, calibration, paused, inputs, settings } = useTracking();
  const live = useRef({ paused, blinkInput: inputs.blink.enabled, dwellMs: settings.dwellClick ? settings.systemDwellMs : Infinity, screen: calibration?.screen });
  useEffect(() => {
    live.current = { paused, blinkInput: inputs.blink.enabled, dwellMs: settings.dwellClick ? settings.systemDwellMs : Infinity, screen: calibration?.screen };
  }, [paused, inputs.blink.enabled, settings.dwellClick, settings.systemDwellMs, calibration]);

  useEffect(
    () =>
      window.frhaDesktop?.onStop(() => {
        setSystemControl(false);
        emergencyStop();
      }),
    [setSystemControl, emergencyStop],
  );

  // Only stable functions here: anything that changes with engine status would restart the dwell timer.
  useEffect(() => {
    const desktop = window.frhaDesktop;
    if (!desktop || !systemControl) return;
    let anchor: { x: number; y: number; since: number } | null = null;
    let lastClick = 0;
    let armed = true;
    let target: { x: number; y: number } | null = null;
    let sent = { x: -1, y: -1 };
    const glide = new GlidePointer({ smoothMs: 140, slack: 12 });
    const aim = new AimMemory<"screen">();
    const unGaze = subscribeGaze((g) => {
      const { paused: isPaused, dwellMs, screen } = live.current;
      if (isPaused || g.confidence < 0.35) {
        anchor = null; // time spent paused or looking away is not dwelling
        target = null;
        glide.reset();
        return;
      }
      const now = performance.now();
      const p = gazeToScreen(screen, g.x, g.y);
      target = p;
      aim.note("screen", p.x, p.y, now);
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
    // Move between camera frames too, otherwise the cursor advances in ~30 visible steps per second.
    const mover = setInterval(() => {
      if (!target) return;
      const s = glide.step(target, performance.now());
      if (Math.hypot(s.x - sent.x, s.y - sent.y) < 0.5) return; // resting: leave the OS cursor alone
      sent = s;
      desktop.moveCursor(s.x, s.y);
    }, 16);
    const unBlink = subscribeBlinkGesture((b) => {
      if ((b.gesture !== "double-blink" && b.gesture !== "long-blink") || live.current.paused) return;
      // Closing the eyes may have moved the cursor: put it back to where the person was looking.
      const at = aim.before(performance.now() - (b.t - (b.startedAt ?? b.t)));
      if (at) {
        target = sent = { x: at.x, y: at.y };
        glide.reset();
        desktop.moveCursor(at.x, at.y);
      }
      // With blink gestures on, the dispatcher performs the user's own mapping; don't click twice.
      if (at && b.gesture === "double-blink" && !live.current.blinkInput) void desktop.click();
    });
    return () => {
      clearInterval(mover);
      unGaze();
      unBlink();
    };
  }, [systemControl, subscribeGaze, subscribeBlinkGesture]);

  return null;
}

/** The on/off panel. Shown only inside the Frha AI desktop app. */
export function SystemControl() {
  const t = useTracking();
  const on = t.systemControl;
  const dwellMs = t.settings.systemDwellMs;
  const [desktop, setDesktop] = useState<FrhaDesktop | null>(null);
  const [trusted, setTrusted] = useState<boolean | null>(null);

  useEffect(() => {
    if (!window.frhaDesktop) return;
    // eslint-disable-next-line react-hooks/set-state-in-effect -- detect the desktop bridge once
    setDesktop(window.frhaDesktop);
    void window.frhaDesktop.accessibility(false).then(setTrusted);
  }, []);

  // Notice the permission as soon as it is switched on in System Settings.
  useEffect(() => {
    if (!desktop || trusted !== false) return;
    const id = setInterval(() => void desktop.accessibility(false).then(setTrusted), 2000);
    return () => clearInterval(id);
  }, [desktop, trusted]);

  const startSystem = async () => {
    // Other apps must be reachable, so leave full screen first.
    await desktop?.fullscreen(false).catch(() => false);
    t.setSystemControl(true);
  };

  if (!desktop) return null;
  const canStart = t.phase === "running" && !!t.calibration && trusted !== false;

  return (
    <section aria-labelledby="sys" className="rounded-[var(--radius-card)] border border-accent/30 bg-surface p-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h2 id="sys" className="flex items-center gap-2 font-display font-semibold text-fg"><Monitor aria-hidden className="size-5 text-accent" /> System-wide control</h2>
        <Badge tone={on ? "success" : "neutral"}>{on ? "Controlling your computer" : "Off"}</Badge>
      </div>
      <p className="mt-2 text-sm text-muted">Move the real mouse pointer with your eyes and click in any app by closing both eyes twice. Emergency stop: <kbd>Alt</kbd>+<kbd>Shift</kbd>+<kbd>S</kbd> works from any app.</p>
      {trusted === false && desktop.platform === "darwin" && (
        <div className="mt-4 flex gap-3 rounded-lg border border-warning/40 bg-warning-soft p-3 text-sm">
          <ShieldAlert aria-hidden className="mt-0.5 size-4 shrink-0 text-warning" />
          <div>
            <p className="text-fg">macOS needs your permission to let Frha AI click in other apps.</p>
            <Button size="sm" variant="secondary" className="mt-2" onClick={async () => setTrusted(await desktop.accessibility(true))}>Open permission prompt</Button>
            <p className="mt-1 text-xs text-muted">System Settings → Privacy &amp; Security → Accessibility → turn on Frha AI. This message disappears once it is on; if it stays, restart the app.</p>
          </div>
        </div>
      )}
      <div className="mt-4 flex flex-wrap items-center gap-3">
        {on ? (
          <Button variant="danger" onClick={() => t.setSystemControl(false)}>Stop system-wide control</Button>
        ) : (
          <Button onClick={() => void startSystem()} disabled={!canStart}>Start system-wide control</Button>
        )}
        <Button variant="secondary" onClick={() => void desktop.fullscreen(true)}>Full screen (for calibration)</Button>
      </div>
      {!canStart && !on && <p className="mt-2 text-sm text-muted">{t.phase !== "running" ? "Start the camera first." : !t.calibration ? "Calibrate first, ideally in full screen so the pointer matches the whole screen." : ""}</p>}
      {t.settings.dwellClick && <label className="mt-4 grid max-w-sm gap-1 text-sm">
        <span className="flex justify-between font-medium text-fg">Hold still to click <span className="tabular-nums text-muted">{(dwellMs / 1000).toFixed(1)} s</span></span>
        <input type="range" min={600} max={3000} step={100} value={dwellMs} onChange={(e) => t.updateSettings({ systemDwellMs: Number(e.target.value) })} className="accent-[var(--accent)]" />
      </label>}
    </section>
  );
}
