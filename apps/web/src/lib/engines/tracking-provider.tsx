"use client";

import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { BlinkEngine, type BlinkEmit, type BlinkSignal } from "@frha/engines/blink";
import { CameraEngine, type CameraDevice } from "@frha/engines/camera";
import { eventId, type EngineStatus, type InteractionEvent, type InteractionSource } from "@frha/engines/core";
import { EyeTrackingEngine, type CalibrationModel, type GazeFeatures, type GazePoint } from "@frha/engines/eye-tracking";
import { FaceEngine, type FaceFrame } from "@frha/engines/face";
import { FaceMovementEngine, type FacePoseReading, type FaceGestureEmit } from "@frha/engines/face-movement";
import { ActionDispatcher, type LogEntry } from "@frha/engines/fusion";
import { HandGestureEngine, type HandFrame, type HandGestureEmit } from "@frha/engines/hand-gesture";
import { VoiceEngine, VoskProvider, WebSpeechProvider, type SpeechProvider, type VoiceCommand, type VoiceTranscript } from "@frha/engines/voice";
import { runAction, type AppAction } from "@/lib/engines/action-runner";
import { isMeetingAction, isSmartAction, runSmartAction, showReactionBurst } from "@frha/engines/actions";
import { ACTION_LABELS, defaultInputSettings, loadInputSettings, saveInputSettings, type InputSettings } from "@/lib/engines/input-settings";
import { startSosAlarm, stopSosAlarm } from "@/lib/engines/sos";
import { speak } from "@/lib/speech";

export const MEDIAPIPE_WASM_URL = "/mediapipe/wasm";
export const FACE_MODEL_URL = "/models/face_landmarker.task";
export const GESTURE_MODEL_URL = "/models/gesture_recognizer.task";
const CAMERA_PREF_KEY = "frha-camera-device";
const SETTINGS_KEY = "frha-eye-settings";

export type Phase = "idle" | "starting" | "running" | "error";
export type VoicePhase = "off" | "starting" | "listening" | "error";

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

/** Tiny pub/sub hub kept in a ref so high-frequency data never re-renders React. */
function useHub<T>() {
  const subs = useRef(new Set<(v: T) => void>());
  const emit = useCallback((v: T) => subs.current.forEach((fn) => fn(v)), []);
  const subscribe = useCallback((fn: (v: T) => void) => {
    subs.current.add(fn);
    return () => {
      subs.current.delete(fn);
    };
  }, []);
  return useMemo(() => ({ emit, subscribe }), [emit, subscribe]);
}

interface TrackingCtx {
  phase: Phase;
  error: { code: string; message: string } | null;
  loadingModel: boolean;
  devices: CameraDevice[];
  activeDevice?: string;
  stream: MediaStream | null;
  facePresent: boolean;
  start: (deviceId?: string) => Promise<void>;
  stop: () => Promise<void>;
  selectDevice: (id: string) => Promise<void>;
  emergencyStop: () => void;
  cameraStatus: EngineStatus | null;
  faceStatus: EngineStatus | null;
  eyeStatus: EngineStatus | null;
  blinkStatus: EngineStatus | null;
  faceMoveStatus: EngineStatus | null;
  handStatus: EngineStatus | null;
  voiceStatus: EngineStatus | null;
  subscribeFrame: (fn: (f: FaceFrame) => void) => () => void;
  subscribeFeatures: (fn: (f: GazeFeatures) => void) => () => void;
  subscribeGaze: (fn: (g: GazePoint) => void) => () => void;
  subscribeBlinkSignal: (fn: (s: BlinkSignal) => void) => () => void;
  subscribeBlinkGesture: (fn: (g: BlinkEmit) => void) => () => void;
  subscribeFacePose: (fn: (p: FacePoseReading) => void) => () => void;
  subscribeFaceGesture: (fn: (g: FaceGestureEmit) => void) => () => void;
  subscribeHandFrame: (fn: (f: HandFrame) => void) => () => void;
  subscribeHandGesture: (fn: (g: HandGestureEmit) => void) => () => void;
  subscribeTranscript: (fn: (t: VoiceTranscript) => void) => () => void;
  subscribeVoiceCommand: (fn: (c: VoiceCommand) => void) => () => void;
  subscribeLog: (fn: (l: LogEntry) => void) => () => void;
  getLog: () => LogEntry[];
  calibration: CalibrationModel | null;
  setCalibration: (m: CalibrationModel | null) => void;
  eyeControl: boolean;
  setEyeControl: (on: boolean) => void;
  settings: EyeSettings;
  updateSettings: (p: Partial<EyeSettings>) => void;
  lastFeatures: React.RefObject<GazeFeatures | null>;
  recenterFace: () => void;
  inputs: InputSettings;
  updateInputs: (fn: (prev: InputSettings) => InputSettings) => void;
  voicePhase: VoicePhase;
  voiceError: string | null;
  voiceProcessing: "cloud" | "offline";
  startVoice: () => Promise<void>;
  stopVoice: () => void;
  typeCommand: (text: string) => void;
  dispatch: (source: InteractionSource, action: string, extra?: Partial<InteractionEvent>) => void;
  paused: boolean;
  setPaused: (p: boolean) => void;
  pendingConfirm: InteractionEvent | null;
  resolveConfirm: (yes: boolean) => void;
  sosActive: boolean;
  cancelSos: () => void;
  lastAction: { text: string; at: number } | null;
  announce: (text: string) => void;
}

const Ctx = createContext<TrackingCtx | null>(null);

export function TrackingProvider({ children }: { children: React.ReactNode }) {
  const router = useRouter();
  const videoRef = useRef<HTMLVideoElement>(null);
  const leaveArmedRef = useRef(0);
  const cameraRef = useRef<CameraEngine | null>(null);
  const faceRef = useRef<FaceEngine | null>(null);
  const eyeRef = useRef<EyeTrackingEngine | null>(null);
  const blinkRef = useRef<BlinkEngine | null>(null);
  const faceMoveRef = useRef<FaceMovementEngine | null>(null);
  const handRef = useRef<HandGestureEngine | null>(null);
  const voiceRef = useRef<VoiceEngine | null>(null);
  const providersRef = useRef<{ web: SpeechProvider; vosk: SpeechProvider } | null>(null);
  const dispatcherRef = useRef<ActionDispatcher | null>(null);
  const lastFeatures = useRef<GazeFeatures | null>(null);
  const inputsRef = useRef<InputSettings>(defaultInputSettings);
  const startRef = useRef<(d?: string) => Promise<void>>(async () => {});
  const executeRef = useRef<(a: string, e: InteractionEvent) => void>(() => {});
  const startVoiceRef = useRef<() => Promise<void>>(async () => {});

  const frameHub = useHub<FaceFrame>();
  const featureHub = useHub<GazeFeatures>();
  const gazeHub = useHub<GazePoint>();
  const blinkSignalHub = useHub<BlinkSignal>();
  const blinkGestureHub = useHub<BlinkEmit>();
  const facePoseHub = useHub<FacePoseReading>();
  const faceGestureHub = useHub<FaceGestureEmit>();
  const handFrameHub = useHub<HandFrame>();
  const handGestureHub = useHub<HandGestureEmit>();
  const transcriptHub = useHub<VoiceTranscript>();
  const voiceCmdHub = useHub<VoiceCommand>();
  const logHub = useHub<LogEntry>();

  const [phase, setPhase] = useState<Phase>("idle");
  const [error, setError] = useState<TrackingCtx["error"]>(null);
  const [loadingModel, setLoadingModel] = useState(false);
  const [devices, setDevices] = useState<CameraDevice[]>([]);
  const [activeDevice, setActiveDevice] = useState<string>();
  const [stream, setStream] = useState<MediaStream | null>(null);
  const [facePresent, setFacePresent] = useState(false);
  const [cameraStatus, setCameraStatus] = useState<EngineStatus | null>(null);
  const [faceStatus, setFaceStatus] = useState<EngineStatus | null>(null);
  const [eyeStatus, setEyeStatus] = useState<EngineStatus | null>(null);
  const [blinkStatus, setBlinkStatus] = useState<EngineStatus | null>(null);
  const [faceMoveStatus, setFaceMoveStatus] = useState<EngineStatus | null>(null);
  const [handStatus, setHandStatus] = useState<EngineStatus | null>(null);
  const [voiceStatus, setVoiceStatus] = useState<EngineStatus | null>(null);
  const [calibration, setCalibrationState] = useState<CalibrationModel | null>(null);
  const [eyeControl, setEyeControlState] = useState(false);
  const [settings, setSettings] = useState<EyeSettings>(defaultEyeSettings);
  const [inputs, setInputs] = useState<InputSettings>(defaultInputSettings);
  const [voicePhase, setVoicePhase] = useState<VoicePhase>("off");
  const [voiceError, setVoiceError] = useState<string | null>(null);
  const [paused, setPausedState] = useState(false);
  const [pendingConfirm, setPendingConfirm] = useState<InteractionEvent | null>(null);
  const [sosActive, setSosActive] = useState(false);
  const [lastAction, setLastAction] = useState<{ text: string; at: number } | null>(null);

  useEffect(() => {
    inputsRef.current = inputs;
  }, [inputs]);

  const announce = useCallback((text: string) => setLastAction({ text, at: Date.now() }), []);

  // ---------- restore saved state ----------
  useEffect(() => {
    try {
      const s = localStorage.getItem(SETTINGS_KEY);
      // eslint-disable-next-line react-hooks/set-state-in-effect -- hydrate from localStorage once
      if (s) setSettings({ ...defaultEyeSettings, ...(JSON.parse(s) as Partial<EyeSettings>) });
    } catch {}
    setInputs(loadInputSettings());
    setCalibrationState(loadCalibration());
  }, []);

  // ---------- dispatcher ----------
  useEffect(() => {
    const d = new ActionDispatcher((a, e) => executeRef.current(a, e));
    const off = d.onLog((l) => logHub.emit(l));
    dispatcherRef.current = d;
    return () => {
      off();
      dispatcherRef.current = null;
    };
  }, [logHub]);

  const routeEvent = useCallback((e: InteractionEvent) => {
    const d = dispatcherRef.current;
    if (!d) return;
    const r = d.dispatch(e);
    if (r.status === "needs-confirmation") setPendingConfirm(e);
  }, []);

  const dispatch = useCallback<TrackingCtx["dispatch"]>(
    (source, action, extra) => routeEvent({ id: eventId(), source, action, confidence: 1, timestamp: performance.now(), ...extra }),
    [routeEvent],
  );

  // ---------- stop / emergency stop ----------
  const stopCamera = useCallback(async () => {
    setEyeControlState(false);
    await handRef.current?.stop();
    await faceMoveRef.current?.stop();
    await blinkRef.current?.stop();
    await eyeRef.current?.stop();
    await faceRef.current?.stop();
    await cameraRef.current?.stop();
    if (videoRef.current) videoRef.current.srcObject = null;
    setStream(null);
    setFacePresent(false);
    setPhase("idle");
  }, []);

  const stopVoice = useCallback(() => {
    void voiceRef.current?.stop();
    setVoicePhase("off");
  }, []);

  const emergencyStop = useCallback(() => {
    void stopCamera();
    stopVoice();
    stopSosAlarm();
    setPendingConfirm(null);
    announce("All tracking stopped");
  }, [stopCamera, stopVoice, announce]);

  // ---------- action execution ----------
  const execute = useCallback(
    (action: string, e: InteractionEvent) => {
      if (action === "stop" || action === "emergency-stop") return emergencyStop();
      if (action === "start-tracking") return void startRef.current();
      if (action === "pause-tracking") {
        setPausedState(true);
        return announce("Paused. Look at the top-left corner again, or say “resume”, to continue.");
      }
      if (action === "resume-tracking") {
        setPausedState(false);
        return announce("Resumed");
      }
      if (action === "sos") {
        setSosActive(true);
        startSosAlarm();
        return announce("Emergency alert started");
      }
      if (action === "help") return announce("Try: scroll down, go back, click, open keyboard, stop. नीचे, वापस, रुको.");
      const label = { voice: "Voice", blink: "Blink", face: "Head", hand: "Hand", eye: "Eyes", keyboard: "Key", touch: "Touch" }[e.source];
      const desk = (window as unknown as { frhaDesktop?: { shortcut?: (n: string) => Promise<boolean> } }).frhaDesktop;
      if (isMeetingAction(action) && desk?.shortcut) {
        // Desktop app: control the Zoom app with its own shortcuts. Leaving still needs two gestures.
        if (action === "leave-call") {
          const now = Date.now();
          if (now - leaveArmedRef.current > 4000) {
            leaveArmedRef.current = now;
            return announce(`${label}: Do it again within 4 seconds to leave the call`);
          }
          leaveArmedRef.current = 0;
        }
        void desk.shortcut(`zoom:${action}`).then((ok) => announce(`${label}: ${ok ? ACTION_LABELS[action] : "Shortcut not available"}`));
        return;
      }
      if (isSmartAction(action)) {
        // Reactions and media act on the page (per site) and show an on-screen effect.
        void runSmartAction(action).then((r) => {
          if (r.emoji) {
            const p = document.querySelector<HTMLElement>("[data-gaze-hover]")?.getBoundingClientRect();
            showReactionBurst(r.emoji, p ? { x: p.left + p.width / 2, y: p.top + p.height / 2 } : {});
          }
          announce(`${label}: ${r.message}`);
        });
        return;
      }
      const text = runAction(action as AppAction, {
        pauseTracking: () => setPausedState(true),
        stopAll: emergencyStop,
        navigate: (href) => router.push(href),
        readPage: () => {
          const main = document.querySelector("main");
          if (main) speak(main.innerText.slice(0, 4000), inputsRef.current.voice.lang);
        },
        search: () => {
          const q = typeof e.metadata?.query === "string" ? e.metadata.query : "";
          router.push(`/smart-browser${q ? `?q=${encodeURIComponent(q)}` : ""}`);
        },
      });
      if (text) announce(`${label}: ${text}`);
    },
    [announce, emergencyStop, router],
  );
  useEffect(() => {
    executeRef.current = execute;
  }, [execute]);

  const resolveConfirm = useCallback((yes: boolean) => {
    setPendingConfirm((p) => {
      if (p) {
        if (yes) dispatcherRef.current?.confirm(p);
        else dispatcherRef.current?.decline(p);
      }
      return null;
    });
  }, []);

  const setPaused = useCallback((p: boolean) => dispatch("keyboard", p ? "pause-tracking" : "resume-tracking"), [dispatch]);
  useEffect(() => {
    if (dispatcherRef.current) dispatcherRef.current.paused = paused;
  }, [paused]);

  const cancelSos = useCallback(() => {
    stopSosAlarm();
    setSosActive(false);
    announce("Emergency alert cancelled");
  }, [announce]);

  // ---------- camera + vision engines ----------
  const start = useCallback(
    async (deviceId?: string) => {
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
              void handRef.current?.stop();
              void faceMoveRef.current?.stop();
              void blinkRef.current?.stop();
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
          face.onFrame(frameHub.emit);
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
            featureHub.emit(f);
          });
          eye.onGaze(gazeHub.emit);
          await eye.init({ face, model: loadCalibration(), responsiveness: settings.responsiveness });
        }
        await eye.start();

        const inp = inputsRef.current;
        let blink = blinkRef.current;
        if (!blink) {
          blink = new BlinkEngine();
          blinkRef.current = blink;
          blink.onStatus(setBlinkStatus);
          blink.onSignal(blinkSignalHub.emit);
          blink.onGesture(blinkGestureHub.emit);
          blink.onEvent((e) => {
            if (inputsRef.current.blink.enabled) routeEvent(e);
          });
          await blink.init({ face, detector: inp.blink.config, mapping: inp.blink.mapping });
        }
        await blink.start();

        let fm = faceMoveRef.current;
        if (!fm) {
          fm = new FaceMovementEngine();
          faceMoveRef.current = fm;
          fm.onStatus(setFaceMoveStatus);
          fm.onPose(facePoseHub.emit);
          fm.onGesture(faceGestureHub.emit);
          fm.onEvent((e) => {
            if (e.action === "face-lost") return announce("Face not visible. Tracking is waiting for you.");
            if (e.action === "face-found") return;
            if (inputsRef.current.face.enabled) routeEvent(e);
          });
          await fm.init({ face, detector: inp.face.config, mapping: inp.face.mapping });
        }
        await fm.start();
        setPhase("running");
      } catch (err) {
        const e = err as { code?: string; message?: string };
        await stopCamera().catch(() => {});
        setError({ code: e.code ?? "Error", message: e.message ?? "Something went wrong while starting the camera." });
        setPhase("error");
      }
    },
    [settings.responsiveness, frameHub.emit, featureHub, gazeHub.emit, blinkSignalHub.emit, blinkGestureHub.emit, facePoseHub.emit, faceGestureHub.emit, routeEvent, announce, stopCamera],
  );
  useEffect(() => {
    startRef.current = start;
  }, [start]);

  // Hand recognition runs only when enabled (it costs extra CPU).
  const handEnabled = inputs.hand.enabled;
  useEffect(() => {
    const video = videoRef.current;
    if (phase !== "running" || !video) return;
    let cancelled = false;
    (async () => {
      if (!handEnabled) {
        await handRef.current?.stop();
        return;
      }
      let hand = handRef.current;
      if (!hand) {
        hand = new HandGestureEngine();
        handRef.current = hand;
        hand.onStatus(setHandStatus);
        hand.onFrame(handFrameHub.emit);
        hand.onGesture(handGestureHub.emit);
        hand.onEvent((e) => {
          if (inputsRef.current.hand.enabled) routeEvent(e);
        });
        try {
          const inp = inputsRef.current;
          await hand.init({ wasmBaseUrl: MEDIAPIPE_WASM_URL, modelUrl: GESTURE_MODEL_URL, video, maxFps: 12, detector: inp.hand.config, mapping: inp.hand.mapping });
        } catch {
          return;
        }
      }
      if (!cancelled) await hand.start().catch(() => {});
    })();
    return () => {
      cancelled = true;
    };
  }, [phase, handEnabled, handFrameHub.emit, handGestureHub.emit, routeEvent]);

  // Push config changes into running engines.
  useEffect(() => {
    blinkRef.current?.setDetectorConfig(inputs.blink.config);
    blinkRef.current?.setMapping(inputs.blink.mapping);
    faceMoveRef.current?.setDetectorConfig(inputs.face.config);
    faceMoveRef.current?.setMapping(inputs.face.mapping);
    handRef.current?.setDetectorConfig(inputs.hand.config);
    handRef.current?.setMapping(inputs.hand.mapping);
  }, [inputs]);

  const selectDevice = useCallback(
    async (id: string) => {
      try {
        localStorage.setItem(CAMERA_PREF_KEY, id);
      } catch {}
      if (phase === "running") {
        await stopCamera();
        await start(id);
      } else {
        cameraRef.current?.updateConfig({ deviceId: id });
        setActiveDevice(id);
      }
    },
    [phase, start, stopCamera],
  );

  // ---------- voice ----------
  const startVoice = useCallback(async (): Promise<void> => {
    setVoiceError(null);
    setVoicePhase("starting");
    providersRef.current ??= { web: new WebSpeechProvider(), vosk: new VoskProvider() };
    const inp = inputsRef.current;
    const provider = inp.voice.engine === "vosk" ? providersRef.current.vosk : providersRef.current.web;
    let v = voiceRef.current;
    if (!v) {
      v = new VoiceEngine();
      voiceRef.current = v;
      v.onStatus((s) => {
        setVoiceStatus(s);
        if (s.state === "error") {
          setVoicePhase("error");
          setVoiceError(s.error?.message ?? "Voice recognition stopped.");
        } else if (s.state === "running") {
          setVoicePhase(s.detail?.listening === "listening" ? "listening" : "starting");
        } else if (s.state === "stopped" || s.state === "idle") {
          setVoicePhase("off");
        }
      });
      v.onTranscript(transcriptHub.emit);
      v.onCommand((c) => {
        voiceCmdHub.emit(c);
        if (c.decision === "confirm") announce(`Did you mean “${c.match.phrase}”? Say yes or no · हाँ या नहीं`);
      });
      v.onEvent((e) => {
        if (inputsRef.current.voice.enabled) routeEvent(e);
      });
      await v.init({ provider, lang: inp.voice.lang, threshold: inp.voice.threshold });
    } else {
      await v.setProvider(provider);
      await v.setLang(inp.voice.lang);
    }
    try {
      if (v.getStatus().state === "error") {
        await v.dispose();
        voiceRef.current = null;
        return startVoiceRef.current();
      }
      await v.start();
    } catch (err) {
      setVoicePhase("error");
      setVoiceError((err as Error).message);
    }
  }, [transcriptHub.emit, voiceCmdHub, routeEvent, announce]);
  useEffect(() => {
    startVoiceRef.current = startVoice;
  }, [startVoice]);

  const typeCommand = useCallback((text: string) => {
    voiceRef.current?.handleText(text);
  }, []);

  // ---------- global keys + lifecycle ----------
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key !== "Escape") return;
      if (sosActive) return cancelSos();
      if (phase === "running" || phase === "starting" || voicePhase !== "off") emergencyStop();
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [phase, voicePhase, sosActive, emergencyStop, cancelSos]);

  useEffect(() => {
    const onVis = () => {
      if (document.hidden) {
        faceRef.current?.pause();
        handRef.current?.pause();
      } else {
        faceRef.current?.resume();
        handRef.current?.resume();
      }
    };
    document.addEventListener("visibilitychange", onVis);
    return () => document.removeEventListener("visibilitychange", onVis);
  }, []);

  useEffect(() => {
    const video = videoRef.current;
    const refs = [voiceRef, handRef, faceMoveRef, blinkRef, eyeRef, faceRef, cameraRef];
    return () => {
      for (const r of refs) {
        void (r.current as { dispose(): Promise<void> } | null)?.dispose();
        (r as { current: unknown }).current = null;
      }
      stopSosAlarm();
      if (video) video.srcObject = null;
    };
  }, []);

  // ---------- settings ----------
  const setCalibration = useCallback((m: CalibrationModel | null) => {
    saveCalibration(m);
    setCalibrationState(m);
    eyeRef.current?.setModel(m);
    if (!m) setEyeControlState(false);
  }, []);

  const setEyeControl = useCallback((on: boolean) => setEyeControlState(on && phase === "running" && !!calibration), [phase, calibration]);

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

  const updateInputs = useCallback((fn: (prev: InputSettings) => InputSettings) => {
    setInputs((prev) => {
      const next = fn(prev);
      saveInputSettings(next);
      return next;
    });
  }, []);

  const recenterFace = useCallback(() => faceMoveRef.current?.recenter(), []);
  const getLog = useCallback(() => dispatcherRef.current?.getLog() ?? [], []);

  const value = useMemo<TrackingCtx>(
    () => ({
      phase, error, loadingModel, devices, activeDevice, stream, facePresent, start, stop: stopCamera, selectDevice, emergencyStop,
      cameraStatus, faceStatus, eyeStatus, blinkStatus, faceMoveStatus, handStatus, voiceStatus,
      subscribeFrame: frameHub.subscribe, subscribeFeatures: featureHub.subscribe, subscribeGaze: gazeHub.subscribe,
      subscribeBlinkSignal: blinkSignalHub.subscribe, subscribeBlinkGesture: blinkGestureHub.subscribe,
      subscribeFacePose: facePoseHub.subscribe, subscribeFaceGesture: faceGestureHub.subscribe,
      subscribeHandFrame: handFrameHub.subscribe, subscribeHandGesture: handGestureHub.subscribe,
      subscribeTranscript: transcriptHub.subscribe, subscribeVoiceCommand: voiceCmdHub.subscribe, subscribeLog: logHub.subscribe, getLog,
      calibration, setCalibration, eyeControl, setEyeControl, settings, updateSettings, lastFeatures, recenterFace,
      inputs, updateInputs,
      voicePhase, voiceError, voiceProcessing: inputs.voice.engine === "vosk" ? "offline" : "cloud", startVoice, stopVoice, typeCommand,
      dispatch, paused, setPaused, pendingConfirm, resolveConfirm, sosActive, cancelSos, lastAction, announce,
    }),
    [phase, error, loadingModel, devices, activeDevice, stream, facePresent, start, stopCamera, selectDevice, emergencyStop, cameraStatus, faceStatus, eyeStatus, blinkStatus, faceMoveStatus, handStatus, voiceStatus, frameHub.subscribe, featureHub.subscribe, gazeHub.subscribe, blinkSignalHub.subscribe, blinkGestureHub.subscribe, facePoseHub.subscribe, faceGestureHub.subscribe, handFrameHub.subscribe, handGestureHub.subscribe, transcriptHub.subscribe, voiceCmdHub.subscribe, logHub.subscribe, getLog, calibration, setCalibration, eyeControl, setEyeControl, settings, updateSettings, recenterFace, inputs, updateInputs, voicePhase, voiceError, startVoice, stopVoice, typeCommand, dispatch, paused, setPaused, pendingConfirm, resolveConfirm, sosActive, cancelSos, lastAction, announce],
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
