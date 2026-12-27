# Security

## Current (Phase 1)
- No backend, database, accounts or secrets exist yet.
- HTTP headers (next.config.ts): `X-Content-Type-Options: nosniff`, `Referrer-Policy: strict-origin-when-cross-origin`, `X-Frame-Options: DENY`, `Permissions-Policy: camera=(self), microphone=(self), geolocation=(), payment=()`; `X-Powered-By` disabled.
- JSON-LD output escapes `<` to prevent script injection.
- External links use `rel="noopener noreferrer"`.
- The device check reads browser capabilities only; it requests no permissions and sends no data.
- `.env*` files are git-ignored; `.env.example` contains no secrets.

## Planned
- Content-Security-Policy (once MediaPipe WASM/model hosting is final, Phase 2)
- Auth (Better Auth): hashed passwords, email verification, secure cookies, session rotation, rate limiting (Phase 10)
- Zod validation on every server input; role-based admin access; audit log
- Provider API keys encrypted with AES-256-GCM, server-side only; spending limits
- Data export and deletion for accounts
- Dependency audit (`pnpm audit`) in CI

## Reporting
Until a security contact exists, report issues privately to the project owner. Do not open public issues for vulnerabilities.
