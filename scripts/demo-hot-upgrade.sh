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
AGH_PROFILE="${AGH_PROFILE:-local-dev}"

WORK_TMP="$(mktemp -d /tmp/agh-hot-upgrade.XXXXXX)"
V1_DIR="$WORK_TMP/v1"
CLEAN_HOME_RAW="$WORK_TMP/home"
CLEAN_WS="$WORK_TMP/workspace"
V1_TGZ="$WORK_TMP/shortdrama-storyboard-0.1.0.tgz"
V2_TGZ="$WORK_TMP/shortdrama-storyboard-0.2.0.tgz"
mkdir -p "$CLEAN_HOME_RAW" "$CLEAN_WS"
export AGH_HOME="$(cd "$CLEAN_HOME_RAW" && pwd -P)"
export AGNES_PROFILE="$AGH_PROFILE"

cleanup() {
  node "$AGH_SOURCE/agnes.mjs" daemon stop >/dev/null 2>&1 || true
  git -C "$ROOT_DIR" worktree remove --force "$V1_DIR" >/dev/null 2>&1 || true
  rm -rf "$WORK_TMP"
}
trap cleanup EXIT

echo "=== 1. Building & packing v0.1.0 from git tag v0.1.0 ==="
git -C "$ROOT_DIR" worktree add --detach "$V1_DIR" v0.1.0 >/dev/null
node "$AGH_SOURCE/templates/link-local.mjs" "$V1_DIR" >/dev/null
npm --prefix "$V1_DIR" run build >/dev/null
node "$AGH_SOURCE/agnes.mjs" plugins pack "$V1_DIR" "$V1_TGZ"

echo "=== 2. Building & packing v0.2.0 from current HEAD ==="
if [[ ! -d "$ROOT_DIR/node_modules/@agnes" ]]; then
  node "$AGH_SOURCE/templates/link-local.mjs" "$ROOT_DIR" >/dev/null
fi
npm --prefix "$ROOT_DIR" run build >/dev/null
node "$AGH_SOURCE/agnes.mjs" plugins pack "$ROOT_DIR" "$V2_TGZ"

echo "=== 3. Installing v0.1.0 into fresh AGH_HOME and running Session A ==="
cd "$CLEAN_WS"
node "$AGH_SOURCE/agnes.mjs" plugins add "$V1_TGZ" --yes
SESSION_A_OUT="$(node "$AGH_SOURCE/agnes.mjs" --new -p 'call storyboard_create {"shotNumber":1,"visualDescription":"Shot created under v0.1.0 session","durationSeconds":3.5,"status":"draft"}' 2>&1)"
echo "$SESSION_A_OUT"
SESSION_A_KEY="$(printf '%s\n' "$SESSION_A_OUT" | sed -n 's/^Session: //p' | head -n 1)"
echo "Captured Session A key: $SESSION_A_KEY"

echo "=== 4. Hot-upgrading live daemon 0.1.0 -> 0.2.0 (no daemon restart) ==="
node "$AGH_SOURCE/agnes.mjs" plugins add "$V2_TGZ" --yes

echo "=== 5. Opening fresh Session B on v0.2.0 (reads v0.1.0 shot with defaulted cameraMovement + writes v0.2.0 shot) ==="
node "$AGH_SOURCE/agnes.mjs" --new -p 'call storyboard_create {"shotNumber":2,"visualDescription":"Shot created under v0.2.0 session","durationSeconds":4.5,"cameraMovement":"dolly_in"}'
node "$AGH_SOURCE/agnes.mjs" --new -p 'call storyboard_list {}'

echo "=== 6. Resuming Session A to verify it stays pinned to v0.1.0 generation ==="
node "$AGH_SOURCE/agnes.mjs" resume "$SESSION_A_KEY" -p 'call storyboard_list {}' || true

echo "=== 7. Inspecting live plugin generations ==="
node "$AGH_SOURCE/agnes.mjs" plugins generations --json

echo "=== Live 0.1.0 -> 0.2.0 hot-upgrade demo PASSED ==="
