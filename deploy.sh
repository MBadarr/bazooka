#!/usr/bin/env bash
# deploy.sh — backend only
# ------------------------------------------------------------------
# Required envs (export before running or pass via CI/SSH):
#  BACKEND_DIR  — /var/www/myapp-backend
#  BRANCH    — main (or develop, etc.)
#  PM2_APP    — name of your pm2 app
#
# Optional:
#  RUN_NPM=true|false (default auto, based on commit message)
#  NPM_FLAGS="--omit=optional --ignore-scripts"
#  COMMIT_MSG="..."  # used to parse [no-npm] or NPM-Flags: ...
#
# ------------------------------------------------------------------
set -euo pipefail
log() { echo -e "\033[1;32m[deploy]\033[0m $*"; }
warn() { echo -e "\033[1;33m[warn]\033[0m $*"; }
err() { echo -e "\033[1;31m[error]\033[0m $*" >&2; }
BACKEND_DIR="${BACKEND_DIR:-/var/www/backend}"
BRANCH="${BRANCH:-main}"
PM2_APP="${PM2_APP:-myapp}"
RUN_NPM="${RUN_NPM:-__auto__}"
NPM_FLAGS="${NPM_FLAGS:-}"
COMMIT_MSG="${COMMIT_MSG:-}"
cd "$BACKEND_DIR"
log "Fetching latest code for branch $BRANCH"
git fetch --prune origin "$BRANCH"
git reset --hard "origin/$BRANCH"
# --- Decide npm install ---
decide_npm() {
 local msg="$1"
 local run=true
 local flags="$NPM_FLAGS"
 if echo "$msg" | grep -qi '\[no-npm\]'; then
  run=false
 fi
 local trailer
 trailer="$(printf "%s\n" "$msg" | awk -F': ' '/^NPM-Flags:/{ $1=""; sub(/^: /,""); print; }' | tail -n1)"
 if [ -n "$trailer" ] && [ -z "$NPM_FLAGS" ]; then
  flags="$trailer"
 fi
 echo "$run|$flags"
}
do_npm=true
flags="$NPM_FLAGS"
if [ "$RUN_NPM" = "__auto__" ]; then
 IFS='|' read -r do_npm flags <<<"$(decide_npm "$COMMIT_MSG")"
else
 do_npm="$RUN_NPM"
fi
if [ "$do_npm" = "true" ]; then
 if [ -f package-lock.json ]; then
  log "Running npm ci $flags"
  npm ci $flags
 else
  log "Running npm install $flags"
  npm install $flags
 fi
else
 log "Skipping npm install"
fi
# --- Restart PM2 ---
if pm2 describe "$PM2_APP" >/dev/null 2>&1; then
 log "Reloading PM2 app $PM2_APP"
 pm2 reload "$PM2_APP"
else
 if [ -f ecosystem.config.js ]; then
  log "Starting PM2 app $PM2_APP"
  pm2 start ecosystem.config.js --only "$PM2_APP" --env production
 else
  err "ecosystem.config.js not found and PM2 app not running"
  exit 1
 fi
fi
pm2 save || true
log "Backend deployment completed"
