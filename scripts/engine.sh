#!/usr/bin/env bash
# Builds Darkline to WebAssembly in build/engine-<mode>.
#   fast  to try things out: larger, quick to build again
#   tiny  what is released: as small as it gets, minutes of work
# Brings darkline/ and rune/ up to date with patches/ first. `--if-needed` then builds `fast` only if neither of
# the two is what darkline/ and rune/ hold now.
set -euo pipefail
cd "$(dirname "$0")/.."
root=$PWD
mode=${1:-fast}
. scripts/clones.sh
[ -d darkline ] && [ -d rune ] || { echo "run \`just setup\` first" >&2; exit 1; }
update_clones

# What an engine is made from; kept beside it as `source`.
source=$(
  set -e
  for name in darkline rune; do
    tree=$(snapshot "$name")
    changes "$name" "$(revision "$name")" "$tree"
    rm -f "$(git_dir "$name")/patches-index"
  done | cat - scripts/versions.sh | git hash-object --stdin
)
if [ "$mode" = --if-needed ]; then
  for mode in fast tiny; do
    built=build/engine-$mode
    if [ -f "$built/app_bg.wasm" ] && [ "$(cat "$built/source" 2>/dev/null)" = "$source" ]; then
      touch "$built/app_bg.wasm" # build.mjs takes the newest
      exit 0
    fi
  done
  echo "the engine is not up to date, building it …"
  mode=fast
fi
[ -x tools/bin/wasm-bindgen ] || { echo "run \`just setup\` first" >&2; exit 1; }

export RUSTUP_TOOLCHAIN=$RUST_VERSION RUSTFLAGS="-C target-feature=+simd128" PATH=$root/tools/bin:$PATH
case $mode in
  fast)
    export CARGO_PROFILE_RELEASE_OPT_LEVEL=3 CARGO_PROFILE_RELEASE_LTO=thin CARGO_PROFILE_RELEASE_CODEGEN_UNITS=16
    ;;
  tiny)
    export CARGO_PROFILE_RELEASE_OPT_LEVEL=z CARGO_PROFILE_RELEASE_LTO=fat CARGO_PROFILE_RELEASE_CODEGEN_UNITS=1
    export CARGO_PROFILE_RELEASE_PANIC=abort CARGO_TARGET_DIR=$root/build/target-small
    ;;
  *) echo "engine.sh fast|tiny" >&2; exit 1 ;;
esac
rm -f "build/engine-$mode/source"
cd darkline
nice -n 10 bash ../rune/scripts/web-build.sh reader-desktop --no-default-features --no-html --out "$root/build/engine-$mode"
[ "$mode" = tiny ] || { echo "$source" > "$root/build/engine-$mode/source"; exit 0; }

wasm=$root/build/engine-$mode/app_bg.wasm
nice -n 10 "$(bash scripts/install-binaryen.sh)/wasm-opt" -Os \
  --enable-simd --enable-bulk-memory --enable-nontrapping-float-to-int --enable-sign-ext --enable-reference-types \
  --enable-exception-handling --enable-multivalue --enable-mutable-globals "$wasm" -o "$wasm.opt"
mv -f "$wasm.opt" "$wasm"
echo "$source" > "$root/build/engine-$mode/source"
ls -l "$wasm"
