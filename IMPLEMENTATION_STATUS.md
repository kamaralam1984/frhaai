# Frha AI — Implementation Status

**Last updated:** 2026-12-27 (end of Phase 8)

## Phase overview (build order)

| # | Phase | Status |
|---|---|---|
| 0 | Audit and planning | ✅ Done |
| 1 | Foundation, design system, public site | ✅ Done |
| 2 | Camera + face detection | ✅ Done |
| 3 | Eye tracking (calibration, gaze pointer, dwell) | ✅ Done (software). Real-user accuracy study pending |
| 4 | Blink engine | ✅ Done (software). Live false-click test pending on real users |
| 5 | Head & face movement engine | ✅ Done (software) |
| 6 | Hand gesture engine | ✅ Done (software). Live webcam gesture test pending |
| 7 | Voice engine (Hindi + English) | ✅ Done: Web Speech provider + matcher + confirmation. Offline Vosk adapter built; models not installed |
| 8 | Unified interaction, keyboard, AAC, SOS, scanning, settings, setup | ✅ Done |
| 11 | Browser extension | ⏳ Next |
| 13 | AI memory & learning | ⏳ Basic on-device learning shipped (keyboard vocabulary, AAC time-of-day ranking, implicit recalibration); rest pending |
| 9 | Mobile / PWA | ⏳ Pending |
| 10 | Accounts, admin, providers, production | ⏳ Pending |
| 12 | Desktop app (optional) | ⏳ Pending |

## What works today (all in the browser, local, no account)

- **Public site**: image-first animated landing page, features, how-it-works, accessibility, pricing, about, contact, privacy, terms; SEO metadata, sitemap, robots, OG image, JSON-LD.
- **Camera + face**: permission flow, clear errors (denied / no camera / busy / disconnected), camera selection, live landmarks, measured FPS and latency, cleanup on exit.
- **Eye control**: setup check (light, centring, distance), 9- or 5-point calibration, held-out validation with real error in px and % of diagonal, One Euro smoothing, magnetic snap, dwell click, implicit recalibration from confirmed selections, pointer size / dwell / smoothing / snap settings, rest corner, eye-rest reminder.
- **Blink**: natural blinks never act; long blink, double blink, winks, very long closure; adaptive baseline; head-turn/looking-down filtering; cooldown; live signal graph; 60-second false-click test.
- **Head & face**: nod, turn, tilt, mouth open, smile relative to captured neutral pose; dead zone, hold time, return-to-neutral, per-gesture enable; face lost/found.
- **Hands**: MediaPipe Gesture Recognizer (lazy, 12 fps), stable-frame smoothing, swipe from wrist motion, per-gesture enable and mapping.
- **Voice**: Hindi (Devanagari + romanised) and English grammar with fuzzy matching; “did you mean…?” confirmation; “stop/रुको” always executes; cloud vs offline clearly labelled; typed-command fallback.
- **Unified dispatcher**: emergency stop, rest mode, per-source confidence, cooldowns, conflict resolution with priorities, confirmation for dangerous actions, non-sensitive activity log.
- **Eye keyboard**: English, Hindi, numbers, symbols; predictions incl. learned vocabulary; speak, voice typing, copy; scanning mode; draft saved locally.
- **Communication board (AAC)**: 40 bilingual tiles in 6 categories, spoken in Hindi/English/both, custom tiles, “often used now” learned on device, scanning mode, emergency tile.
- **SOS**: confirmation dialog, loud local siren + vibration, full-screen alert, cancel.
- **Settings**: gesture settings with conflict detection and safe-defaults reset; guided setup for self or caregiver; accessibility settings in-app.
- **Dashboard**: real engine states, calibration summary, activity log, device info.

## Testing summary
See `TESTING_REPORT.md`. Engine unit tests: 69 passed. E2E (Playwright, Chrome): see report for the latest full run.

## Known gaps (honest)
- No testing yet with real users with disabilities, on phones, in Safari/Firefox, or with live hand gestures and voice (headless test browsers have no microphone or real hands).
- Caregiver phone alerts, accounts, sync, admin and paid providers are Phase 10.
- Offline speech needs `vosk-browser` and models (see KNOWN_LIMITATIONS.md).
- Hindi UI translation of app chrome is not done; content tiles/keyboard/voice are bilingual.

## Next steps
1. Phase 11: browser extension (WXT, MV3) reusing `@frha/engines`.
2. Phase 13: AI memory page, routines, Teach Mode, optional local LLM (Ollama/WebLLM).
3. Phase 9: PWA (service worker, install, offline AAC), mobile layouts.
4. Phase 10: Better Auth, PostgreSQL/Prisma, admin, provider manager with encrypted keys.
