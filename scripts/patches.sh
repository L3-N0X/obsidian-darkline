#!/bin/bash
# Writes our changes to Darkline and Rune (their clones' "obsidian" branch) to patches/.
set -e; cd "$(dirname "$0")/.."
git -C darkline add -A && git -C rune add -A # new files belong in it too
git -C darkline diff --binary --cached v1.9.3 -- . ':!.cargo/config.toml' ':!Cargo.lock' > patches/darkline.patch
git -C rune diff --binary --cached c9a780a8 > patches/rune.patch
wc -l patches/*
