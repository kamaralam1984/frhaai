# Changelog

All notable changes. Dates are YYYY-MM-DD.

## [Unreleased]
### Fixed (extension 0.9.2)
- After calibrating, the page went back to "Allow camera / Off / Not detected", as if nothing had happened. It now says that it is finished, how accurate it is and what to improve, with buttons to start or calibrate again.
- A poor calibration no longer replaces a clearly better earlier one with the same camera, unless you choose it.

### Fixed (website, desktop app and extension 0.9.1)
- **Double blinks were often missed** unless the eyes were squeezed shut, because closed eyes also read as looking down. They are now recognised by the quick movement of the lids, also when the eyes close lightly or look at the bottom of the page.
- A blink also counts when the gaze slips off a small button now and then, and the extension says so when a blink was seen but no button was aimed at.

## [1.8.0-beta] — 2026-12-29 — Aim with the eyes, click with two blinks
### Changed (website, desktop app and extension 0.9.0)
- **Nothing is clicked by just looking any more.** Look at something, then close both eyes twice. "Also click by just looking" brings the old way back. Saved settings move over, unless the double blink already had another job.
- **The click lands on what was aimed at before the blink**, even when closing the eyes throws the pointer off.
- **A calmer pointer:** it comes to a standstill while the eyes rest (60% less movement in simulation; a jump across 400 px takes about 0.06 s longer) and no longer hops to a neighbouring button in passing.
- Small links and text boxes also open the big choices and the keyboard when chosen with a blink.

### Added
- **External (USB) cameras in the extension:** choose one on the calibration page, with a live picture. The calibration remembers its camera; if it is unplugged, the extension says so instead of using another one.
- The website reminds you to calibrate again after switching cameras.

### Fixed (extension 0.8.1)
- Chrome showed a red "Errors" button although nothing was wrong: it lists every usage-statistics request that the extension blocks. Those requests are now dropped before they are made.

## [1.7.0-beta] — 2026-12-29 — Pointer where you look
### Fixed (website and extension 0.8.0)
- **Sitting differently** than when calibrating moved the whole pointer. It now lines itself up (look at one dot for 2 seconds) each time control starts, unless the calibration is less than 2 minutes old.
- **Turning the head to the edge of the screen** could count as looking away and freeze the pointer. The limit now follows how far the person turned while calibrating (needs a new calibration).
- Re-centring refuses to work from wandering eyes.
- **Website:** clicks taught the pointer wrong places, because the button was measured after the click. Each click now corrects the pointer a little, as in the extension. The stored eye measurements this needed are deleted at the next save.
- **Website:** the pointer allows for a moved, resized, zoomed or full-screen window (needs a new calibration).

### Changed
- A poor calibration says so, on the result page and in Control Studio, and suggests calibrating again.

## [1.6.0-beta] — 2026-12-29 — Only my face
### Added (website, desktop app and extension 0.7.0)
- **Only my face can control:** chosen when calibrating. Pointer, blinks and head movements ignore everyone else, also when several people are in view. The face code (128 numbers) stays on the device and is never synced.

### Fixed
- The extension no longer lets the vision library send usage statistics to Google (the website already blocked this).

## [1.5.0-beta] — 2026-12-29 — Fixes from real use
### Fixed (website and extension 0.6.0)
- **Scrolling up** did nothing on sites with a header that stays in place (YouTube, Google, this website) or when looking at the very top edge.
- **Pause video when looking away** ignored a turned face, because the head-movement step of the calibration made it look normal. It is now on by default and reacts after about 1.2 s.
- **Extension pointer** was off in full screen, after moving or resizing the window, and on zoomed sites. It now follows the position on the display. Needs a new calibration.

### Changed
- The six check dots now also teach the calibration, after they have measured its accuracy.
- The extension corrects itself a little with every click on a small control.
- The popup says when an old calibration should be redone. "Tabs and window" is now also in the eye tools.

## [1.4.0-beta] — 2026-12-29 — Eye tools for the browser
### Added (website and extension 0.5.0)
- **Eye tools** on the right edge of the screen: click menu, keyboard, text, reading mode, re-centre.
- **Scroll by looking** near the bottom or top of a page.
- **Big choices** when small links sit close together.
- **Click menu:** click, double-click, right-click, open in new tab, drag and drop.
- **Eye keyboard on any website** (English, Hindi, numbers, symbols, word suggestions). Never on password or card fields.
- **Text:** pick a word, sentence or paragraph; copy, read aloud or translate. Translation runs on the device when Chrome supports it; otherwise it asks before opening Google Translate.
- **Reading mode**, **pause video when looking away** (off by default) and a private **attention map** (off by default, stored on the device, deletable).
- **Re-centre in the extension**, from the tools, the popup or a gesture.
- All tools can be mapped to blink and head gestures.

### Changed
- Rich text boxes (chat apps, editors) can be selected with the eyes.
- The extension asks for two more permissions: text-to-speech and writing to the clipboard.

## [1.3.0-beta] — 2026-12-29 — Stronger blink and head control
### Changed
- **Blink:** learns how far each person's eyes close, so weak closures, glasses and narrow or drooping eyes work. Cameras below the face (tablet on the lap) work too.
- **Winks** are recognised when the other eye narrows as well, and ignored while the head is turned.
- **Head:** steadier near the threshold; neutral is taken from a still head, follows slow slumping and adapts after a change of posture. Smiles and open mouth count from the resting face.
- The blink graph shows the closing level that is really used.
- Extension 0.4.0 with the same improvements.

### Added
- **Fit to my movement** on the Head & face page sets the angles to how far someone can comfortably move.

### Fixed
- Long blinks were cancelled by a single bad frame, or because closed eyes also read as looking down.
- One eye opening slightly later than the other could count as a wink.

## [1.2.0-beta] — 2026-12-28 — Stronger eye tracking
### Changed
- **Reaches the whole screen:** calibration uses 13 dots up to 5% from the edges, and the model no longer pulls the pointer towards the centre.
- **Up and down:** new eye signals (iris height against the eye corners, lid opening, look direction) replace reliance on the lids, which move with the eye.
- **Head movement:** a short calibration step (look at one dot while turning the head) teaches the model to ignore head movement.
- **Natural pointer motion:** new smoothing adapts to the noise of the camera and screen area; the pointer speeds up and slows down like a hand. It follows the eyes inside large cards instead of jumping to their centre.
- The face engine no longer drops camera frames that arrive slightly early; the desktop cursor moves at 60 steps per second instead of about 30.
- Accuracy is now measured on 6 held-out dots, two of them near the sides, so scores are not comparable with older ones.
- Extension 0.3.0 with the same improvements.

### Added
- **Re-centre pointer:** a 2-second fix on the Calibrate page after sitting differently.

### Fixed
- Frames during a blink no longer pull the pointer down; the bottom of the screen no longer counts as low confidence.
- The Stop button covered a calibration dot on phones, and the old pointer could click behind the calibration screen.

Calibrations saved earlier still work, but calibrating again is needed for the better accuracy.

## [1.1.0-beta] — 2026-12-28 — Full audit
### Fixed
- **Desktop:** dwell click never fired in system-wide control (the timer restarted on every engine status update). Gaze control now keeps running on every Frha page, clicks once instead of twice, scroll/back/forward gestures act on the app in front, and a full-screen calibration is found again after a restart.
- **Accuracy:** small head movements after calibration no longer throw the pointer across the screen; regularisation is chosen per person; looking down is no longer mistaken for closed eyes; large controls no longer teach the calibration wrong positions.
- **Mobile:** the calibration survives the address bar appearing/disappearing; rotating says that a calibration for that size is needed.
- **Voice:** listening no longer stops silently after long quiet periods; stopping while the offline model loads no longer opens the microphone; typed commands never start the microphone.
- Admin switches for sign-up and settings sync are now enforced. Sign-in only redirects within this site. Rate limits use Cloudflare's client address. AI provider calls time out after 30 s.
- The service worker no longer stores account or admin pages. The sidebar shows whether you are signed in.

### Added
- The screen stays awake while tracking (web, extension, desktop).
- Content-Security-Policy header; vision models are cached by browsers.
- Extension 0.2.0: less work per gaze update, "power" permission, harmless MediaPipe messages no longer appear under Errors.

## [1.0.1-beta] — 2026-12-27 — Responsive polish
### Fixed
- Pages wider than the screen on phones (Blink, Head & face, Hands, Voice, Gesture settings, My AI memory) and on 1024 px tablets (Gesture settings): grid children may now shrink, long commands wrap, dropdowns fit their column.
- Touch screens: every button, link, dropdown and input is at least 44 px (menu buttons, small buttons, theme toggle, logo, text links, dashboard links).
- Logo no longer wraps on 320 px phones; hero labels sit under the photos on phones instead of covering them; photo credits laid out as blocks.
- Eye keyboard uses tighter gaps on narrow phones to keep keys as wide as possible.

### Added
- `tests/responsive.spec.ts`: no page wider than 320/375/1024 px screens (fixed layout viewport, no mobile auto-zoom) and 44 px touch-target check.
- `deploy/deploy.sh` + `frhaai-deploy` skill for commit → push → deploy with identity allow-list, DB backup and build rollback.

## [1.0.0-beta] — 2026-12-27 — Phases 9–13 complete
### Added
- Phase 10: Better Auth accounts (email verification, password reset, sessions, roles, rate limiting), PostgreSQL + Prisma 7 schema and migrations, embedded Postgres for local dev, settings sync with calibration consent, data export and account deletion, role-gated admin panel (overview/health, users, providers & API keys with AES-256-GCM encryption and spending limits, usage, subscriptions, feature flags, audit log), FREE/PAID/AUTO processing modes, optional cloud summary endpoint, health endpoint, Docker + Caddy deployment.
- Phase 12: Electron desktop app with system-wide gaze cursor, dwell/long-blink clicks, global emergency stop, macOS Accessibility permission flow; System-wide control panel in Control Studio (desktop only).
- Phase 11: offscreen ready handshake and worker-driven tracking loop (2 → 11 fps in tests).
- Docs: DEPLOYMENT, API_DOCUMENTATION, DATABASE_SCHEMA, TESTING_REPORT, PRODUCTION_READINESS, OWNER_CHECKLIST; SECURITY and KNOWN_LIMITATIONS updated.

### Changed
- Auth pages now real forms (previously UI only).
- Face engine supports `loop: "timer" | "external"` for hidden documents.
- Desktop uses Electron instead of Tauri (no Rust toolchain available).

## [0.8.0] — 2026-12-27 — Phases 2–8
### Added
- `@frha/engines` package (framework-agnostic): shared engine lifecycle, emitter, rate meter; camera engine; MediaPipe face engine (self-hosted wasm + models); eye-tracking features, ridge-regression calibration with held-out validation, One Euro filter, gaze engine; DOM gaze pointer (magnetic snap, dwell selector); blink detector + engine; face-gesture detector + engine; hand-gesture detector + MediaPipe Gesture Recognizer engine; bilingual voice grammar/matcher, Web Speech and Vosk providers, voice engine with confirmation; fusion action dispatcher.
- Web app: global TrackingProvider (all engines, one dispatcher), gaze cursor with rest corner and eye-rest reminder, Esc/“stop”/button emergency stop, confirmation dialog, SOS alarm screen, paused banner, action toasts.
- Pages: camera test, calibrate, blink test, head & face test, hand test, voice, eye keyboard, communication board, smart browser, gesture settings, guided setup, in-app accessibility settings; live dashboard with activity log.
- On-device learning: keyboard vocabulary, AAC time-of-day suggestions, implicit recalibration.
- Tests: 69 engine unit tests (Vitest); camera/eye/Phase-8 E2E tests with a fake camera playing a real face photo.

### Changed
- Product renamed from KVL Eye AI to **Frha AI**.
- Home page redesigned: image-first, minimal text, animated demo of the five control methods.
- Muted text colour darkened to #5E6A7B and a darker success text token added, to pass WCAG AA (found by axe).
- Scroll-reveal animations moved to a JS-optional system so content is never hidden if scripts fail.
- Dev server runs on port 4317 (tests on 4318) because 3000–3500 are used by other local projects.

## [0.1.0] — 2026-12-27 — Phase 1: Foundation and design system
### Added
- pnpm + Turborepo monorepo; `apps/web` on Next.js 16.5 (App Router, Turbopack), React 19.3, TypeScript 6 (strict), Tailwind CSS 4, `motion`, Radix UI
- Design tokens for light, dark and high-contrast themes; Inter + Geist typography
- UI components: Button (variants, sizes, loading/disabled/focus states), Badge, StatusBadge, Field/Input/Textarea, FAQ accordion, ThemeToggle, layout primitives
- Responsive site header with mobile slide-in menu, footer, skip link
- Landing page: hero, live device check, how it works, five control methods, accessibility benefits, privacy, supported devices, pricing, FAQ, closing CTA
- Pages: features, how-it-works, accessibility (working display settings + statement), pricing, about (with photo credits), contact, privacy, terms
- **Device check (real):** secure context, cameras, microphones, speech recognition, TTS voices incl. Hindi, WebGL2, Workers/OffscreenCanvas, CPU cores, WebGPU; no permissions requested
- **Accessibility settings (real):** text size, high contrast, reduced motion, larger buttons; saved locally, applied before first paint
- App shell (sidebar + mobile drawer), dashboard with honest engine status and real device info, Control Studio (device check + roadmap)
- Auth screens (login, register, forgot, reset) as UI only, with disabled submit and guest path
- SEO: per-page metadata + canonicals, Open Graph image, sitemap.xml, robots.txt, web manifest, SoftwareApplication + FAQPage JSON-LD
- Security headers, 404 and error pages
- Playwright + axe-core test suites (smoke, navigation, features, accessibility, screenshots) on desktop/tablet/mobile viewports
- Docs: README, UI_DESIGN_SYSTEM, SECURITY, PRIVACY_POLICY_NOTES, KNOWN_LIMITATIONS, TESTING_REPORT, CHANGELOG

### Decisions
- Next.js 16 instead of 15; Node 26 LTS; Better Auth (later) instead of the Auth.js v5 beta
- UI components live in `apps/web` for now; moved to `packages/ui` when the extension needs them (Phase 11)
- Hindi UI translation deferred; content is centralised in `src/content` to make it straightforward

## [0.0.0] — 2026-12-27 — Phase 0: Audit and planning
- PROJECT_AUDIT, ARCHITECTURE, DEVELOPMENT_ROADMAP, IMPLEMENTATION_STATUS
