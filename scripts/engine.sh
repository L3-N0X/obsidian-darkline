#!/bin/bash
# Builds Darkline's web app into build/engine-<mode>. fast: for testing, minutes. small: for release, slow.
set -e; cd "$(dirname "$0")/.."; ROOT=$PWD; MODE=${1:-fast}; shift || true
export RUSTFLAGS="-C target-feature=+simd128" RUSTUP_TOOLCHAIN=1.99.1 PATH=$ROOT/tools/bin:$PATH
case $MODE in
  fast) export CARGO_PROFILE_RELEASE_OPT_LEVEL=3 CARGO_PROFILE_RELEASE_LTO=thin CARGO_PROFILE_RELEASE_CODEGEN_UNITS=16 ;;
  small|tiny) [ $MODE = tiny ] && OPT=z; export CARGO_PROFILE_RELEASE_OPT_LEVEL=${OPT:-s} CARGO_PROFILE_RELEASE_LTO=fat CARGO_PROFILE_RELEASE_CODEGEN_UNITS=1 CARGO_PROFILE_RELEASE_PANIC=abort CARGO_TARGET_DIR=$ROOT/build/target-small ;;
esac
cd darkline
nice -n 10 bash ../rune/scripts/web-build.sh reader-desktop --no-default-features --no-html "$@" --out "$ROOT/build/engine-$MODE"

[ "$MODE" != fast ] || exit 0
opt=$(bash scripts/install-binaryen.sh)/wasm-opt; f=$ROOT/build/engine-$MODE/app_bg.wasm; ls -l "$f"
nice -n 10 "$opt" ${WOPT:--Os} --enable-simd --enable-bulk-memory --enable-nontrapping-float-to-int --enable-sign-ext --enable-reference-types \
  --enable-exception-handling --enable-multivalue --enable-mutable-globals "$f" -o "$f.opt"
mv -f "$f.opt" "$f"; ls -l "$f"
