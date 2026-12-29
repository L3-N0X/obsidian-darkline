# Darkline for Obsidian. `just` lists the recipes; `just setup` comes first.

set shell := ["bash", "-euo", "pipefail", "-c"]
set dotenv-load

# List the recipes
default:
    @just --list --unsorted

# Everything a fresh clone needs: packages, Darkline and Rune with our patches, the Rust tools
[group('start')]
setup:
    pnpm install --frozen-lockfile
    scripts/setup.sh
    git config core.hooksPath .githooks

# Open the test vault and rebuild at every change; the plugin reloads itself
[group('start')]
dev: _engine
    pnpm run build --dev
    node scripts/vault.mjs open
    pnpm run dev

# Open the test vault in an Obsidian of its own, apart from yours
[group('start')]
vault:
    node scripts/vault.mjs open

# Build Darkline to WebAssembly: `fast` to try things out, `tiny` for a release (minutes)
[group('build')]
engine mode="fast":
    scripts/engine.sh {{ mode }}

# The plugin as it is released, into dist/ (needs `just engine tiny` once)
[group('build')]
build:
    pnpm run build

# Write the changes in darkline/ and rune/ to patches/
[group('build')]
patches:
    scripts/patches.sh

# Remove what was built, but not the engine or its slow caches
[group('build')]
clean:
    rm -rf dist build/web build/shots build/obsidian/test-*

# What CI checks, in seconds
[group('check')]
check:
    #!/usr/bin/env bash
    # All at once; each one's output comes in one piece.
    jobs=()
    for task in "format:check" lint typecheck test "build --check"; do
      (out=$(pnpm run --silent $task 2>&1) && echo "ok      $task" || { printf 'FAILED  %s\n%s\n' "$task" "$out"; exit 1; }) &
      jobs+=($!)
    done
    scripts/patches.sh --check &
    jobs+=($!)
    bad=0
    for job in "${jobs[@]}"; do wait "$job" || bad=1; done
    exit $bad

# Format everything and fix what the linter can
[group('check')]
fix:
    pnpm run lint --fix || true
    pnpm run format

# Test dist/ in hidden Obsidians: `just test-app`, or only `just test-app links save`
[group('check')]
test-app *names:
    node scripts/vault.mjs test {{ names }}

# Type-check the engine and run the touch layout's tests
[group('check')]
check-engine:
    scripts/engine-check.sh

# Put dist/ into the test vault on an Android device (see .env.example)
[group('release')]
device:
    scripts/device.sh

# Raise the version and push; CI publishes it: `just release patch`, `minor`, `major` or `1.2.3`
[group('release')]
release version: check
    node scripts/release.mjs {{ version }}

_engine:
    @[ -f build/engine-fast/app_bg.wasm ] || [ -f build/engine-tiny/app_bg.wasm ] || scripts/engine.sh fast
