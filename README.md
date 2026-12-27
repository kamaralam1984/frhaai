# Frha AI

Free, privacy-first assistive software for using a computer with your **eyes, blinks, head, hand gestures and voice** — with an ordinary webcam. Hindi and English.

> Early access. See `IMPLEMENTATION_STATUS.md` for exactly what works and `KNOWN_LIMITATIONS.md` for what doesn't yet.

## What's in the repo
```
apps/web          Next.js 16 app: public site, Control Studio, calibration, keyboard, AAC board,
                  settings, AI memory, accounts (Better Auth + PostgreSQL), admin panel, PWA
apps/extension    Chrome/Edge extension (WXT, Manifest V3): gaze control on any website
apps/desktop      Electron app: system-wide cursor control (any application)
packages/engines  Framework-agnostic engines: camera, face, eye tracking + calibration, blink,
                  head/face gestures, hand gestures, voice (Hindi/English), fusion dispatcher
deploy/           Dockerfile, docker-compose (Caddy + Postgres), Caddyfile
```

## Requirements
Node.js 24+ (26 used in development), pnpm 12, Google Chrome for testing.

## Run locally
```bash
pnpm install
cd apps/web
pnpm db:dev            # optional: embedded PostgreSQL for accounts (port 54419), keep running
cp .env.example .env.local   # fill BETTER_AUTH_SECRET etc. only if you want accounts
pnpm dev               # http://127.0.0.1:4317
```
Without a database everything except accounts/sync/admin works (Guest Mode).

## Tests
| What | Command |
|---|---|
| Engine unit tests | `cd packages/engines && pnpm test` |
| Web E2E (desktop/tablet/mobile, axe, camera with fake video, accounts with a throwaway DB) | `cd apps/web && pnpm build && pnpm exec playwright test` |
| Extension E2E | `cd apps/extension && pnpm build && node tests/extension.e2e.mjs http://localhost:4318` (needs a running web server) |
| Desktop E2E | `cd apps/desktop && FRHA_URL=http://localhost:4318/control-studio node tests/desktop.e2e.mjs` |

## Extension & desktop
- Extension: `cd apps/extension && pnpm build`, then load `apps/extension/.output/chrome-mv3` unpacked in `chrome://extensions`.
- Desktop: `cd apps/desktop && FRHA_URL=<site>/control-studio pnpm start`.

## Docs
`ARCHITECTURE.md` · `DEVELOPMENT_ROADMAP.md` · `IMPLEMENTATION_STATUS.md` · `API_DOCUMENTATION.md` · `DATABASE_SCHEMA.md` · `UI_DESIGN_SYSTEM.md` · `TESTING_REPORT.md` · `SECURITY.md` · `PRIVACY_POLICY_NOTES.md` · `KNOWN_LIMITATIONS.md` · `DEPLOYMENT.md` · `OWNER_CHECKLIST.md` · `PRODUCTION_READINESS.md` · `CHANGELOG.md`

Frha AI is not a medical device.
