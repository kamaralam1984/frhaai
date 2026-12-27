# Frha AI — Development Roadmap

**Build order (approved):** 0 → 1 → 2 → 3 → 4 → 5 → 6 → 7 → 8 → **11** → 9 → 10 → 12 (optional)

**MVP / first release:** Eye tracking + Blink + Voice + Eye Keyboard + AAC Communication Board + SOS Alert + Guest Mode + Browser Extension.

Each phase ends with: tests actually run, production build passing, docs updated (IMPLEMENTATION_STATUS, CHANGELOG, KNOWN_LIMITATIONS, TESTING_REPORT), and an 8-point completion report. The next phase starts only after review.

---

## Phase 0 — Audit and planning ✅ (awaiting review)
Deliverables: PROJECT_AUDIT.md, ARCHITECTURE.md, DEVELOPMENT_ROADMAP.md, IMPLEMENTATION_STATUS.md.

## Phase 1 — Foundation and design system
- Node LTS + pnpm + git, monorepo (Turborepo), `apps/web` (Next.js 16, TS strict, Tailwind v4, motion, Radix)
- Design tokens (light + dark), typography (Inter/Geist), components with hover/focus/active/disabled/loading states
- Responsive nav + mobile nav, landing page (10 sections, real licensed photos, honest copy, no medical claims)
- Public pages, dashboard layout (status cards show "not started" until engines exist), auth screens as UI only
- Accessibility baseline: skip link, focus rings, reduced motion, keyboard nav
- Docs: README, UI_DESIGN_SYSTEM, CHANGELOG, KNOWN_LIMITATIONS, TESTING_REPORT, SECURITY, PRIVACY_POLICY_NOTES
- **Exit:** build passes; manual responsive check (desktop/tablet/mobile widths); axe-core shows no critical issues; every link works.

## Phase 2 — Camera and face detection
- `packages/engines/core`, `camera`, `face`; FrameBus; camera selection; permission/denied/missing/disconnect handling
- Face Landmarker (local WASM/model assets), live landmark overlay, real face status + measured FPS
- `/camera-test` screen; Worker + GPU delegate spike (decision recorded)
- **Exit:** all Phase 2 test cases from the blueprint run on the built-in camera, plus multi-device via OBS virtual camera (selection only).

## Phase 3 — Eye tracking
- Feature extraction, 9-point + 5-point calibration UI, ridge regression model, held-out validation error
- One Euro smoothing, virtual cursor, dwell, magnetic snap, zoom-to-click, setup check (lighting/position)
- Implicit recalibration, recalibrate button, calibration quality indicator (real measured values)
- **Exit:** measured validation error recorded in TESTING_REPORT for different lighting, glasses, head movement.

## Phase 4 — Blink engine
- Blendshape + EAR, per-eye state machine, single/double/long/left/right/both, cooldown, false-positive filter
- Blink test screen with live signal graph; action mapping with safe defaults
- **Exit:** false-click count measured during 5 minutes of natural blinking (target: 0 with default settings).

## Phase 5 — Face movement engine
- Head yaw/pitch/roll from transformation matrix, mouth open, smile, presence, face-lost alert
- Neutral-pose calibration, dead zones, thresholds, cooldown, per-gesture enable
- **Exit:** no triggers from normal head motion while reading (measured).

## Phase 6 — Hand gesture engine
- Gesture Recognizer at reduced FPS, smoothing over N frames, swipe from landmark velocity
- Mapping UI, status, start/stop
- **Exit:** gestures tested at 0.5 m / 1 m / 1.5 m and in two lighting conditions; CPU measured with face + hand together.

## Phase 7 — Voice engine
- Provider interface, WebSpeechProvider (labeled cloud), Vosk spike (offline) with whisper.cpp fallback plan
- en + hi command grammar, listening indicator, feedback, confirmation for uncertain/sensitive commands
- **Exit:** commands tested in Chrome + Edge, unsupported-browser message in Firefox/Safari as applicable.

## Phase 8 — Unified interaction + accessibility (MVP core)
- Fusion dispatcher (confidence, mappings, cooldown, conflicts, confirmation, e-stop), event debug panel
- Rest/pause mode, fatigue reminder, scanning mode, low-power mode
- **Eye Keyboard** (en + hi, numbers, symbols, predictions, TTS, voice typing)
- **AAC Communication Board** (`/communicate`), custom tiles, TTS hi/en, offline
- **SOS** (protected trigger, cancel window, local alarm, Web Push to caregiver when configured)
- **Guest Mode** persistence (IndexedDB), caregiver setup flow (`/setup`), Accessibility Center, gesture settings with conflict prevention
- **Exit:** all engines running together; conflict tests; accidental-click tests; memory stable over 30 min.

## Phase 11 — Browser extension (MVP)
- WXT + MV3, offscreen camera/engines, content-script cursor + magnetic targets + DOM executor
- Popup/options, per-site enable, blocklist, e-stop shortcut, dangerous-action confirmation
- Settings import from the web app (account sync comes in Phase 10)
- **Exit:** tested on Google, YouTube, Gmail, Wikipedia, a news site, an SPA; restricted pages show a clear message.

## Phase 9 — Mobile, PWA, responsiveness
- Manifest, service worker, install, touch fallback, responsive keyboard/AAC, device capability detection
- **Exit:** tested on a real Android phone and iPhone (owner devices needed); unsupported features listed.

## Phase 10 — Accounts, admin, providers, production
- Auth (library per decision D3), email verification, reset, sessions, roles; settings sync
- PostgreSQL + Prisma schema, admin panel, provider manager (FREE/PAID/AUTO, encrypted keys, spend limits)
- Security/auth/DB/API reviews, cross-browser tests, Docker + Caddy deploy on VPS, production readiness report

## Phase 12 — Desktop app (optional)
- Tauri shell reusing engines; OS accessibility permissions for system-wide cursor/click.

---

## Key risks

| Risk | Mitigation |
|---|---|
| Webcam gaze too imprecise | Large targets, magnetic snap, zoom-to-click, scanning mode as an alternative |
| CPU load on older laptops | Workers, split FPS, low-power mode, test on the i5-7400 baseline |
| Offline voice library immaturity (vosk-browser 0.0.8) | Spike first; whisper.cpp fallback; clearly label online vs offline |
| Accidental clicks / SOS false alarms | Safe defaults, confirmation, cancel windows, rest mode |
| Real-user validation | NGO / rehab-center pilot before public launch |
| Path with spaces breaks tooling | Quote paths; symlink workaround |
