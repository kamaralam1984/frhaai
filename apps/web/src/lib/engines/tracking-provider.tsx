"use client";

import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState } from "react";
import { CameraEngine, type CameraDevice } from "@frha/engines/camera";
import type { EngineStatus } from "@frha/engines/core";
import { FaceEngine, type FaceFrame } from "@frha/engines/face";
import { EyeTrackingEngine, type CalibrationModel, type GazeFeatures, type GazePoint } from "@frha/engines/eye-tracking";
import { BlinkEngine, defaultBlinkConfig, defaultBlinkMapping, type BlinkAction, type BlinkConfig, type BlinkEmit, type BlinkGesture, type BlinkSignal } from "@frha/engines/blink";
import { useRouter } from "next/navigation";
import { runAction, type AppAction } from "@/lib/engines/action-runner";

export const MEDIAPIPE_WASM_URL = "/mediapipe/wasm";
export const FACE_MODEL_URL = "/models/face_landmarker.task";
const CAMERA_PREF_KEY = "frha-camera-device";
const SETTINGS_KEY = "frha-eye-settings";
const BLINK_KEY = "frha-blink-settings";

export type BlinkMapping = Record<Exclude<BlinkGesture, "natural-blink">, BlinkAction>;
interface BlinkSettings { enabled: boolean; config: BlinkConfig; mapping: BlinkMapping }
const defaultBlinkSettings: BlinkSettings = { enabled: false, config: defaultBlinkConfig, mapping: defaultBlinkMapping };

export type Phase = "idle" | "starting" | "running" | "error";

export interface EyeSettings {
  /** 0 smooth … 1 responsive */
  responsiveness: number;
  dwellMs: number;
  /** Magnetic snap radius in px (0 = off) */
  snapRadius: number;
  cursorSize: number;
}

export const defaultEyeSettings: EyeSettings = { responsiveness: 0.45, dwellMs: 1000, snapRadius: 80, cursorSize: 36 };

function calibrationKey() {
  return `frha-calibration-${window.innerWidth}x${window.innerHeight}`;
}

export function loadCalibration(): CalibrationModel | null {
  try {
    const raw = localStorage.getItem(calibrationKey());
    if (!raw) return null;
    const m = JSON.parse(raw) as CalibrationModel;
    return m.version === 1 ? m : null;
  } catch {
    return null;
  }
}

function saveCalibration(m: CalibrationModel | null) {
  try {
    if (m) localStorage.setItem(calibrationKey(), JSON.stringify(m));
    else localStorage.removeItem(calibrationKey());
  } catch {}
}

interface TrackingCtx {
  phase: Phase;
  error: { code: string; message: string } | null;
  loadingModel: boolean;
  devices: CameraDevice[];
  activeDevice?: string;
  cameraStatus: EngineStatus | null;
  faceStatus: EngineStatus | null;
  eyeStatus: EngineStatus | null;
  facePresent: boolean;
  stream: MediaStream | null;
  start: (deviceId?: string) => Promise<void>;
  stop: () => Promise<void>;
  selectDevice: (id: string) => Promise<void>;
  /** Stop everything immediately (Esc, voice "stop", on-screen button). */
  emergencyStop: () => void;
  subscribeFrame: (fn: (f: FaceFrame) => void) => () => void;
  subscribeFeatures: (fn: (f: GazeFeatures) => void) => () => void;
  subscribeGaze: (fn: (g: GazePoint) => void) => () => void;
  calibration: CalibrationModel | null;
  setCalibration: (m: CalibrationModel | null) => void;
  eyeControl: boolean;
  setEyeControl: (on: boolean) => void;
  settings: EyeSettings;
  updateSettings: (p: Partial<EyeSettings>) => void;
  /** Latest gaze sample for implicit recalibration */
  lastFeatures: React.RefObject<GazeFeatures | null>;
  blink: BlinkSettings;
  blinkStatus: EngineStatus | null;
  updateBlink: (p: Partial<Omit<BlinkSettings, "config" | "mapping">> & { config?: Partial<BlinkConfig>; mapping?: Partial<BlinkMapping> }) => void;
  subscribeBlinkSignal: (fn: (s: BlinkSignal) => void) => () => void;
  subscribeBlinkGesture: (fn: (g: BlinkEmit) => void) => () => void;
  /** Last action performed by any input, for on-screen feedback */
  lastAction: { text: string; at: number } | null;
  perform: (a: AppAction, source: string) => void;
}

const Ctx = createContext<TrackingCtx | null>(null);

export function TrackingProvider({ children }: { children: React.ReactNode }) {
  const videoRef = useRef<HTMLVideoElement>(null);
  const cameraRef = useRef<CameraEngine | null>(null);
  const faceRef = useRef<FaceEngine | null>(null);
  const eyeRef = useRef<EyeTrackingEngine | null>(null);
  const frameSubs = useRef(new Set<(f: FaceFrame) => void>());
  const featureSubs = useRef(new Set<(f: GazeFeatures) => void>());
  const gazeSubs = useRef(new Set<(g: GazePoint) => void>());
  const lastFeatures = useRef<GazeFeatures | null>(null);
  const blinkRef = useRef<BlinkEngine | null>(null);
  const blinkSignalSubs = useRef(new Set<(s: BlinkSignal) => void>());
  const blinkGestureSubs = useRef(new Set<(g: BlinkEmit) => void>());
  const router = useRouter();
  const performRef = useRef<(a: AppAction, source: string) => void>(() => {});

  const [phase, setPhase] = useState<Phase>("idle");
  const [error, setError] = useState<TrackingCtx["error"]>(null);
  const [loadingModel, setLoadingModel] = useState(false);
  const [devices, setDevices] = useState<CameraDevice[]>([]);
  const [activeDevice, setActiveDevice] = useState<string>();
  const [cameraStatus, setCameraStatus] = useState<EngineStatus | null>(null);
  const [faceStatus, setFaceStatus] = useState<EngineStatus | null>(null);
  const [eyeStatus, setEyeStatus] = useState<EngineStatus | null>(null);
  const [facePresent, setFacePresent] = useState(false);
  const [stream, setStream] = useState<MediaStream | null>(null);
  const [calibration, setCalibrationState] = useState<CalibrationModel | null>(null);
  const [eyeControl, setEyeControlState] = useState(false);
  const [settings, setSettings] = useState<EyeSettings>(defaultEyeSettings);
  const [blink, setBlink] = useState<BlinkSettings>(defaultBlinkSettings);
  const [blinkStatus, setBlinkStatus] = useState<EngineStatus | null>(null);
  const [lastAction, setLastAction] = useState<{ text: string; at: number } | null>(null);
  const blinkRefSettings = useRef(blink);
  useEffect(() => {
    blinkRefSettings.current = blink;
  }, [blink]);

  // Restore saved settings + calibration for this screen size.
  useEffect(() => {
    try {
      const s = localStorage.getItem(SETTINGS_KEY);
      // eslint-disable-next-line react-hooks/set-state-in-effect -- hydrate from localStorage once
      if (s) setSettings({ ...defaultEyeSettings, ...(JSON.parse(s) as Partial<EyeSettings>) });
    } catch {}
    try {
      const b = localStorage.getItem(BLINK_KEY);
      if (b) {
        const parsed = JSON.parse(b) as Partial<BlinkSettings>;
        setBlink({ enabled: !!parsed.enabled, config: { ...defaultBlinkConfig, ...parsed.config }, mapping: { ...defaultBlinkMapping, ...parsed.mapping } });
      }
    } catch {}
    setCalibrationState(loadCalibration());
  }, []);

  const stop = useCallback(async () => {
    setEyeControlState(false);
    await blinkRef.current?.stop();
    await eyeRef.current?.stop();
    await faceRef.current?.stop();
    await cameraRef.current?.stop();
    if (videoRef.current) videoRef.current.srcObject = null;
    setStream(null);
    setFacePresent(false);
    setPhase("idle");
  }, []);

  const start = useCallback(async (deviceId?: string) => {
    setError(null);
    setPhase("starting");
    try {
      let camera = cameraRef.current;
      if (!camera) {
        camera = new CameraEngine();
        cameraRef.current = camera;
        camera.onStatus((s) => {
          setCameraStatus(s);
          if (s.state === "error" && s.error) {
            setError({ code: s.error.code, message: s.error.message });
            setPhase("error");
            setStream(null);
            setEyeControlState(false);
            void eyeRef.current?.stop();
            void faceRef.current?.stop();
          }
        });
        camera.onDevices(setDevices);
        let saved: string | undefined;
        try {
          saved = localStorage.getItem(CAMERA_PREF_KEY) ?? undefined;
        } catch {}
        await camera.init({ deviceId: deviceId ?? saved, width: 1280, height: 720, frameRate: 30 });
      } else if (deviceId) {
        camera.updateConfig({ deviceId });
      }
      await camera.start();
      const s = camera.getStream();
      const video = videoRef.current;
      if (!s || !video) throw new Error("Video element not ready");
      video.srcObject = s;
      await video.play().catch(() => {});
      setStream(s);
      setActiveDevice(camera.getActiveDeviceId());
      setCameraStatus(camera.getStatus());

      let face = faceRef.current;
      if (!face) {
        face = new FaceEngine();
        faceRef.current = face;
        face.onStatus((st) => {
          setFaceStatus(st);
          if (st.state === "error" && st.error) setError({ code: st.error.code, message: st.error.message });
        });
        face.onPresence(setFacePresent);
        face.onFrame((f) => frameSubs.current.forEach((fn) => fn(f)));
        setLoadingModel(true);
        try {
          await face.init({ wasmBaseUrl: MEDIAPIPE_WASM_URL, modelUrl: FACE_MODEL_URL, video, maxFps: 30 });
        } finally {
          setLoadingModel(false);
        }
      }
      await face.start();

      let eye = eyeRef.current;
      if (!eye) {
        eye = new EyeTrackingEngine();
        eyeRef.current = eye;
        eye.onStatus(setEyeStatus);
        eye.onFeatures((f) => {
          lastFeatures.current = f;
          featureSubs.current.forEach((fn) => fn(f));
        });
        eye.onGaze((g) => gazeSubs.current.forEach((fn) => fn(g)));
        await eye.init({ face, model: loadCalibration(), responsiveness: settings.responsiveness });
      }
      await eye.start();

      let blinkEngine = blinkRef.current;
      if (!blinkEngine) {
        blinkEngine = new BlinkEngine();
        blinkRef.current = blinkEngine;
        blinkEngine.onStatus(setBlinkStatus);
        blinkEngine.onSignal((sg) => blinkSignalSubs.current.forEach((fn) => fn(sg)));
        blinkEngine.onGesture((g) => blinkGestureSubs.current.forEach((fn) => fn(g)));
        blinkEngine.onEvent((e) => {
          if (!blinkRefSettings.current.enabled) return;
          performRef.current(e.action as AppAction, `Blink (${String(e.metadata?.gesture ?? "")})`);
        });
        await blinkEngine.init({ face, detector: blinkRefSettings.current.config, mapping: blinkRefSettings.current.mapping });
      }
      await blinkEngine.start();
      setPhase("running");
    } catch (err) {
      const e = err as { code?: string; message?: string };
      setError({ code: e.code ?? "Error", message: e.message ?? "Something went wrong while starting the camera." });
      setPhase("error");
      await eyeRef.current?.stop().catch(() => {});
      await faceRef.current?.stop().catch(() => {});
      await cameraRef.current?.stop().catch(() => {});
      setStream(null);
    }
  }, [settings.responsiveness]);

  const selectDevice = useCallback(
    async (id: string) => {
      try {
        localStorage.setItem(CAMERA_PREF_KEY, id);
      } catch {}
      if (phase === "running") {
        await stop();
        await start(id);
      } else {
        cameraRef.current?.updateConfig({ deviceId: id });
        setActiveDevice(id);
      }
    },
    [phase, start, stop],
  );

  const emergencyStop = useCallback(() => {
    void stop();
    setLastAction({ text: "All tracking stopped", at: Date.now() });
  }, [stop]);

  const perform = useCallback(
    (a: AppAction, source: string) => {
      const text = runAction(a, {
        pauseTracking: () => setEyeControlState(false),
        stopAll: () => void stop(),
        navigate: (href) => router.push(href),
      });
      if (text) setLastAction({ text: `${source}: ${text}`, at: Date.now() });
    },
    [router, stop],
  );
  useEffect(() => {
    performRef.current = perform;
  }, [perform]);

  const updateBlink = useCallback<TrackingCtx["updateBlink"]>((p) => {
    setBlink((prev) => {
      const next: BlinkSettings = {
        enabled: p.enabled ?? prev.enabled,
        config: { ...prev.config, ...p.config },
        mapping: { ...prev.mapping, ...p.mapping },
      };
      try {
        localStorage.setItem(BLINK_KEY, JSON.stringify(next));
      } catch {}
      if (p.config) blinkRef.current?.setDetectorConfig(p.config);
      if (p.mapping) blinkRef.current?.setMapping(p.mapping);
      return next;
    });
  }, []);

  const subscribeBlinkSignal = useCallback((fn: (s: BlinkSignal) => void) => {
    blinkSignalSubs.current.add(fn);
    return () => blinkSignalSubs.current.delete(fn) as unknown as void;
  }, []);
  const subscribeBlinkGesture = useCallback((fn: (g: BlinkEmit) => void) => {
    blinkGestureSubs.current.add(fn);
    return () => blinkGestureSubs.current.delete(fn) as unknown as void;
  }, []);

  // Emergency stop: Escape always stops tracking and releases the camera.
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape" && (phase === "running" || phase === "starting")) emergencyStop();
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [phase, emergencyStop]);

  // Pause processing in hidden tabs.
  useEffect(() => {
    const onVis = () => {
      if (document.hidden) {
        faceRef.current?.pause();
      } else {
        faceRef.current?.resume();
      }
    };
    document.addEventListener("visibilitychange", onVis);
    return () => document.removeEventListener("visibilitychange", onVis);
  }, []);

  // Release everything when the app shell unmounts.
  useEffect(() => {
    const video = videoRef.current;
    return () => {
      void blinkRef.current?.dispose();
      blinkRef.current = null;
      void eyeRef.current?.dispose();
      void faceRef.current?.dispose();
      void cameraRef.current?.dispose();
      eyeRef.current = null;
      faceRef.current = null;
      cameraRef.current = null;
      if (video) video.srcObject = null;
    };
  }, []);

  const setCalibration = useCallback((m: CalibrationModel | null) => {
    saveCalibration(m);
    setCalibrationState(m);
    eyeRef.current?.setModel(m);
    if (!m) setEyeControlState(false);
  }, []);

  const setEyeControl = useCallback(
    (on: boolean) => {
      setEyeControlState(on && phase === "running" && !!calibration);
    },
    [phase, calibration],
  );

  const updateSettings = useCallback((p: Partial<EyeSettings>) => {
    setSettings((prev) => {
      const next = { ...prev, ...p };
      try {
        localStorage.setItem(SETTINGS_KEY, JSON.stringify(next));
      } catch {}
      if (p.responsiveness !== undefined) eyeRef.current?.setResponsiveness(p.responsiveness);
      return next;
    });
  }, []);

  const subscribeFrame = useCallback((fn: (f: FaceFrame) => void) => {
    frameSubs.current.add(fn);
    return () => frameSubs.current.delete(fn) as unknown as void;
  }, []);
  const subscribeFeatures = useCallback((fn: (f: GazeFeatures) => void) => {
    featureSubs.current.add(fn);
    return () => featureSubs.current.delete(fn) as unknown as void;
  }, []);
  const subscribeGaze = useCallback((fn: (g: GazePoint) => void) => {
    gazeSubs.current.add(fn);
    return () => gazeSubs.current.delete(fn) as unknown as void;
  }, []);

  const value = useMemo<TrackingCtx>(
    () => ({
      phase,
      error,
      loadingModel,
      devices,
      activeDevice,
      cameraStatus,
      faceStatus,
      eyeStatus,
      facePresent,
      stream,
      start,
      stop,
      selectDevice,
      emergencyStop,
      subscribeFrame,
      subscribeFeatures,
      subscribeGaze,
      calibration,
      setCalibration,
      eyeControl,
      setEyeControl,
      settings,
      updateSettings,
      lastFeatures,
      blink,
      blinkStatus,
      updateBlink,
      subscribeBlinkSignal,
      subscribeBlinkGesture,
      lastAction,
      perform,
    }),
    [phase, error, loadingModel, devices, activeDevice, cameraStatus, faceStatus, eyeStatus, facePresent, stream, start, stop, selectDevice, emergencyStop, subscribeFrame, subscribeFeatures, subscribeGaze, calibration, setCalibration, eyeControl, setEyeControl, settings, updateSettings, blink, blinkStatus, updateBlink, subscribeBlinkSignal, subscribeBlinkGesture, lastAction, perform],
  );

  return (
    <Ctx.Provider value={value}>
      {/* Inference source. Hidden; previews render their own <video> with the same stream. */}
      <video ref={videoRef} playsInline muted aria-hidden className="pointer-events-none fixed left-0 top-0 size-px opacity-0" />
      {children}
    </Ctx.Provider>
  );
}

export function useTracking() {
  const c = useContext(Ctx);
  if (!c) throw new Error("useTracking must be used inside TrackingProvider");
  return c;
}
