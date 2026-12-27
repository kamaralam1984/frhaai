# API

All endpoints are Next.js route handlers under `/api`. JSON in/out. Inputs are validated with Zod. Cookies-based sessions (Better Auth).

| Method & path | Auth | Purpose |
|---|---|---|
| `GET /api/health` | none | `{ ok, database: "up"|"down"|"not-configured", accounts, time }` |
| `GET/POST /api/auth/*` | — | Better Auth: sign-up, sign-in, sign-out, verify-email, request-password-reset, reset-password, session. Rate limited. 503 if accounts aren't configured. |
| `GET /api/sync` | user | Saved settings blob, consent flag, latest calibration (only if consented) |
| `PUT /api/sync` | user | Body `{ settings: object (<64 KB), syncCalibration: boolean, calibration? }`. Unticking consent deletes stored calibration. Rate limited. |
| `GET /api/account/export` | user | Download all stored data as JSON (no secrets, no password hashes) |
| `DELETE /api/account` | user | Permanently delete the account (cascade) |
| `GET /api/admin/providers` | admin | Mode, provider list with masked key preview and month-to-date spend |
| `PUT /api/admin/providers` | admin | `{ mode? : FREE|PAID|AUTO, provider?: {...} }`. Keys are AES-256-GCM encrypted; never returned. |
| `DELETE /api/admin/providers?id=` | admin | Remove a provider |
| `POST /api/admin/providers/:id/test` | admin | Tiny live request to verify the key (costs a few tokens) |
| `GET /api/admin/users?q=` | admin | Up to 100 users |
| `PATCH /api/admin/users` | admin | `{ id, role?, banned?, plan? }`; banning revokes sessions; admins can't demote themselves |
| `GET /api/admin/usage` | admin | 30-day provider usage, failures, user counts |
| `GET /api/admin/logs` | admin | Last 200 audit entries |
| `GET/PUT /api/admin/settings` | admin | Feature flags: registration, sync, cloud-ai |
| `POST /api/ai/summarize` | user | Optional cloud summary `{ text, lang }`. 403 unless the `cloud-ai` flag is on; 503 if mode is FREE, no provider, or limits reached |

Errors: `400` invalid input, `401` not signed in, `403` not allowed, `429` rate limited, `503` dependency unavailable.
