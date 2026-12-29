#!/bin/bash
# Clones Darkline and Rune at the versions patches/ is made for, and applies it on a branch "obsidian".
set -e; cd "$(dirname "$0")/.."
get() { # folder, repository, revision, patch
  [ -d "$1" ] && { echo "$1 is there already"; return; }
  git init -q "$1"; git -C "$1" remote add origin "https://github.com/anomalyco/$2"
  git -C "$1" fetch -q --depth 1 origin "$3"; git -C "$1" checkout -q -b obsidian FETCH_HEAD; git -C "$1" apply "../patches/$4"
}
get rune rune c9a780a851217699f86df478caa093a58716017d rune.patch
get darkline darkline refs/tags/v1.9.3 darkline.patch
# Darkline builds with the Rune beside it.
{ echo; echo '[patch."https://github.com/anomalyco/rune"]'; for c in rune/crates/*/Cargo.toml rune/themes/*/Cargo.toml; do n=$(sed -n 's/^name = "\(.*\)"/\1/p' "$c" | head -1); /usr/bin/grep -q "name = \"$n\"" darkline/Cargo.lock && echo "$n = { path = \"../$(dirname "$c")\" }"; done; } >> darkline/.cargo/config.toml
