"use client";

import { useEffect, useRef } from "react";
import { AimMemory, DwellSelector, GlidePointer, SteadyTarget, TargetIndex, activate, findSnapTarget, magnetPoint } from "@frha/engines/actions";
import { GazeTools, type ToolAction } from "@frha/engines/gaze-tools";
import { recenter, shouldCheckCentre, type CalibrationSample } from "@frha/engines/eye-tracking";
import { loadAttention, saveAttention } from "@/lib/engines/attention-store";
import { suggest } from "@/lib/predict";
import { speak } from "@/lib/speech";
import { useTracking } from "@/lib/engines/tracking-provider";
import { isPreciseTarget } from "@/lib/engines/calibration-store";
import { gazeToViewport, viewportToGaze } from "@/lib/engines/gaze-space";

/**
 * Gaze pointer for the whole app shell. Snaps to nearby controls; closing both eyes twice clicks what
 * was aimed at before. With "click by looking" on, a ring fills while you dwell and then clicks.
 */
export function GazeCursor() {
  const t = useTracking();
  const dotRef = useRef<HTMLDivElement>(null);
  const ringRef = useRef<SVGCircleElement>(null);
  const highlighted = useRef<HTMLElement | null>(null);
  const { eyeControl, settings, subscribeGaze, subscribeFeatures, subscribeBlinkGesture, calibration, setCalibration, nudgeCalibration, paused, dispatch, inputs, announce } = t;
  const pausedRef = useRef(paused);
  useEffect(() => {
    pausedRef.current = paused;
  }, [paused]);
  // A ref: refining the calibration must not restart the pointer (that would re-arm the control just clicked).
  const calRef = useRef(calibration);
  useEffect(() => {
    calRef.current = calibration;
  }, [calibration]);
  const cornerRef = useRef<HTMLDivElement>(null);
  const toolSettings = useRef(settings.tools);
  useEffect(() => {
    toolSettings.current = settings.tools;
  }, [settings.tools]);

  const blinkInput = useRef(inputs.blink.enabled);
  useEffect(() => {
    blinkInput.current = inputs.blink.enabled;
  }, [inputs.blink.enabled]);

  // Checked once each time eye control is turned on, not when a setting changes meanwhile.
  const centred = useRef(false);
  useEffect(() => {
    if (!eyeControl) centred.current = false;
  }, [eyeControl]);

  useEffect(() => {
    if (!eyeControl) return;
    const index = new TargetIndex(400);
    const dwell = new DwellSelector({ dwellMs: settings.dwellMs, requireLeave: true, cooldownMs: 600, graceMs: 220 });
    const steady = new SteadyTarget();
    const aim = new AimMemory<HTMLElement>();
    const invalidate = () => index.invalidate();
    window.addEventListener("scroll", invalidate, { passive: true, capture: true });
    window.addEventListener("resize", invalidate);
    const mo = new MutationObserver(invalidate);
    mo.observe(document.body, { childList: true, subtree: true, attributes: true, attributeFilter: ["class", "disabled"] });

    let target = { x: innerWidth / 2, y: innerHeight / 2 };
    let hidden = false;

    const click = (el: HTMLElement, gaze: { x: number; y: number }) => {
      // Before clicking: the click may move the control or open another page.
      const r = el.getBoundingClientRect();
      const model = calRef.current;
      if (model && isPreciseTarget(r)) {
        const was = viewportToGaze(model, gaze);
        const meant = viewportToGaze(model, { x: r.left + r.width / 2, y: r.top + r.height / 2 });
        nudgeCalibration(meant.x - was.x, meant.y - was.y);
      }
      activate(el);
    };
    const recentre = async () => {
      const model = calRef.current;
      if (!model) return "Calibrate first.";
      centred.current = true;
      const middle = viewportToGaze(model, { x: innerWidth / 2, y: innerHeight / 2 });
      const seen: CalibrationSample[] = [];
      const off = subscribeFeatures((features) => seen.push({ target: middle, features }));
      await new Promise((r) => setTimeout(r, 1300));
      off();
      setCalibration(recenter(model, seen));
      return "Pointer re-centred · ठीक हो गया";
    };
    const tools = new GazeTools(
      {
        // Chosen from a list or menu, so where the eyes were says nothing about the element's position.
        select: activate,
        openTab: (url) => {
          const w = window.open(url, "_blank");
          if (w) w.opener = null;
          else announce("The browser blocked the new tab. Allow pop-ups for this site.");
        },
        speak: (text) => void speak(text, "en-IN"),
        recenter: recentre,
        toast: announce,
        suggest: (p) => suggest(p, 4),
        loadAttention,
        saveAttention,
      },
      { zIndex: 89, dwellMs: () => settings.dwellMs, dwellClick: () => settings.dwellClick, snapRadius: () => settings.snapRadius },
    );
    const onTool = (e: Event) => {
      if (pausedRef.current) return;
      e.preventDefault();
      tools.run((e as CustomEvent<ToolAction>).detail);
    };
    const choose = (el: HTMLElement, x: number, y: number) => {
      if (!tools.intercept(el, x, y, performance.now())) click(el, { x, y });
    };
    /** True when there was something to click, or the tools took it. */
    const clickAimed = (began: number) => {
      if (tools.click(began) || tools.reading) return true;
      const at = aim.before(began);
      aim.clear();
      if (!at?.on.isConnected) return false;
      choose(at.on, at.x, at.y);
      return true;
    };
    // With blink gestures on, the dispatcher performs the person's own mapping right after this event.
    let blink: { began: number; at: number } | null = null;
    const offBlink = subscribeBlinkGesture((b) => {
      if (b.gesture === "natural-blink" || pausedRef.current) return;
      const now = performance.now();
      const began = now - (b.t - (b.startedAt ?? b.t));
      if (blinkInput.current) blink = { began, at: now };
      else if (b.gesture === "double-blink") clickAimed(began);
    });
    const onSelect = (e: Event) => {
      if (blink && performance.now() - blink.at < 100) {
        clickAimed(blink.began);
        blink = null;
        e.preventDefault(); // never click whatever the pointer slid to during the blink
      } else if (tools.click() || tools.reading) e.preventDefault();
    };
    // Sitting a little differently than when calibrating shifts the whole pointer, so line it up first.
    if (!centred.current && !pausedRef.current && calRef.current && shouldCheckCentre(calRef.current)) tools.run("recenter");
    window.addEventListener("frha:tool", onTool);
    window.addEventListener("frha:select", onSelect);
    const glide = new GlidePointer({ smoothMs: 140, slack: 12 });
    let raf = 0;
    let lowConfidence = false;
    const C = 2 * Math.PI * 16;

    const setHighlight = (el: HTMLElement | null) => {
      if (highlighted.current === el) return;
      highlighted.current?.removeAttribute("data-gaze-hover");
      el?.setAttribute("data-gaze-hover", "");
      highlighted.current = el;
    };

    // Rest corner: look at the top-left corner for 1.5 s to pause/resume everything.
    const CORNER = 90;
    let cornerSince: number | null = null;
    let cornerLatched = false;
    // Fatigue reminder
    const startedAt = performance.now();
    let lastReminder = startedAt;

    const unsub = subscribeGaze((gaze) => {
      const now = performance.now();
      const g = { ...gaze, ...gazeToViewport(calRef.current, gaze) };
      lowConfidence = g.confidence < 0.35;
      if (inputs.fatigueMinutes > 0 && now - lastReminder > inputs.fatigueMinutes * 60_000) {
        lastReminder = now;
        announce("Time for a short break: look away from the screen for 20 seconds.");
      }
      if (inputs.restCorner && !lowConfidence && g.x < CORNER && g.y < CORNER) {
        cornerSince ??= now;
        const p = Math.min((now - cornerSince) / 1500, 1);
        if (cornerRef.current) cornerRef.current.style.setProperty("--p", String(p));
        if (p >= 1 && !cornerLatched) {
          cornerLatched = true;
          dispatch("eye", pausedRef.current ? "resume-tracking" : "pause-tracking", { metadata: { gesture: "rest-corner" } });
        }
      } else {
        cornerSince = null;
        cornerLatched = false;
        if (cornerRef.current) cornerRef.current.style.setProperty("--p", "0");
      }
      if (pausedRef.current) {
        target = { x: g.x, y: g.y };
        setHighlight(null);
        if (ringRef.current) ringRef.current.style.strokeDashoffset = String(C);
        dwell.reset();
        tools.pause();
        hidden = false;
        return;
      }
      tools.settings = toolSettings.current;
      const used = tools.update(g.x, g.y, lowConfidence, now);
      hidden = !!used?.hidden;
      if (used) {
        target = { x: used.x, y: used.y };
        setHighlight(null);
        dwell.reset();
        if (ringRef.current) ringRef.current.style.strokeDashoffset = String(C * (1 - used.progress));
        return;
      }
      const near = lowConfidence ? null : findSnapTarget(index, g.x, g.y, { radius: settings.snapRadius, current: highlighted.current }, now);
      const el = lowConfidence ? null : steady.update(near?.el ?? null, now);
      target = el && settings.snapRadius > 0 ? magnetPoint(g.x, g.y, el.getBoundingClientRect(), settings.snapRadius) : { x: g.x, y: g.y };
      setHighlight(el);
      if (!lowConfidence) aim.note(el, g.x, g.y, now);
      if (!settings.dwellClick) {
        if (ringRef.current) ringRef.current.style.strokeDashoffset = String(C);
        return;
      }
      const st = dwell.update(el, now);
      if (ringRef.current) ringRef.current.style.strokeDashoffset = String(C * (1 - st.progress));
      if (st.selected) choose(st.selected, g.x, g.y);
    });

    const loop = () => {
      const now = performance.now();
      tools.frame(now);
      const shown = glide.step(target, now);
      if (dotRef.current) {
        dotRef.current.style.transform = `translate3d(${shown.x}px, ${shown.y}px, 0)`;
        dotRef.current.style.visibility = hidden ? "hidden" : "visible";
        dotRef.current.dataset.low = lowConfidence ? "true" : "false";
      }
      raf = requestAnimationFrame(loop);
    };
    raf = requestAnimationFrame(loop);

    return () => {
      unsub();
      offBlink();
      window.removeEventListener("frha:tool", onTool);
      window.removeEventListener("frha:select", onSelect);
      tools.destroy();
      cancelAnimationFrame(raf);
      mo.disconnect();
      window.removeEventListener("scroll", invalidate, { capture: true });
      window.removeEventListener("resize", invalidate);
      setHighlight(null);
    };
  }, [eyeControl, settings.dwellMs, settings.dwellClick, settings.snapRadius, subscribeGaze, subscribeBlinkGesture, subscribeFeatures, setCalibration, nudgeCalibration, inputs.restCorner, inputs.fatigueMinutes, dispatch, announce]);

  if (!eyeControl) return null;
  const s = settings.cursorSize;
  return (
    <>
    {inputs.restCorner && (
      <div
        ref={cornerRef}
        aria-hidden
        data-gaze-ignore
        className="pointer-events-none fixed left-0 top-0 z-[89] size-[90px] rounded-br-[90px] bg-accent/10 [--p:0]"
        style={{ boxShadow: "inset 0 0 0 calc(var(--p) * 6px) var(--accent)" }}
      >
        <span className="absolute left-2 top-2 text-[10px] font-semibold uppercase tracking-wide text-accent">{paused ? "Resume" : "Rest"}</span>
      </div>
    )}
    <div
      ref={dotRef}
      aria-hidden
      data-gaze-ignore
      className={`pointer-events-none fixed left-0 top-0 z-[90] transition-opacity data-[low=true]:opacity-40 ${paused ? "opacity-30 grayscale" : ""}`}
      style={{ width: s, height: s, marginLeft: -s / 2, marginTop: -s / 2 }}
    >
      <svg viewBox="0 0 40 40" className="size-full drop-shadow-[0_1px_3px_rgba(0,0,0,0.35)]">
        <circle cx="20" cy="20" r="16" fill="rgba(23,105,170,0.18)" stroke="white" strokeWidth="2.5" />
        <circle
          ref={ringRef}
          cx="20"
          cy="20"
          r="16"
          fill="none"
          stroke="var(--accent)"
          strokeWidth="4"
          strokeLinecap="round"
          strokeDasharray={2 * Math.PI * 16}
          strokeDashoffset={2 * Math.PI * 16}
          transform="rotate(-90 20 20)"
        />
        <circle cx="20" cy="20" r="3.5" fill="var(--accent)" stroke="white" strokeWidth="1.5" />
      </svg>
    </div>
    </>
  );
}
