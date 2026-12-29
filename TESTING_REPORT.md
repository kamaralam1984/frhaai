# Testing report

**Date:** 2026-12-27 · **Machine:** macOS 13.7.8, Intel Core i5-7400, built-in FaceTime HD camera · **Browsers:** Google Chrome 159 (web E2E), Playwright Chromium 161 (extension), Electron 45 (desktop)

Only tests that were actually run are listed. Nothing here was marked passed without running.

## Summary
| Suite | Result |
|---|---|
| Engine unit tests (Vitest) | **69 / 69 passed** |
| Web E2E (Playwright, desktop 1440×900, tablet 820×1180, mobile 390×844) | **274 passed, 3 failed → fixed and re-run: 3 / 3 passed** (277 total passing), 101 skipped by design (single-viewport tests) |
| Extension E2E (built MV3 extension in Chromium, fake camera) | **9 / 9 passed** |
| Desktop E2E (Electron, dry-run cursor) | **7 / 7 passed** |
| TypeScript (web, engines, extension) | no errors |
| ESLint (web) | no errors or warnings |
| Production build (web) | passes, 36 routes |

## What the suites cover
- **Smoke:** every public, app and auth route renders, exactly one `h1`, no console errors, no horizontal overflow on all three viewports; 404 page; sitemap/robots/manifest/OG/icon served; every internal link resolves.
- **Accessibility (axe, WCAG 2.0/2.1/2.2 A+AA):** every route in light mode on all viewports and dark mode on desktop — no serious/critical violations. (axe found real contrast, link and scroll-region issues during development; all fixed.)
- **Navigation & UI:** primary CTA, skip link, mobile menu, active nav state, theme toggle persistence, grouped app sidebar, sign-in form + guest path.
- **Features:** device check, accessibility settings apply/persist/reset, FAQ accordion, dashboard device info, eye keyboard (keys, suggestions, backspace, Hindi, draft persistence), scanning mode (Space selects row then key), communication board (speak, custom tile persistence, emergency → confirm → alarm → cancel), gesture-conflict warnings + reset, typed voice command through the dispatcher, “did you mean” confirmation, guided setup → board, honest dashboard states.
- **Camera (fake camera playing a real face photo):** start → face detected → measured fps → stop releases tracks; tracking continues across app pages and is released when leaving the app; permission denied, no camera and mid-session disconnect messages.
- **Eye/blink:** full calibration + validation flow reports measured error and does not report a still photo as “good”; saving turns on eye control; Esc stops everything; calibration cancellable; blink screen shows live signal and no false actions from open eyes; settings persist.
- **Accounts (throwaway PostgreSQL):** health; anonymous 401/403; sign-up → emailed verification link → sign-in; settings sync up/down; data export (no password data); non-admin blocked from /admin; password reset by email; sign-in rate limiting observed (429); admin: processing mode, provider with encrypted key (never returned in API), audit log, cloud AI blocked by default; account deletion.
- **Extension:** loads; calibration page grants camera and detects a face; calibration saved with measured accuracy; offscreen tracking runs with face detected; pointer appears on a normal site; hidden on a blocklisted sign-in page; stop removes it.
- **Desktop:** window loads app; bridge exposed with no Node APIs; OS screen size; Accessibility permission check without prompting; cursor coordinates validated/clamped; click reaches OS layer (dry-run); system-wide panel only in desktop and disabled until camera + calibration.
- **Unit:** linear solver/ridge regression, One Euro filter, calibration fit/validation/honest poor rating, blink patterns (natural never acts, a minute of natural blinking → 0 actions, long/double/wink/very-long, unreliable frames, cooldown, adaptive baseline), head/face gestures (dead zone, hold, return-to-neutral, disabled gestures, lost/found, relative neutral), hand gestures (stability, low confidence, flicker, swipes, diagonal rejection, cooldown), voice matcher (17 Hindi/English phrases, search slot both orders, confirmation rules, stop always executes, confirmation flow), dispatcher (confidence, cooldown, conflicts and priority, dedupe, dangerous confirmation, rest mode, emergency stop bypass, disabled sources, privacy-safe log).

## Measured on this machine
- Face tracking: ~20 fps, GPU delegate, ~37 ms per frame (fake 640×480 camera, Chrome).
- Extension offscreen tracking: ~11 fps in headless Chromium after moving the loop to a worker timer (was ~2 fps with document timers).

## Not tested (needs people, devices or accounts)
Real users with motor disabilities; live gaze accuracy; live blinks, head gestures and hand gestures with a moving person; microphone voice recognition (Hindi/English accents, noise); Android and iPhone; Safari and Firefox; real SMTP; Docker build and VPS deployment; Chrome Web Store review; desktop cursor control with macOS Accessibility permission granted; screen readers (NVDA/JAWS/VoiceOver) beyond automated axe checks.

## 2026-12-29 — Pointer audit (1.7.0-beta, extension 0.8.0)
- Starting point: the calibration saved in the owner's browser (quick 5-point, 2026-12-27) had measured 381 px average error. Its numbers show the head doing most of the looking (yaw -0.375 to 0.16 rad) while the irises hardly move. `packages/engines/tests/head-turner-sim.ts` imitates that.
- Simulated error: 57 px fresh, 231 px after sitting differently, 56 px after re-centring. **Not measured with real eyes.**
- Passed: 123 unit tests, 16 web tests (`eye`, `audit`), 20 extension camera tests, 45 eye-tool tests (one failed once while a build was running and passed twice alone). The other web tests were not run again.
