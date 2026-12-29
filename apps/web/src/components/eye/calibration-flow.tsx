"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import Link from "next/link";
import { CheckCircle2, CircleAlert, Loader2, X } from "lucide-react";
import {
  evaluate,
  fitCalibration,
  fivePointGrid,
  isOldCalibration,
  recenter,
  thirteenPointGrid,
  validationPoints,
  type CalibrationModel,
  type CalibrationQuality,
  type CalibrationSample,
} from "@frha/engines/eye-tracking";
import { Button } from "@/components/ui/button";
import { CameraErrorNote } from "@/components/camera/camera-error-note";
import { pagePlace, viewportToGaze } from "@/lib/engines/gaze-space";
import { useTracking } from "@/lib/engines/tracking-provider";
import { cn } from "@/lib/utils";

type Step = "intro" | "setup" | "run" | "result" | "failed";
const SETTLE_MS = 650;
const COLLECT_MS = 1100;
/** Wait longer on a dot when blinks or a slow camera left fewer usable frames than this. */
const MIN_FRAMES = 12;
const MAX_COLLECT_MS = 3000;
const HEAD_MS = 6000;
type Stage = "calibrate" | "head" | "validate" | "recenter";
const RESIZED = "The screen size or rotation changed while calibrating. Keep the device still in one position and try again.";

interface SetupState {
  face: boolean;
  centred: boolean;
  distance: "ok" | "near" | "far";
  light: "ok" | "dark" | "bright" | "unknown";
}

function useSetupCheck(active: boolean): SetupState {
  const { stream, subscribeFrame } = useTracking();
  const [s, setS] = useState<SetupState>({ face: false, centred: false, distance: "ok", light: "unknown" });
  const canvas = useRef<HTMLCanvasElement | null>(null);
  const video = useRef<HTMLVideoElement | null>(null);

  useEffect(() => {
    if (!active || !stream) return;
    video.current ??= document.createElement("video");
    const v = video.current;
    v.muted = true;
    v.playsInline = true;
    v.srcObject = stream;
    void v.play().catch(() => {});
    canvas.current ??= document.createElement("canvas");
    const c = canvas.current;
    c.width = 32;
    c.height = 18;
    const ctx = c.getContext("2d", { willReadFrequently: true });
    let face = false, centred = false, distance: SetupState["distance"] = "ok";
    const unsub = subscribeFrame((f) => {
      face = f.faceDetected;
      if (f.faceDetected) {
        const nose = f.landmarks[1]!;
        centred = Math.abs(nose.x - 0.5) < 0.17 && Math.abs(nose.y - 0.5) < 0.2;
        const l = f.landmarks[473]!, r = f.landmarks[468]!;
        const iod = Math.hypot((l.x - r.x) * f.videoWidth, (l.y - r.y) * f.videoHeight) / f.videoWidth;
        distance = iod > 0.2 ? "near" : iod < 0.065 ? "far" : "ok";
      }
    });
    const timer = setInterval(() => {
      let light: SetupState["light"] = "unknown";
      if (ctx && v.readyState >= 2) {
        ctx.drawImage(v, 0, 0, 32, 18);
        const d = ctx.getImageData(0, 0, 32, 18).data;
        let sum = 0;
        for (let i = 0; i < d.length; i += 4) sum += 0.2126 * d[i]! + 0.7152 * d[i + 1]! + 0.0722 * d[i + 2]!;
        const mean = sum / (d.length / 4);
        light = mean < 55 ? "dark" : mean > 215 ? "bright" : "ok";
      }
      setS({ face, centred, distance, light });
    }, 400);
    return () => {
      unsub();
      clearInterval(timer);
    };
  }, [active, stream, subscribeFrame]);

  return s;
}

function Check({ ok, label, hint }: { ok: boolean; label: string; hint?: string }) {
  return (
    <li className="flex items-start gap-3">
      {ok ? <CheckCircle2 aria-hidden className="mt-0.5 size-5 text-success" /> : <CircleAlert aria-hidden className="mt-0.5 size-5 text-warning" />}
      <div>
        <p className="font-medium text-fg">
          {label}
          <span className="sr-only">: {ok ? "OK" : "needs attention"}</span>
        </p>
        {!ok && hint && <p className="text-sm text-muted">{hint}</p>}
      </div>
    </li>
  );
}

export function CalibrationFlow({ onDone }: { onDone?: (m: CalibrationModel) => void }) {
  const t = useTracking();
  const { subscribeFeatures, setEyeControl, setSystemControl, suspendLock, learnFace, learnedFace } = t;
  const [step, setStep] = useState<Step>("intro");
  const [quick, setQuick] = useState(false);
  const [dot, setDot] = useState<{ x: number; y: number; collecting: boolean; index: number; total: number; stage: Stage } | null>(null);
  const [quality, setQuality] = useState<CalibrationQuality | null>(null);
  const [model, setModel] = useState<CalibrationModel | null>(null);
  const [failure, setFailure] = useState<string | null>(null);
  const [recentered, setRecentered] = useState(false);
  const setup = useSetupCheck(step === "setup");
  const collecting = useRef<{ target: { x: number; y: number }; buf: CalibrationSample[]; headMove?: boolean } | null>(null);
  const cancelled = useRef(false);
  const [refix, setRefix] = useState(false);

  // Someone else may want to calibrate, so the lock is off here. Re-centring keeps it: that's for the owner only.
  const open = (step === "setup" || step === "run") && !refix;
  useEffect(() => {
    if (!open) return;
    suspendLock(true);
    return () => suspendLock(false);
  }, [open, suspendLock]);

  useEffect(() => {
    return subscribeFeatures((f) => {
      const c = collecting.current;
      if (c) c.buf.push({ target: c.target, features: f, ...(c.headMove ? { headMove: true } : {}) });
    });
  }, [subscribeFeatures]);

  // Emergency stop or camera loss aborts calibration.
  useEffect(() => {
    if (step === "run" && t.phase !== "running") {
      cancelled.current = true;
      // eslint-disable-next-line react-hooks/set-state-in-effect -- reacting to camera loss
      setStep("intro");
      setDot(null);
    }
  }, [t.phase, step]);

  const wait = (ms: number) => new Promise((r) => setTimeout(r, ms));

  const collectAt = useCallback(async (pts: { x: number; y: number }[], stage: Stage) => {
    const out: CalibrationSample[] = [];
    for (let i = 0; i < pts.length; i++) {
      if (cancelled.current) throw new Error("cancelled");
      const p = pts[i]!;
      setDot({ ...p, collecting: false, index: i, total: pts.length, stage });
      await wait(SETTLE_MS);
      const c = { target: p, buf: [] as CalibrationSample[], headMove: stage === "head" };
      collecting.current = c;
      setDot({ ...p, collecting: true, index: i, total: pts.length, stage });
      const began = performance.now();
      await wait(stage === "head" ? HEAD_MS : COLLECT_MS);
      while (!cancelled.current && c.buf.filter((s) => s.features.blink < 0.5).length < MIN_FRAMES && performance.now() - began < MAX_COLLECT_MS) await wait(100);
      collecting.current = null;
      out.push(...c.buf);
    }
    if (cancelled.current) throw new Error("cancelled");
    return out;
  }, []);

  const run = useCallback(async (onlyMe: boolean) => {
    cancelled.current = false;
    setStep("run");
    setFailure(null);
    // The old pointer would distract, and could click what is behind this screen.
    setEyeControl(false);
    setSystemControl(false);
    const W = window.innerWidth, H = window.innerHeight;
    try {
      if (onlyMe) await learnFace();
      const calib = await collectAt(quick ? fivePointGrid(W, H) : thirteenPointGrid(W, H), "calibrate");
      // Eyes on one dot while the head moves: teaches the model to tell head movement from eye movement.
      if (!quick) calib.push(...(await collectAt([{ x: Math.round(W / 2), y: Math.round(H / 2) }], "head")));
      const screen = { width: W, height: H, dpr: window.devicePixelRatio || 1 };
      const measured = fitCalibration(calib, screen);
      if (window.innerWidth !== W || Math.abs(window.innerHeight - H) > H * 0.02) throw new Error(RESIZED);
      const val = await collectAt(validationPoints(W, H), "validate");
      const q = evaluate(measured, val);
      if (window.innerWidth !== W || Math.abs(window.innerHeight - H) > H * 0.02) throw new Error(RESIZED);
      // Measured on dots it had not seen; now learn from those too, so the pointer knows more places.
      const m = fitCalibration([...calib, ...val], screen);
      m.validation = q;
      m.place = pagePlace() ?? undefined;
      if (onlyMe) {
        const owner = learnedFace();
        if (!owner) throw new Error("Your face couldn't be recognised clearly. Sit alone in front of the camera in good light and try again.");
        m.owner = owner;
      }
      setDot(null);
      setModel(m);
      setQuality(q);
      setStep("result");
    } catch (err) {
      setDot(null);
      if ((err as Error).message === "cancelled") return;
      setFailure((err as Error).message);
      setStep("failed");
    } finally {
      learnedFace(); // forget looks from an unfinished run
    }
  }, [collectAt, quick, setEyeControl, setSystemControl, learnFace, learnedFace]);

  const quickFix = useCallback(async () => {
    const current = t.calibration;
    if (!current) return;
    cancelled.current = false;
    setRecentered(false);
    setFailure(null);
    setRefix(true);
    setStep("run");
    const wasOn = t.eyeControl;
    const systemWasOn = t.systemControl;
    setEyeControl(false);
    setSystemControl(false);
    try {
      const middle = { x: Math.round(window.innerWidth / 2), y: Math.round(window.innerHeight / 2) };
      // The window may have changed since calibrating.
      const target = viewportToGaze(current, middle);
      const seen = (await collectAt([middle], "recenter")).map((s) => ({ ...s, target }));
      t.setCalibration(recenter(current, seen));
      setDot(null);
      setRecentered(true);
      setStep("intro");
      if (systemWasOn) setSystemControl(true);
      else if (wasOn) setEyeControl(true);
    } catch (err) {
      setDot(null);
      if ((err as Error).message === "cancelled") return;
      setFailure((err as Error).message);
      setStep("failed");
    } finally {
      setRefix(false);
    }
  }, [collectAt, t, setEyeControl, setSystemControl]);

  const cancel = () => {
    cancelled.current = true;
    collecting.current = null;
    setDot(null);
    setStep("intro");
  };

  const ready = setup.face && setup.centred && setup.distance === "ok" && setup.light !== "dark";

  if (step === "run") {
    return (
      <div className="fixed inset-0 z-[96] cursor-none bg-bg" role="dialog" aria-modal="true" aria-label="Eye calibration in progress" data-gaze-ignore>
        {/* Kept between the dots: they go right up to the screen edges. */}
        <div className="absolute inset-x-0 top-[59%] flex flex-col items-center gap-2 px-6 text-center">
          <p className={cn("text-sm", dot?.stage === "head" ? "max-w-md text-base font-medium text-fg" : "text-muted")} aria-live="polite">
            {!dot
              ? "Preparing…"
              : dot.stage === "head"
                ? "Keep looking at the dot and slowly turn your head left, right, up and down. If you can't, just keep looking."
                : dot.stage === "recenter"
                  ? "Sit comfortably and look at the dot."
                  : `${dot.stage === "validate" ? "Checking accuracy" : "Calibrating"}: point ${dot.index + 1} of ${dot.total}. Look at the dot.`}
          </p>
          <button type="button" onClick={cancel} className="inline-flex items-center gap-2 rounded-full border border-line bg-surface px-4 py-2 text-sm text-fg">
            <X aria-hidden className="size-4" /> Cancel (Esc)
          </button>
        </div>
        {dot && (
          <div className="absolute" style={{ left: dot.x, top: dot.y }}>
            <span
              className={cn(
                "absolute -left-5 -top-5 size-10 rounded-full border-4 transition-all duration-700",
                dot.stage === "validate" ? "border-success" : "border-accent",
                dot.collecting ? "scale-50 opacity-100" : "scale-100 opacity-80",
              )}
            />
            <span className={cn("absolute -left-1.5 -top-1.5 size-3 rounded-full", dot.stage === "validate" ? "bg-success" : "bg-accent")} />
          </div>
        )}
      </div>
    );
  }

  return (
    <div className="rounded-[var(--radius-card)] border border-line bg-surface p-6 shadow-card sm:p-8">
      {step === "intro" && (
        <>
          <h2 className="text-xl font-semibold text-fg">Calibrate eye control</h2>
          <p className="mt-2 max-w-xl text-muted">
            Dots will appear one by one, right up to the edges of the screen. Look at each dot until it shrinks, the way you normally look at things: turning your head is fine.
            {quick ? " It takes about 20 seconds" : " Once, you'll be asked to move your head while looking at a dot. It takes about 45 seconds"}, including 6 extra dots that measure the accuracy.
          </p>
          {t.calibration && isOldCalibration(t.calibration) && (
            <p className="mt-3 max-w-xl rounded-lg bg-warning-soft p-3 text-sm text-warning-text">Eye tracking has improved since you last calibrated. Calibrate again to get the better accuracy.</p>
          )}
          {recentered && <p role="status" className="mt-3 max-w-xl rounded-lg bg-success-soft p-3 text-sm text-success-text">Pointer re-centred. If it is still off in some places, calibrate again.</p>}
          <label className="mt-5 flex items-center gap-2 text-sm text-fg">
            <input type="checkbox" className="size-4 accent-[var(--accent)]" checked={quick} onChange={(e) => setQuick(e.target.checked)} />
            Quick 5-point calibration (less accurate)
          </label>
          <CameraErrorNote className="mt-4 text-left" />
          <div className="mt-6 flex flex-wrap gap-3">
            {t.phase === "running" ? (
              <Button size="lg" onClick={() => setStep("setup")}>Continue</Button>
            ) : (
              <Button size="lg" onClick={() => void t.start()} loading={t.phase === "starting"}>{t.phase === "error" ? "Try again" : "Start camera"}</Button>
            )}
            {t.calibration && t.phase === "running" && (
              <Button size="lg" variant="secondary" onClick={() => void quickFix()}>Re-centre pointer (2 seconds)</Button>
            )}
            {t.calibration && (
              <Button size="lg" variant="secondary" asChild>
                <Link href="/control-studio">Keep current calibration</Link>
              </Button>
            )}
          </div>
          {t.phase === "error" && <p role="alert" className="mt-4 text-sm text-error-text">{t.error?.message}</p>}
        </>
      )}

      {step === "setup" && (
        <>
          <h2 className="text-xl font-semibold text-fg">Quick setup check</h2>
          <p className="mt-2 text-muted">Live checks from your camera. Fix anything marked in orange.</p>
          <ul className="mt-6 grid gap-4" aria-live="polite">
            <Check ok={setup.face} label="Face visible" hint="Move into the camera's view." />
            <Check ok={setup.centred} label="Face centred" hint="Move so your face is in the middle of the camera image." />
            <Check ok={setup.distance === "ok"} label="Good distance" hint={setup.distance === "near" ? "Move back a little (about an arm's length)." : "Move a little closer to the camera."} />
            <Check ok={setup.light === "ok"} label="Lighting" hint={setup.light === "dark" ? "It's too dark. Turn on a light in front of you." : setup.light === "bright" ? "Very bright. Avoid a window directly behind or in front of you." : "Checking…"} />
          </ul>
          <div className="mt-8 flex flex-wrap gap-3">
            <Button size="lg" onClick={() => void run(true)} disabled={!setup.face}>
              {ready ? "Start calibration" : "Start anyway"}: only my face can control
            </Button>
            <Button size="lg" variant="secondary" onClick={() => void run(false)} disabled={!setup.face}>Anyone can control</Button>
            <Button size="lg" variant="ghost" onClick={() => setStep("intro")}>Back</Button>
          </div>
          <p className="mt-4 max-w-xl text-sm text-muted">
            “Only my face” saves a code of 128 numbers made from your face, in this browser only. No photo is kept. You can switch it off or delete it with the calibration. It keeps other people from moving the pointer; it isn&apos;t a password.
          </p>
          {!setup.face && <p className="mt-3 text-sm text-muted">Calibration needs your face in view.</p>}
        </>
      )}

      {step === "result" && quality && model && (
        <>
          <h2 className="text-xl font-semibold text-fg">Calibration result</h2>
          <div className="mt-5 grid gap-6 lg:grid-cols-[1fr_1.1fr]">
            <div>
              <p className={cn("inline-flex rounded-full px-3 py-1 text-sm font-semibold", quality.rating === "good" ? "bg-success-soft text-success-text" : quality.rating === "fair" ? "bg-warning-soft text-warning-text" : "bg-error-soft text-error-text")}>
                {quality.rating === "good" ? "Good" : quality.rating === "fair" ? "Fair" : "Poor"} accuracy
              </p>
              <dl className="mt-5 grid grid-cols-2 gap-4 text-sm">
                <div><dt className="text-muted">Average error</dt><dd className="text-lg font-semibold tabular-nums text-fg">{quality.meanErrorPx} px</dd></div>
                <div><dt className="text-muted">Of screen diagonal</dt><dd className="text-lg font-semibold tabular-nums text-fg">{quality.errorPctDiag}%</dd></div>
                <div><dt className="text-muted">Points used</dt><dd className="font-semibold tabular-nums text-fg">{model.pointCount}</dd></div>
                <div><dt className="text-muted">Samples kept</dt><dd className="font-semibold tabular-nums text-fg">{model.sampleCount}</dd></div>
              </dl>
              <p className="mt-4 text-sm text-muted">
                Measured on {quality.points.length} test points that weren&apos;t used for learning.{" "}
                {quality.rating === "poor" ? "The pointer would often miss with this. Put a light in front of you, sit the way you will use it, and calibrate again." : "Large buttons and snap-to-button will feel accurate."}
              </p>
            </div>
            <figure aria-label="Validation points: target versus estimate" className="relative aspect-video overflow-hidden rounded-lg border border-line bg-surface-2">
              {quality.points.map((p, i) => {
                const W = model.screen.width, H = model.screen.height;
                return (
                  <svg key={i} className="absolute inset-0 size-full" viewBox={`0 0 ${W} ${H}`} preserveAspectRatio="none" aria-hidden>
                    <line x1={p.target.x} y1={p.target.y} x2={p.estimate.x} y2={p.estimate.y} stroke="var(--muted)" strokeWidth={W / 400} />
                    <circle cx={p.target.x} cy={p.target.y} r={W / 120} fill="var(--success)" />
                    <circle cx={p.estimate.x} cy={p.estimate.y} r={W / 160} fill="var(--accent)" />
                  </svg>
                );
              })}
              <figcaption className="absolute bottom-2 left-3 text-xs text-muted">● target&nbsp;&nbsp;● estimate</figcaption>
            </figure>
          </div>
          <div className="mt-8 flex flex-wrap gap-3">
            {quality.rating === "poor" && <Button size="lg" onClick={() => { setQuick(false); setStep("setup"); }}>Calibrate again</Button>}
            <Button
              size="lg"
              variant={quality.rating === "poor" ? "secondary" : "primary"}
              onClick={() => {
                t.setCalibration(model);
                onDone?.(model);
              }}
            >
              {quality.rating === "poor" ? "Use it anyway" : "Save and use"}
            </Button>
            {quality.rating !== "poor" && <Button size="lg" variant="secondary" onClick={() => setStep("setup")}>Recalibrate</Button>}
          </div>
        </>
      )}

      {step === "failed" && (
        <>
          <h2 className="text-xl font-semibold text-fg">Calibration didn&apos;t finish</h2>
          <p className="mt-2 text-muted">{failure}</p>
          <Button size="lg" className="mt-6" onClick={() => setStep("setup")}>Try again</Button>
        </>
      )}

      {t.phase === "starting" && step === "intro" && (
        <p className="mt-4 flex items-center gap-2 text-sm text-muted"><Loader2 className="size-4 animate-spin" aria-hidden /> Starting camera…</p>
      )}
    </div>
  );
}
