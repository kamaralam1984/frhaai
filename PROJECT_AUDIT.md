# Frha AI — Project Audit (Phase 0)

**Date:** 2026-12-27
**Auditor role:** Lead software architect
**Scope:** Existing repository, development machine, toolchain, and fit with the approved blueprint + tech stack.

---

## 1. Repository state

| Item | Finding |
|---|---|
| Framework | **None.** The `Eye Sensor` folder was empty at audit time. |
| Folder structure | None |
| Dependencies | None |
| Current UI | None |
| Existing components | None, so nothing to reuse |
| Authentication | None |
| Database | None |
| API integrations | None |
| Build / runtime issues | N/A (no code) |
| Git | **Not a git repository.** |

**Conclusion:** This is a greenfield project. No working code exists, so nothing can be broken by the initial setup. All features listed in the blueprint are missing.

---

## 2. Development machine

| Item | Finding | Impact |
|---|---|---|
| OS | macOS 13.7.8 (Ventura) | OK for development. Safari on this machine is the macOS-13 build, so it is not representative of the latest Safari. |
| CPU | Intel Core i5-7400 (7th gen, 4 cores, 3.0 GHz) | **Useful as the "ordinary hardware" baseline.** If face + hand tracking run smoothly here, they will run on most laptops. MediaPipe GPU delegate depends on the integrated GPU / WebGL2 support and must be verified in Phase 2. |
| Camera | **FaceTime HD Camera (built-in)** plus **OBS Virtual Camera** | Real webcam available for Phase 2+ testing. The OBS virtual camera lets us test camera selection with multiple devices. It must **never** be used to feed prerecorded video while claiming live-detection tests passed. |
| Disk | 677 GB free | OK |
| Node.js | **v18.20.8** (nvm installed) | ❌ **Blocker.** Node 18 is end-of-life and Next.js 16 requires Node ≥ 20.9. Install a current LTS via nvm before Phase 1. |
| npm | 10.8.2 | OK |
| pnpm | **Not installed** | Needed for the monorepo. Install via Corepack (`corepack enable`) or npm. |
| Docker | Not installed | Not needed until deployment (Phase 10). |
| PostgreSQL | Not installed | **Not needed for Phases 1–8.** Thanks to Guest Mode, core features store data locally (IndexedDB). Needed when accounts/sync are built. Options: Postgres.app, Homebrew, or the VPS. |
| Project path | `/Volumes/Macintosh HD 1/Users/kvl/Eye Sensor` contains **spaces** | ⚠️ Risk. Some tools and shell scripts break on paths with spaces. All scripts must quote paths. If a tool fails, workaround: a symlink without spaces (e.g., `~/kvl-eye-ai`). |

---

## 3. Approved stack vs. current package reality (checked on npm, 2026-12-27)

| Package | Approved stack said | Current latest | Action |
|---|---|---|---|
| next | Next.js 15 | **16.5.3** (needs Node ≥ 20.9) | Use **Next.js 16** (current stable). Same App Router model. |
| react | 19 | 19.3.1 | OK |
| tailwindcss | Tailwind | 4.3.5 | Tailwind v4 (CSS-first config) |
| framer-motion | Framer Motion | Now published as **`motion`** (15.0.3) | Use `motion` package (same library, new name). |
| @mediapipe/tasks-vision | MediaPipe | 1.5.0 | OK |
| prisma | Prisma | 8.0.1 | OK (verify Prisma 8 setup when DB work starts) |
| next-auth (Auth.js) | **Auth.js v5** | latest stable is **4.24.15**; v5 is still **`5.0.0-beta.32`** | ⚠️ **Decision needed.** See §5. |
| zustand | Zustand | 5.1.1 | OK |
| next-intl | next-intl | 4.17.5 | OK |
| wxt | WXT | 0.21.5 | OK (pre-1.0; acceptable for extension tooling) |
| turbo | Turborepo | 2.11.17 | OK |
| vitest / @playwright/test | — | 5.1.2 / 1.66.1 | OK |
| vosk-browser | Vosk offline voice | **0.0.8** | ⚠️ Very low version, appears lightly maintained. Treat offline voice as a **spike** in Phase 7 before committing; whisper.cpp WASM is the backup. |

---

## 4. Technical limitations (honest assessment)

1. **Webcam gaze accuracy:** An ordinary webcam cannot match infrared hardware eye trackers. Expect usable accuracy for large targets (buttons, keyboard keys, AAC tiles) after calibration, not pixel-precise pointing. Magnetic cursor + zoom-to-click are required to make it practical.
2. **MediaPipe gives landmarks, not gaze:** The gaze-to-screen mapping (calibration + regression) is our own code and its quality must be measured on real users.
3. **Head movement and lighting** reduce gaze accuracy; recalibration will be needed.
4. **Web Speech API is not offline:** Chrome/Edge send audio to cloud servers. It is unavailable in Firefox. Hindi quality depends on the browser.
5. **A website cannot control other websites or the OS.** Other websites are handled by the browser extension (Phase 11); the OS needs the desktop app (Phase 12).
6. **iOS Safari:** camera works in the browser, but performance, background behavior and speech recognition are more limited. Accuracy will not match desktop.
7. **Extension camera access:** Manifest V3 offscreen documents cannot show the camera permission prompt themselves. Permission must first be granted from a visible extension page.
8. **CPU budget:** Running face landmarks + hand gestures + speech at the same time on a 7th-gen i5 may need frame-rate splitting (e.g., face 30 fps, hands 10–15 fps) and Web Workers.
9. **MediaPipe inside Web Workers:** supported, but GPU delegate behavior in workers varies by browser. Must be verified in a Phase 2 spike, with main-thread fallback.

---

## 5. Decisions needed from the project owner (before Phase 1)

| # | Decision | Recommendation |
|---|---|---|
| D1 | Node.js version | Install current **Node LTS** via nvm (`nvm install --lts`) and pin it in `.nvmrc`. |
| D2 | Next.js 15 vs 16 | **Next.js 16** (current stable; 15 would start the project on an older version). |
| D3 | Auth library: Auth.js v5 is still beta | Option A: Auth.js v5 beta (approved, widely used despite the beta tag). Option B: **Better Auth** (stable 1.x, built-in email verification, password reset, sessions, roles). Auth is not needed until after the core MVP features, so this can be decided later. |
| D4 | Initialize git | Yes, `git init` at Phase 1 start, with commits per phase. |
| D5 | Local database | Not needed until accounts/sync. Decide then: Postgres.app locally or the VPS. |

---

## 6. Reusable components

None (empty repository). Reuse strategy going forward:
- `packages/engines` is shared by web app, extension and desktop app.
- `packages/ui` is shared by web app and extension popup/options.

## 7. Prioritized implementation plan (summary)

See `DEVELOPMENT_ROADMAP.md` for detail.

1. Phase 1: monorepo + Next.js shell + design system + landing + dashboard layout (auth UI only as screens)
2. Phase 2: camera service + Face Landmarker + camera test screen (plus a Worker/GPU spike)
3. Phase 3: gaze calibration (9-point) + cursor + magnetic snap + dwell
4. Phase 4: blink engine
5. Phase 5: face movement engine
6. Phase 6: hand gesture engine
7. Phase 7: voice engine
8. Phase 8: fusion/dispatcher + Eye Keyboard + AAC board + SOS + scanning + accessibility center
9. Phase 11: browser extension
10. Phase 9: mobile / PWA
11. Phase 10: accounts, admin, providers, production
12. Phase 12 (optional): desktop app
