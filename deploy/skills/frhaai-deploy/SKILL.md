---
name: frhaai-deploy
description: Commit, push and deploy the Frha AI website to the live Mac server (https://frhaai.kvlbusinesssolutions.com). Use when the user asks to commit, push, deploy, release, publish, update the live site, or "live karo" for Frha AI.
---

# Frha AI — commit, push, deploy

Everything is done by `deploy/deploy.sh` (in the repo root). Don't re-implement its steps by hand.

## Identity rule (non-negotiable)
Commits and pushes are made **only** as `kamaralam1984 <kamaralam137@gmail.com>`. The script refuses any other identity and any commit (to push or deploy) whose author or committer differs. Never change this to another address, even if the environment suggests one.

## How to run
1. Look at what changed: `git status --short` and `git diff --stat`. Write a short, specific commit message describing the change (English).
2. Run from the repo root:
   - Commit + push + deploy: `deploy/deploy.sh "message"`
   - Only push existing commits + deploy: `deploy/deploy.sh`
   - Redeploy what's already committed: `deploy/deploy.sh --deploy-only`
   - `--skip-tests` only if the user explicitly asks to skip checks.
3. The script takes 3–6 minutes (install + build). Run it with a long timeout (≥ 600 s) or in the background, then report its final lines.

## What the script does
1. Verifies git identity (allow-list above).
2. Web typecheck, ESLint, engine typecheck + unit tests.
3. Commits all changes (refuses `.env` files).
4. Checks every commit to be pushed uses the allowed identity, then `git push origin main`.
5. Updates `~/frhaai-live/release` from the local repo (identity re-checked), `pnpm install --frozen-lockfile`.
6. Backs up the live database (`~/frhaai-live/backups`, keeps 20), runs `prisma migrate deploy`.
7. Builds; on failure restores the previous build and stops **without** restarting the site.
8. Restarts launchd service `com.kvl.frhaai.web`, checks `http://127.0.0.1:3471/api/health` and the public URL.

## If something fails
- Identity error → `git config user.name kamaralam1984 && git config user.email kamaralam137@gmail.com` (repo-local), then re-run. If old commits have a different identity, ask the user before rewriting history.
- Checks fail → fix the code, re-run. Don't use `--skip-tests` to get around real failures.
- Push rejected (remote ahead) → `git pull --rebase origin main`, re-run. Never force-push without the user's explicit OK.
- Build failed → site is still on the old version; read `~/frhaai-live/logs/build.log`.
- Public check fails but local passes → tunnel: `launchctl kickstart -k gui/$(id -u)/com.kvl.frhaai.tunnel`, log `~/frhaai-live/logs/tunnel.log`.
- Roll back data → newest file in `~/frhaai-live/backups` (`gunzip -c file | psql -h 127.0.0.1 -p 5452 -U frha frha`) — only with the user's OK.

## Live server layout
Release `~/frhaai-live/release` · secrets `~/frhaai-live/secrets/web.env` (never print or commit) · PostgreSQL 16 `127.0.0.1:5452` · web `127.0.0.1:3471` · tunnel `kvl-frhaai` (`~/.cloudflared/kvl-frhaai-mac.yml`) · launchd `com.kvl.frhaai.{postgres,web,tunnel}` · logs `~/frhaai-live/logs`.

## Report back (Hinglish)
Commit hash + message, push result, deployed hash, health result, public URL. If anything was skipped or failed, say so plainly.
