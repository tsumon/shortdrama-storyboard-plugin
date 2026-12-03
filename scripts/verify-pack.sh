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

WORK_TMP="$(mktemp -d /tmp/agh-pack-verify.XXXXXX)"
CLEAN_HOME_RAW="$WORK_TMP/home"
CLEAN_WS="$WORK_TMP/workspace"
TARBALL="$WORK_TMP/shortdrama-storyboard-packed.tgz"
mkdir -p "$CLEAN_HOME_RAW" "$CLEAN_WS"
export AGH_HOME="$(cd "$CLEAN_HOME_RAW" && pwd -P)"
export AGNES_PROFILE="$AGH_PROFILE"

cleanup() {
  node "$AGH_SOURCE/agnes.mjs" daemon stop >/dev/null 2>&1 || true
  rm -rf "$WORK_TMP"
}
trap cleanup EXIT

echo "=== 1. Building plugin ==="
if [[ ! -d "$ROOT_DIR/node_modules/@agnes" ]]; then
  node "$AGH_SOURCE/templates/link-local.mjs" "$ROOT_DIR"
fi
npm --prefix "$ROOT_DIR" run build

echo "=== 2. Packing distributable tarball with plugins pack ==="
node "$AGH_SOURCE/agnes.mjs" plugins pack "$ROOT_DIR" "$TARBALL"
ls -lh "$TARBALL"

echo "=== 3. Inspecting packed archive in clean AGH_HOME ($AGH_HOME) ==="
cd "$CLEAN_WS"
INSPECT_OUT="$(node "$AGH_SOURCE/agnes.mjs" package inspect "file:$TARBALL")"
echo "$INSPECT_OUT"

echo "=== 4. Installing, trusting, and enabling packed tarball in clean AGH_HOME ==="
node "$AGH_SOURCE/agnes.mjs" plugins add "$TARBALL" --yes

echo "=== 5. Checking installed package status ==="
STATUS_JSON="$(node "$AGH_SOURCE/agnes.mjs" package status --json)"
echo "$STATUS_JSON" | node -e '
const data = JSON.parse(require("node:fs").readFileSync(0, "utf8"));
const list = Array.isArray(data) ? data : (data.packages ?? []);
const pkg = list.find((p) => p.id === "shortdrama-storyboard");
if (!pkg) {
  console.error("Package shortdrama-storyboard not found in status output");
  process.exit(1);
}
if (pkg.version !== "0.2.0") {
  console.error("Expected version 0.2.0, got:", pkg.version);
  process.exit(1);
}
const caps = pkg.declaredCapabilities ?? {};
if (caps.ui !== true || caps.store !== true) {
  console.error("Expected ui:true and store:true, got:", caps);
  process.exit(1);
}
for (const forbidden of ["network", "filesystem", "exec", "secrets", "credentials", "model"]) {
  if (caps[forbidden]) {
    console.error("Unexpected undeclared capability present:", forbidden, caps[forbidden]);
    process.exit(1);
  }
}
console.log("Verified declared capabilities:", JSON.stringify({
  id: pkg.id,
  version: pkg.version,
  provides: pkg.provides,
  declaredCapabilities: pkg.declaredCapabilities,
  actual: pkg.actual,
  trusted: pkg.trusted,
}, null, 2));
'

echo "=== 6. Exercising tools via built-in Demo model (no API key) ==="
node "$AGH_SOURCE/agnes.mjs" --new -p 'call storyboard_create {"shotNumber":1,"visualDescription":"Clean-home packed plugin verification shot","dialogue":"Ready on set.","durationSeconds":4,"status":"draft","cameraMovement":"dolly_in"}'
node "$AGH_SOURCE/agnes.mjs" --new -p 'call storyboard_list {}'

echo "=== Clean AGH_HOME pack verification PASSED ==="
