#!/usr/bin/env bash
set -euo pipefail

ROOT_DIR="$(cd "$(dirname "$0")/.." && pwd -P)"
if [[ -f "$ROOT_DIR/.env" ]]; then
  set -a
  # shellcheck disable=SC1091
  source "$ROOT_DIR/.env"
  set +a
fi

AGH_SOURCE="${AGH_SOURCE:-/Users/mac/Developer/agnes-harness}"
AGH_HOME_RAW="${AGH_HOME:-/tmp/storyboard-demo-home}"
AGH_PROFILE="${AGH_PROFILE:-local-dev}"
AGH_WEB_PORT="${AGH_WEB_PORT:-4173}"

mkdir -p "$AGH_HOME_RAW"
export AGH_HOME="$(cd "$AGH_HOME_RAW" && pwd -P)"
export AGNES_PROFILE="$AGH_PROFILE"

if [[ ! -d "$ROOT_DIR/node_modules/@agnes" ]]; then
  node "$AGH_SOURCE/templates/link-local.mjs" "$ROOT_DIR"
fi

npm --prefix "$ROOT_DIR" run build

PACK_TMP="$(mktemp -d /tmp/storyboard-pack.XXXXXX)"
TARBALL="$PACK_TMP/shortdrama-storyboard.tgz"
cleanup() {
  rm -rf "$PACK_TMP"
}
trap cleanup EXIT

node "$AGH_SOURCE/agnes.mjs" plugins pack "$ROOT_DIR" "$TARBALL"

echo "Installing packed plugin into $AGH_HOME (profile: $AGH_PROFILE)..."
cd "$ROOT_DIR"
node "$AGH_SOURCE/agnes.mjs" plugins add "$TARBALL" --yes
# Restart daemon through `web` so the daemon Web origin matches AGH_WEB_PORT.
node "$AGH_SOURCE/agnes.mjs" daemon stop >/dev/null 2>&1 || true

echo ""
echo "Launching Web workbench at http://127.0.0.1:${AGH_WEB_PORT}"
echo "Tip: Open the 'Storyboard' sidebar page or the right workbench dock inside any conversation."
exec node "$AGH_SOURCE/agnes.mjs" web --port "$AGH_WEB_PORT" --home "$AGH_HOME" --profile "$AGH_PROFILE" --cwd "$ROOT_DIR"
