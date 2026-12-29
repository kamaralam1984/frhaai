#!/usr/bin/env bash
# Frha AI — commit, push and deploy to the live Mac server (frhaai.kvlbusinesssolutions.com).
#
# Usage:
#   deploy/deploy.sh "commit message"     # check → commit → push → deploy
#   deploy/deploy.sh                      # no new commit: push existing commits → deploy
#   deploy/deploy.sh --deploy-only        # skip commit/push, redeploy what's committed on main
#   deploy/deploy.sh --skip-tests "msg"   # skip typecheck/lint/unit tests (not recommended)
#
# Safety:
#   - Allow-list identity: every commit made or pushed must be authored AND committed by
#     kamaralam1984 <kamaralam137@gmail.com>. Anything else stops the script.
#   - Refuses to commit .env files.
#   - Backs up the live database before migrations (keeps the last 20).
#   - Keeps the previous build; if the new build fails it is restored and the site keeps running.
#   - Verifies local and public health after restart.
set -euo pipefail

REPO="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)"
LIVE="$HOME/frhaai-live"
RELEASE="$LIVE/release"
ENV_FILE="$LIVE/secrets/web.env"
PUBLIC_URL="https://frhaai.kvlbusinesssolutions.com"
LOCAL_URL="http://127.0.0.1:3471"
NODE_BIN="$HOME/.nvm/versions/node/v26.15.1/bin"
PG_BIN="/opt/local/lib/postgresql16/bin"
ALLOWED_NAME="kamaralam1984"
ALLOWED_EMAIL="kamaralam137@gmail.com"

export PATH="$NODE_BIN:$PATH"
SKIP_TESTS=0
DEPLOY_ONLY=0
MSG=""
for a in "$@"; do
  case "$a" in
    --skip-tests) SKIP_TESTS=1 ;;
    --deploy-only) DEPLOY_ONLY=1 ;;
    -h|--help) sed -n '2,16p' "$0"; exit 0 ;;
    *) MSG="$a" ;;
  esac
done

step() { printf "\n\033[1;34m▶ %s\033[0m\n" "$*"; }
ok() { printf "\033[0;32m✔ %s\033[0m\n" "$*"; }
die() { printf "\033[0;31m✘ %b\033[0m\n" "$*" >&2; exit 1; }

# Every commit in the given range must use the allowed identity (author and committer).
check_range() {
  local bad
  bad="$(git log --format='%an <%ae> | %cn <%ce>' "$1" 2>/dev/null | grep -v "^$ALLOWED_NAME <$ALLOWED_EMAIL> | $ALLOWED_NAME <$ALLOWED_EMAIL>$" || true)"
  [ -z "$bad" ] || die "Commits with a different identity found — not pushing/deploying:\n$bad"
}

# ---------------------------------------------------------------- 1. identity
cd "$REPO"
step "Checking git identity"
name="$(git config user.name || true)"
email="$(git config user.email || true)"
[ "$name" = "$ALLOWED_NAME" ] && [ "$email" = "$ALLOWED_EMAIL" ] || die "Git identity is '$name <$email>'. Run: git config user.name $ALLOWED_NAME && git config user.email $ALLOWED_EMAIL"
ok "Committing as $name <$email>"

if [ "$DEPLOY_ONLY" -eq 0 ]; then
  # -------------------------------------------------------------- 2. checks
  if [ "$SKIP_TESTS" -eq 0 ]; then
    step "Typecheck, lint and unit tests"
    (cd apps/web && pnpm exec tsc --noEmit) || die "Web typecheck failed"
    (cd apps/web && pnpm lint >/dev/null) || die "Lint failed (run: cd apps/web && pnpm lint)"
    (cd packages/engines && pnpm exec tsc --noEmit && pnpm exec vitest run >/dev/null) || die "Engine typecheck/tests failed"
    ok "All checks passed"
  fi

  # -------------------------------------------------------------- 3. commit
  if [ -n "$(git status --porcelain)" ]; then
    [ -n "$MSG" ] || die "There are uncommitted changes. Pass a commit message: deploy/deploy.sh \"what changed\""
    step "Committing"
    git add -A
    if git diff --cached --name-only | grep -E '(^|/)\.env($|\.)' | grep -v '\.env\.example$' | grep -q .; then git reset -q; die "An .env file is staged. Nothing committed."; fi
    git commit -q -m "$MSG" -m "Co-Authored-By: Claude Opus 5.6 <noreply@anthropic.com>"
    ok "Committed $(git log --format='%h %s' -1)"
  else
    ok "No changes to commit"
  fi

  # -------------------------------------------------------------- 4. push
  step "Pushing to GitHub"
  git fetch -q origin main || true
  check_range "origin/main..HEAD"
  GIT_TERMINAL_PROMPT=0 git push origin main
  ok "GitHub is at $(git rev-parse --short HEAD)"
fi

# ---------------------------------------------------------------- 5. deploy
step "Updating live release"
[ -d "$RELEASE/.git" ] || die "Live release not found at $RELEASE (see DEPLOYMENT.md)"
[ -f "$ENV_FILE" ] || die "Secrets file missing: $ENV_FILE"
cd "$RELEASE"
git fetch -q "$REPO" main
check_range "HEAD..FETCH_HEAD"
git reset -q --hard FETCH_HEAD
ok "Release at $(git log --format='%h %s' -1)"
pnpm install --frozen-lockfile >/dev/null
ok "Dependencies installed"

cd "$RELEASE/apps/web"
set -a; . "$ENV_FILE"; set +a

step "Backing up live database"
mkdir -p "$LIVE/backups"
BK="$LIVE/backups/frha-$(date +%Y%m%d-%H%M%S).sql.gz"
"$PG_BIN/pg_dump" -h 127.0.0.1 -p 5452 -U frha frha | gzip > "$BK"
ls -1t "$LIVE"/backups/frha-*.sql.gz | tail -n +21 | xargs -r rm -f
ok "Backup: $BK"

step "Applying database migrations"
pnpm exec prisma migrate deploy >/dev/null
ok "Migrations applied"

step "Building (previous build kept for rollback)"
rm -rf .next.prev
if [ -d .next ]; then cp -R .next .next.prev; fi
if ! pnpm build > "$LIVE/logs/build.log" 2>&1; then
  echo "Build failed — last lines:"; tail -20 "$LIVE/logs/build.log"
  if [ -d .next.prev ]; then rm -rf .next && mv .next.prev .next; fi
  die "Build failed. Previous build restored; the live site was not restarted."
fi
ok "Build succeeded"

step "Restarting web service"
launchctl kickstart -k "gui/$(id -u)/com.kvl.frhaai.web"
for _ in $(seq 1 60); do
  curl -fs -o /dev/null "$LOCAL_URL/api/health" && break
  sleep 1
done
curl -fs "$LOCAL_URL/api/health" >/dev/null || die "Local health check failed (see $LIVE/logs/web.log)"
ok "Local: $(curl -s "$LOCAL_URL/api/health")"

step "Checking the public site"
code=""
for _ in $(seq 1 20); do
  code="$(curl -s -o /dev/null -w '%{http_code}' "$PUBLIC_URL/")"
  [ "$code" = "200" ] && break
  sleep 3
done
[ "$code" = "200" ] || die "Public site returned $code (check: launchctl print gui/$(id -u)/com.kvl.frhaai.tunnel)"
ok "Live: $PUBLIC_URL ($(curl -s "$PUBLIC_URL/api/health"))"
rm -rf .next.prev
printf "\n\033[1;32mDeployed %s to %s\033[0m\n" "$(git -C "$RELEASE" rev-parse --short HEAD)" "$PUBLIC_URL"
