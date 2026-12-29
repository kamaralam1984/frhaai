# Security

## Implemented
- **Transport:** production behind Caddy with automatic HTTPS and HSTS (`deploy/Caddyfile`). Camera/microphone only work on HTTPS.
- **Headers:** `X-Content-Type-Options: nosniff`, `Referrer-Policy: strict-origin-when-cross-origin`, `X-Frame-Options: DENY`, `Permissions-Policy: camera=(self), microphone=(self), geolocation=(), payment=()`; `X-Powered-By` removed; service worker served `no-store`.
- **Authentication (Better Auth):** hashed passwords, minimum 10 characters, mandatory email verification, password reset by emailed token, HTTP-only session cookies (30-day expiry, daily rotation), built-in rate limiting on auth endpoints (verified by tests: repeated sign-ins return 429).
- **Authorization:** `requireUser` / `requireAdmin` on every protected route; `/admin` layout redirects non-admins; admins can't remove their own admin role; banning revokes sessions.
- **Input validation:** Zod schemas on every write endpoint; settings payload capped at 64 KB.
- **Rate limiting:** per-user+IP token buckets on sync and AI endpoints (in-memory; use Redis for multi-instance).
- **Secrets:** provider API keys encrypted with AES-256-GCM (`SECRETS_KEY`), never returned to the browser (only a masked preview); all secrets server-side env vars; `.env*` git-ignored.
- **Spending safety:** providers with no monthly limit or no price are never called; FREE mode never calls providers; cloud AI also needs an explicit feature flag.
- **Audit log:** admin changes, provider tests, mode changes and account deletions (non-sensitive metadata only).
- **Privacy:** camera/microphone processing on-device; no video/audio/face images stored; the optional face code ("Only my face") stays on the device; calibration synced only with consent; data export and account deletion endpoints.
- **Extension:** minimal permissions (storage, offscreen, tabs, activeTab, host access for the pointer), MV3 CSP with only `wasm-unsafe-eval`, closed shadow root for UI, never interacts with password fields, confirms form submits on pages with password/payment fields, default blocklist for banking/sign-in/checkout pages.
- **Desktop app:** context isolation, sandboxed renderer, no Node APIs in the page, narrow validated IPC (coordinates clamped, NaN rejected), media permission only for the Frha AI origin, external links open in the system browser, global emergency-stop shortcut.

## Not yet done
- Content-Security-Policy header for the web app (needs nonce support for inline scripts; planned).
- Distributed rate limiting (Redis) and WAF in front of the VPS.
- Dependency vulnerability scanning in CI (`pnpm audit`) and automated security tests.
- Independent penetration test and legal review before general release.
- Code signing/notarisation for the desktop app; Chrome Web Store review for the extension.

## Reporting
Report vulnerabilities privately to the project owner. Do not open public issues for security problems.
