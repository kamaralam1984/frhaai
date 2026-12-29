# Frha AI — Architecture

**Status:** Draft v0.1 (Phase 0). Awaiting project-owner review.
**Principles:** local-first, privacy-first, free core, modular engines shared across web / extension / desktop, nothing simulated.

---

## 1. System overview

```
┌──────────────────────────── User's device (all CV + most voice runs here) ───────────────────────────┐
│                                                                                                       │
│  Camera ──► CameraService ──► FrameBus ──┬──► FaceEngine (Face Landmarker, ~30 fps) ──┬─► GazeEngine │
│  (getUserMedia)     (one shared stream)  │                                             ├─► BlinkEngine│
│                                          │                                             └─► FaceMoveEng│
│                                          └──► HandEngine (Gesture Recognizer, ~10–15 fps)             │
│  Microphone ──► VoiceEngine (Web Speech | Vosk | whisper.cpp adapters)                                │
│                                                                                                       │
│        all engines emit InteractionEvent ─────────►  Fusion / Action Dispatcher  ──► Action Executors │
│                                                     (confidence, prefs, conflicts,   (cursor, click,   │
│                                                      cooldown, confirm, e-stop)       scroll, nav, TTS,│
│                                                                                        AAC, SOS alarm) │
│  Local storage: IndexedDB (settings, calibration, gesture maps, AAC tiles) ← Guest Mode default       │
└───────────────────────────────────────────────┬───────────────────────────────────────────────────────┘
                                                │  only if the user has an account and opts in:
                                                ▼  settings / calibration / mappings sync (no video, no audio)
                              Next.js server (Route Handlers + Server Actions) ── PostgreSQL (Prisma)
                                                │
                                                └── optional providers (paid only if configured + limited)
```

**Never sent to the server by default:** camera frames, landmarks, microphone audio.

---

## 2. Monorepo layout (pnpm + Turborepo)

```
frha-ai/
├─ apps/
│  ├─ web/                 Next.js 16 App Router (public site, studio, keyboard, AAC, settings, admin)
│  ├─ extension/           WXT, Manifest V3 (Phase 11)
│  └─ desktop/             Tauri (Phase 12, optional)
├─ packages/
│  ├─ engines/             framework-agnostic TypeScript (no React, no Next.js, no DOM assumptions beyond Web APIs)
│  │  ├─ core/             Engine base class, event types, status, errors, event emitter
│  │  ├─ camera/
│  │  ├─ face/             Face Landmarker wrapper (shared by gaze, blink, face-move)
│  │  ├─ eye-tracking/     features → calibration model → filter → cursor
│  │  ├─ blink/
│  │  ├─ face-movement/
│  │  ├─ hand-gesture/
│  │  ├─ voice/            provider adapters + command grammar (en, hi)
│  │  ├─ fusion/           dispatcher, conflict resolution, cooldowns, e-stop
│  │  └─ actions/          action registry + executors (DOM executor, extension executor)
│  ├─ ui/                  shared React components + design tokens
│  ├─ storage/             IndexedDB wrapper + sync client
│  └─ config/              shared tsconfig, eslint, tailwind preset
└─ docs (root *.md files)
```

The blueprint's `src/engines/` maps to `packages/engines/` so the extension and desktop app can import the engines.

---

## 3. Engine contract

Every engine implements the same lifecycle (blueprint §22):

```ts
type EngineId = 'camera' | 'face' | 'eye' | 'blink' | 'face-move' | 'hand' | 'voice' | 'fusion';

type EngineState =
  | 'idle' | 'initializing' | 'ready' | 'running' | 'paused' | 'stopped' | 'error';

interface EngineStatus {
  id: EngineId;
  state: EngineState;
  fps?: number;                 // measured, never estimated
  lastResultAt?: number;
  error?: { code: string; message: string; recoverable: boolean };
}

interface Engine<TConfig> {
  readonly id: EngineId;
  init(config: TConfig): Promise<void>;
  start(): Promise<void>;
  pause(): void;
  resume(): void;
  stop(): Promise<void>;
  dispose(): Promise<void>;     // releases models, workers, tracks
  updateConfig(patch: Partial<TConfig>): void;
  getStatus(): EngineStatus;
  onStatus(cb: (s: EngineStatus) => void): () => void;
  onEvent(cb: (e: InteractionEvent) => void): () => void;
}
```

The UI shows **only** values coming from `EngineStatus`. If an engine is not running, the UI says so.

---

## 4. Unified event model (blueprint §23)

```ts
interface InteractionEvent {
  id: string;
  source: 'eye' | 'blink' | 'face' | 'hand' | 'voice' | 'keyboard' | 'touch';
  action: ActionId;             // e.g. 'click', 'scroll-down', 'back', 'pause-all', 'sos'
  confidence: number;           // 0..1, from the engine's real output
  timestamp: number;            // performance.now()
  target?: { x: number; y: number } | { elementId: string };
  metadata?: Record<string, unknown>; // e.g. { gesture: 'Thumb_Up' }, { transcript: 'scroll down', lang: 'hi-IN' }
}
```

### Dispatcher pipeline

```
event → [E-stop gate] → [Rest-mode gate] → [Confidence ≥ threshold?] → [Mapping enabled in prefs?]
      → [Cooldown per action/source] → [Conflict window: one action per ~150 ms; priority rules]
      → [Dangerous? → confirmation step] → execute → log (non-sensitive: source, action, outcome)
```

- **Emergency stop** is always the highest priority. It is reachable by keyboard (Esc / shortcut), voice ("stop" / "ruko"), an on-screen button and a blink/face pattern, and it stops every engine and releases camera + mic.
- **Conflict rules:** opposite actions (scroll-up vs scroll-down) within the window are dropped. Explicit commands (voice/keyboard) win over continuous ones (gaze dwell).
- **Dangerous actions** (form submit, purchase-like buttons, SOS caregiver notification, delete) need confirmation.

---

## 5. Eye-tracking pipeline (Phase 3)

```
Face Landmarker result
  → feature extraction: iris centers relative to eye corners (both eyes), eyelid openness,
    head pose (facial transformation matrix), iris height against the eye corners, eyeLook* blendshapes
  → per-user calibration model: regularized polynomial (ridge) regression, features → screen (x, y)
       · 13 points up to 5% from the edges, 5-point quick mode
       · head-movement step (eyes on one dot, head turning) teaches head compensation; optional for the user
       · regularisation chosen per axis; its pull towards the centre is measured and undone so edges are reachable
       · quick re-centre: one dot, constant offset, after a change of posture
       · implicit recalibration: confirmed selections added as weighted samples
       · calibration quality = measured error on held-out validation points (shown in px / % of screen, real numbers only)
  → BlinkGuard: skip frames while the lids are moving
  → smoothing: GazeStabilizer (rest/jump decided against the currently measured noise, any frame rate)
  → magnet: pulls to small controls gradually; inside large ones the pointer keeps following the eyes
  → GlidePointer: critically damped motion (speeds up, slows down, no overshoot)
  → dwell timer / zoom-to-click → InteractionEvent('click')
```

**Only my face** (`packages/engines/src/face/face-lock.ts`, `face-identifier.ts`, `face-worker.ts`): with an owner code in the calibration, `FaceEngine` compares each face with SFace (ONNX Runtime in a worker) when it appears and every 2 s after, follows it in between, and reports other faces as "no face", which stops pointer, blinks and head gestures together. If the model can't load, nobody gets control.

**Eye tools** (`packages/engines/src/gaze-tools`): the pointer passes every gaze point to `GazeTools.update()` first; a result means a panel, scrolling or a "look at…" step is using it, null means normal snapping. Panels live in a closed shadow root. The web app and the extension supply a host (click, open tab, speak, re-centre, storage).

Calibration profiles are keyed by device + screen size + camera, stored locally.

## 6. Blink pipeline (Phase 4)

- Signals: `eyeBlinkLeft/Right` blendshapes plus Eye Aspect Ratio from landmarks as a cross-check.
- Per-eye state machine with hysteresis (close threshold > open threshold) and minimum durations.
- Natural blinks (short, both eyes) **never** map to click by default. Default intentional triggers are long closure (configurable, ~600 ms+), double blink inside a window, or single-eye wink.
- Face-lost or head turned too far → blink events suppressed.

## 7. Performance strategy

- **One camera stream** shared via FrameBus; engines subscribe at their own rate.
- Face at ~30 fps, hands at ~10–15 fps, and adaptive downgrade on slow devices.
- Inference in **Web Workers** (ImageBitmap transfer). A Phase 2 spike decides GPU vs CPU delegate per browser, with main-thread fallback.
- Low-power mode: lower resolution/FPS, pause unused engines.
- The cursor renders via `requestAnimationFrame` + CSS transform (no layout thrash).

## 8. Voice architecture (Phase 7)

```
VoiceProvider (interface) ── WebSpeechProvider (online, Chrome/Edge)   label: "Cloud (browser)"
                          ├─ VoskProvider (offline, WASM)               label: "Offline"
                          └─ WhisperProvider (offline, optional)        label: "Offline"
transcript → CommandMatcher (en + hi grammar, fuzzy match, confidence) → InteractionEvent
```

The UI always shows whether the active provider is online or offline. Low-confidence or sensitive commands ask for confirmation.

## 9. Storage and data

| Data | Guest Mode | Account (opt-in) |
|---|---|---|
| Preferences, gesture mappings, AAC tiles | IndexedDB | synced to PostgreSQL |
| Calibration profile (numeric model coefficients only) | IndexedDB | synced only with explicit consent |
| Raw video / audio | never stored | never stored |
| Face landmarks / biometric templates | not stored | not stored |
| Event log | in-memory debug panel | non-sensitive audit entries only |

Database models (Phase 10, Prisma): User, UserProfile, Device, CalibrationProfile, GestureProfile, GestureMapping, UserPreference, Session, Subscription, ProviderConfiguration, UsageRecord, AuditLog, plus AacBoard, AacTile, CaregiverLink, SosContact (from PART 4B).

## 10. Provider abstraction (Phase 10)

`Provider` interface with `FREE | PAID | AUTO` modes. Paid providers run server-side only, keys are encrypted with AES-256-GCM, and every call checks the monthly spending limit before running. Eye, blink, face and hand recognition never use providers.

## 11. Browser extension (Phase 11)

```
Extension page (visible, one-time) → grants camera/mic permission
Offscreen document  → CameraService + engines (from packages/engines)
Service worker      → routing, state, shortcuts (e-stop), sync
Content script      → cursor overlay, magnetic targets, DOM action executor, confirmations
Popup / options     → start/stop, toggles, sensitivity, per-site enable, blocklist
```

## 12. Web app routes

Public: `/`, `/features`, `/how-it-works`, `/accessibility`, `/pricing`, `/about`, `/contact`, `/privacy`, `/terms`
App (Guest Mode OK): `/dashboard`, `/control-studio`, `/camera-test`, `/calibrate`, `/eye-keyboard`, `/communicate` (AAC), `/smart-browser` (minimal), `/settings/*`, `/setup` (setup check + caregiver mode)
Account: `/login`, `/register`, `/forgot-password`, `/reset-password`, `/account`
Admin (role-gated): `/admin/*`

## 13. Security summary

HTTPS (Caddy), server-only secrets, Zod validation on every server input, rate limiting on auth + APIs, role-based access for admin, CSP headers, permission errors handled explicitly, data export/deletion for accounts. Details go in `SECURITY.md` (Phase 1+).

## 14. Decisions taken during build

- Next.js 16 (not 15); Node 26 LTS; Tailwind 4; `motion` (renamed Framer Motion).
- Better Auth (stable) instead of the Auth.js v5 beta; Prisma 7 with the pg driver adapter.
- Local development DB: embedded PostgreSQL (no global install); production: PostgreSQL in Docker.
- MediaPipe inference runs on the main thread with requestAnimationFrame in the web app; the extension's offscreen document drives it from a Web Worker timer because hidden documents throttle timers and never fire rAF.
- Desktop app uses **Electron** instead of Tauri because no Rust toolchain was available; cursor control via @nut-tree-fork/nut-js.
- Scroll-reveal animations use a JS-optional inline script so content is never hidden if bundles fail.

## 15. Open decisions (historical)

See PROJECT_AUDIT.md §5 (Node LTS, Next 16, auth library, git, local DB).
