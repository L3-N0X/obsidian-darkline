#!/bin/bash
# Writes our changes to Darkline and Rune (the "obsidian" branches of ./darkline and ./rune) to patches/.
set -e; cd "$(dirname "$0")/.."
git -C darkline diff --binary 1e8b98b obsidian -- . ':!.cargo/config.toml' ':!Cargo.lock' > patches/darkline-v1.9.2.patch
git -C rune diff --binary c9a780a8 obsidian > patches/rune-c9a780a8.patch
wc -l patches/*
