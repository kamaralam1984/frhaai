# Changelog

All notable changes. Dates are YYYY-MM-DD.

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
