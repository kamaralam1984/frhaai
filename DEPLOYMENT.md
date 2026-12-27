# Deployment

## Current live hosting (Mac server + Cloudflare Tunnel)
Live at **https://frhaai.kvlbusinesssolutions.com** since 2026-12-27, hosted on the office Mac like the other KVL projects:

| Piece | Where |
|---|---|
| Release checkout | `~/frhaai-live/release` (git clone of this repo) |
| Secrets | `~/frhaai-live/secrets/web.env` (chmod 600, not in git) |
| PostgreSQL 16 | `127.0.0.1:5452`, data `~/frhaai-live/pgdata` |
| Web (Next.js) | `127.0.0.1:3471` |
| Tunnel | `kvl-frhaai`, config `~/.cloudflared/kvl-frhaai-mac.yml` |
| Services | launchd `com.kvl.frhaai.{postgres,web,tunnel}` (start at login, auto-restart) |
| Logs | `~/frhaai-live/logs/*.log` |

Update the live site:
```bash
cd ~/frhaai-live/release && git pull && pnpm install --frozen-lockfile
cd apps/web && set -a && . ~/frhaai-live/secrets/web.env && set +a
pnpm exec prisma migrate deploy && pnpm build
launchctl kickstart -k gui/$(id -u)/com.kvl.frhaai.web
```
Sign-ups are closed (`DISABLE_SIGNUP=1`) until SMTP is added to `web.env`; Guest Mode works fully.


## Option A — VPS with Docker (recommended)
Requirements: a Linux VPS with Docker + Docker Compose, a domain pointing to the VPS (A/AAAA record), ports 80/443 open.

```bash
git clone <your repo> frha && cd frha
cp deploy/.env.production.example deploy/.env
# edit deploy/.env: DOMAIN, POSTGRES_PASSWORD, BETTER_AUTH_SECRET, SECRETS_KEY, SMTP_URL, EMAIL_FROM, ADMIN_EMAILS
openssl rand -base64 32   # use for BETTER_AUTH_SECRET
openssl rand -base64 32   # use for SECRETS_KEY (back it up!)
docker compose -f deploy/docker-compose.yml --env-file deploy/.env up -d --build
```

- Caddy obtains and renews HTTPS certificates automatically.
- The web container runs `prisma migrate deploy` on start.
- Health: `https://<domain>/api/health` → `{"ok":true,"database":"up","accounts":true}`.
- The first account whose email is in `ADMIN_EMAILS` becomes an admin (after email verification).
- Backups: `docker compose exec db pg_dump -U frha frha > backup.sql` (schedule daily).

## Option B — Node directly
```bash
pnpm install
cd apps/web
export DATABASE_URL=... BETTER_AUTH_SECRET=... BETTER_AUTH_URL=https://<domain> SECRETS_KEY=... SMTP_URL=...
pnpm build && pnpm exec prisma migrate deploy && pnpm exec next start -p 3000
```
Put Caddy or Nginx in front for HTTPS (camera and microphone require HTTPS).

## Without a database (Guest Mode only)
Leave `DATABASE_URL` and `BETTER_AUTH_SECRET` unset. Every core feature works; sign-in pages explain that accounts aren't enabled.

## Browser extension
```bash
cd apps/extension && pnpm zip      # creates .output/frha-ai-extension-<version>-chrome.zip
```
Upload the zip in the Chrome Web Store Developer Dashboard (one-time US$5 registration). Store listing needs: description, screenshots, privacy policy URL (`https://<domain>/privacy`), and a justification for camera use ("processed locally to estimate gaze") and `<all_urls>` ("to show the hands-free pointer on any website").

## Status of this deployment setup
- Docker files were written but **not built on the development machine** (Docker isn't installed there). The same commands (`pnpm build`, `prisma migrate deploy`, `next start`) were tested directly on the dev machine.
- SMTP sending was tested only through the file-log mode; test with your real SMTP provider after deploying.
