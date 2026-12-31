#!/usr/bin/env bash
# Writes what was changed in darkline/ and rune/ to patches/, which is what this repository keeps of them.
# `--check` only says whether something is missing there. `force` writes them whatever they were made on.
set -euo pipefail
cd "$(dirname "$0")/.."
. scripts/clones.sh
[ -d darkline ] && [ -d rune ] || { echo "no clones here, nothing to compare"; exit 0; }

bad=0
for name in darkline rune; do
  compare "$name"
  rm -f "$(git_dir "$name")/patches-index"
  [ "${1:-}" != force ] || [ "$state" = same ] || state=edited
  case $state in
    same) [ "${1:-}" = --check ] || note_base "$name" ;;
    # An older version must not go back over a newer one.
    behind) echo "$name/ is behind patches/, with no changes of its own: \`just engine\` updates it" ;;
    diverged) diverged "$name"; bad=1 ;;
    edited)
      if [ "${1:-}" = --check ]; then
        echo "$name/ has changes that are not in patches/: run \`just patches\`" >&2
        bad=1
      else
        changes "$name" "$(revision "$name")" "$tree" > "patches/$name.patch.new"
        mv "patches/$name.patch.new" "patches/$name.patch"
        note_base "$name"
        echo "patches/$name.patch written"
      fi
      ;;
  esac
done
exit $bad
