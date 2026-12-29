#!/bin/bash
# Type-checks the web build and runs the tablet layout's tests; prints only errors and results.
cd "$(dirname "$0")/../darkline"; export RUSTUP_TOOLCHAIN=1.99.1
(CARGO_TARGET_DIR=../build/target-test cargo test -p reader-mobile-view --message-format short 2>&1 | /usr/bin/grep -E "error|test result: .* [1-9][0-9]* passed|panicked|FAILED") &
(CARGO_TARGET_DIR=../build/target-check RUSTFLAGS="-C target-feature=+simd128" cargo check -p reader-desktop --lib --no-default-features --target wasm32-unknown-unknown --message-format short 2>&1 | /usr/bin/grep -E "error|Finished") &
wait
