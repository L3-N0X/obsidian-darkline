#!/usr/bin/env bash
# Type-checks the engine's web build and runs the touch layout's tests, both at once.
set -uo pipefail
cd "$(dirname "$0")/.."
root=$PWD
. scripts/versions.sh
export RUSTUP_TOOLCHAIN=$RUST_VERSION
cd darkline || exit 1
CARGO_TARGET_DIR=$root/build/target-test cargo test -q -p reader-mobile-view --message-format short &
tests=$!
CARGO_TARGET_DIR=$root/build/target-check RUSTFLAGS="-C target-feature=+simd128" cargo check -q -p reader-desktop --lib \
  --no-default-features --target wasm32-unknown-unknown --message-format short &
types=$!
bad=0
wait $types || { echo "the web build has errors" >&2; bad=1; }
wait $tests || { echo "the tests failed" >&2; bad=1; }
[ $bad = 0 ] && echo "engine: types and tests pass"
exit $bad
