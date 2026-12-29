#!/usr/bin/env bash
# Builds Darkline to WebAssembly in build/engine-<mode>.
#   fast  to try things out: larger, quick to build again
#   tiny  what is released: as small as it gets, minutes of work
set -euo pipefail
cd "$(dirname "$0")/.."
root=$PWD
mode=${1:-fast}
. scripts/versions.sh
[ -d darkline ] && [ -x tools/bin/wasm-bindgen ] || { echo "run \`just setup\` first" >&2; exit 1; }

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
cd darkline
nice -n 10 bash ../rune/scripts/web-build.sh reader-desktop --no-default-features --no-html --out "$root/build/engine-$mode"
[ "$mode" = tiny ] || exit 0

wasm=$root/build/engine-$mode/app_bg.wasm
nice -n 10 "$(bash scripts/install-binaryen.sh)/wasm-opt" -Os \
  --enable-simd --enable-bulk-memory --enable-nontrapping-float-to-int --enable-sign-ext --enable-reference-types \
  --enable-exception-handling --enable-multivalue --enable-mutable-globals "$wasm" -o "$wasm.opt"
mv -f "$wasm.opt" "$wasm"
ls -l "$wasm"
