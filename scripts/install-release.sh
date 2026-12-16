#!/usr/bin/env bash
set -euo pipefail

REPO="fingerless-527/t3code-kanban"
TAG="${1:-v0.1.16-kanban.1}"
T3_VERSION="${TAG%%-kanban.*}"
ASSET="t3code-kanban-dist-${T3_VERSION}.zip"
INSTALL_ROOT="${T3CODE_KANBAN_DIR:-$HOME/.t3code-kanban}"
DIST_DIR="$INSTALL_ROOT/dist"
TMP_DIR="$(mktemp -d)"

cleanup() {
  rm -rf "$TMP_DIR"
}
trap cleanup EXIT

URL="https://github.com/${REPO}/releases/download/${TAG}/${ASSET}"

echo "Downloading ${ASSET} (${TAG})..."
curl -fSL --progress-bar "$URL" -o "$TMP_DIR/$ASSET"

mkdir -p "$TMP_DIR/unpacked" "$INSTALL_ROOT"
unzip -q "$TMP_DIR/$ASSET" -d "$TMP_DIR/unpacked"

if [ -f "$TMP_DIR/unpacked/index.html" ]; then
  SRC_DIR="$TMP_DIR/unpacked"
elif [ -f "$TMP_DIR/unpacked/dist/index.html" ]; then
  SRC_DIR="$TMP_DIR/unpacked/dist"
else
  echo "Error: index.html not found inside downloaded archive." >&2
  exit 1
fi

rm -rf "$INSTALL_ROOT/dist.prev"
if [ -d "$DIST_DIR" ]; then
  mv "$DIST_DIR" "$INSTALL_ROOT/dist.prev"
fi
mv "$SRC_DIR" "$DIST_DIR"

echo ""
echo "Done! T3 Code Kanban (${T3_VERSION}) is ready at:"
echo "  $DIST_DIR"
echo ""
echo "Next step in T3 Code:"
echo "  1. Open menu: View -> Use Custom Frontend... (视图 -> 使用自定义前端…)"
echo "  2. Choose folder: $DIST_DIR"
echo "  3. Click Trust & Use (信任并使用)"
