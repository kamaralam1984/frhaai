# Frha AI

Free, privacy-first assistive software for using a computer with your **eyes, blinks, face, hand gestures and voice**, using an ordinary webcam. Hindi and English.

> Status: **early access, Phase 1 complete.** See `IMPLEMENTATION_STATUS.md` for exactly what works.

## Requirements
- Node.js 26 LTS (`nvm use`; see `.nvmrc`)
- pnpm 12 (`npm i -g pnpm`)
- Google Chrome (used for end-to-end tests; Playwright's bundled Chromium doesn't support macOS 13)

## Getting started
```bash
pnpm install
cp apps/web/.env.example apps/web/.env.local   # optional
pnpm dev                                        # http://localhost:3000
```

## Scripts
| Command | What it does |
|---|---|
| `pnpm dev` | Run the web app in development |
| `pnpm build` | Production build (all apps) |
| `pnpm lint` | ESLint |
| `pnpm typecheck` | TypeScript checks |
| `cd apps/web && pnpm exec playwright test` | E2E, accessibility (axe) and responsive tests on desktop, tablet and mobile viewports (builds must exist; starts `next start` on port 3100) |

## Structure
```
apps/web            Next.js 16 app (public site, app shell, auth UI)
packages/           shared engines + UI (from Phase 2)
*.md                project documentation
```

## Documentation
`PROJECT_AUDIT.md` · `ARCHITECTURE.md` · `DEVELOPMENT_ROADMAP.md` · `IMPLEMENTATION_STATUS.md` · `UI_DESIGN_SYSTEM.md` · `TESTING_REPORT.md` · `SECURITY.md` · `PRIVACY_POLICY_NOTES.md` · `KNOWN_LIMITATIONS.md` · `CHANGELOG.md`

Frha AI is not a medical device.
