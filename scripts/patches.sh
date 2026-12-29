#!/usr/bin/env bash
# Writes what was changed in darkline/ and rune/ to patches/, which is what this repository keeps of them.
# `--check` only says whether they are the same.
set -euo pipefail
cd "$(dirname "$0")/.."
. scripts/versions.sh
[ -d darkline ] && [ -d rune ] || { echo "no clones here, nothing to compare"; exit 0; }

changes() { # folder, revision, paths to leave out
  local folder=$1 from=$2
  shift 2
  # In an index of its own: new files belong in the patch, and the clone's own index stays as it is.
  local index
  index=$(git -C "$folder" rev-parse --absolute-git-dir)/patches-index
  cp "$(git -C "$folder" rev-parse --absolute-git-dir)/index" "$index"
  GIT_INDEX_FILE=$index git -C "$folder" add -A
  # Spelled out, so that nobody's git settings change how the same patch is written.
  GIT_INDEX_FILE=$index GIT_CONFIG_GLOBAL=/dev/null git -C "$folder" diff --cached --binary --no-color --no-ext-diff \
    --no-renames --diff-algorithm=histogram --unified=3 "$from" -- . "$@"
  rm -f "$index"
}
tmp=$(mktemp -d)
trap 'rm -rf "$tmp"' EXIT
changes darkline "$DARKLINE_TAG" ':!.cargo/config.toml' ':!Cargo.lock' > "$tmp/darkline.patch"
changes rune "$RUNE_REV" > "$tmp/rune.patch"
for name in darkline rune; do
  cmp -s "$tmp/$name.patch" "patches/$name.patch" && continue
  if [ "${1:-}" = --check ]; then
    echo "$name/ has changes that are not in patches/: run \`just patches\`" >&2
    exit 1
  fi
  cp "$tmp/$name.patch" "patches/$name.patch"
  echo "patches/$name.patch written"
done
