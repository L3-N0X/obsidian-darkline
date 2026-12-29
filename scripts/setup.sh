#!/usr/bin/env bash
# Gets all that building the engine needs: Darkline and Rune with patches/ applied, the Rust target and
# wasm-bindgen. What is there already is left alone. `--clones` stops after the first part.
set -euo pipefail
cd "$(dirname "$0")/.."
. scripts/versions.sh

clone() { # folder, revision to fetch, patch
  [ -d "$1" ] && { echo "$1/ is there already"; return; }
  # Finished under another name first, so a stop halfway leaves nothing that looks ready.
  rm -rf "$1.part"
  git init -q "$1.part"
  git -C "$1.part" remote add origin "https://github.com/anomalyco/$1"
  git -C "$1.part" fetch -q --depth 1 origin "$2"
  git -C "$1.part" checkout -q -b obsidian FETCH_HEAD
  git -C "$1.part" apply --index "../patches/$1.patch"
  mv "$1.part" "$1"
  echo "$1/ is ready"
}
clone rune "$RUNE_REV" &
rune=$!
clone darkline "refs/tags/$DARKLINE_TAG:refs/tags/$DARKLINE_TAG"
wait $rune
if ! grep -q 'patch."https://github.com/anomalyco/rune"' darkline/.cargo/config.toml; then
  { # Darkline builds with the Rune beside it.
    printf '\n[patch."https://github.com/anomalyco/rune"]\n'
    for toml in rune/crates/*/Cargo.toml rune/themes/*/Cargo.toml; do
      name=$(sed -n 's/^name = "\(.*\)"/\1/p' "$toml" | head -1)
      if grep -q "name = \"$name\"" darkline/Cargo.lock; then
        echo "$name = { path = \"../$(dirname "$toml")\" }"
      fi
    done
  } >> darkline/.cargo/config.toml
fi
[ "${1:-}" != --clones ] || exit 0

rustup toolchain install "$RUST_VERSION" --profile minimal --target wasm32-unknown-unknown

if [ "$(tools/bin/wasm-bindgen --version 2>/dev/null)" != "wasm-bindgen $WASM_BINDGEN_VERSION" ]; then
  case "$(uname -s)-$(uname -m)" in
    Linux-x86_64) target=x86_64-unknown-linux-musl ;;
    Linux-aarch64) target=aarch64-unknown-linux-musl ;;
    Darwin-arm64) target=aarch64-apple-darwin ;;
    *) echo "put wasm-bindgen $WASM_BINDGEN_VERSION into tools/bin yourself" >&2; exit 1 ;;
  esac
  name=wasm-bindgen-$WASM_BINDGEN_VERSION-$target
  tmp=$(mktemp -d)
  trap 'rm -rf "$tmp"' EXIT
  from=https://github.com/wasm-bindgen/wasm-bindgen/releases/download/$WASM_BINDGEN_VERSION
  curl -fsSL --retry 3 --remote-name-all --output-dir "$tmp" "$from/$name.tar.gz" "$from/$name.tar.gz.sha256sum"
  check=$(command -v sha256sum || echo "shasum -a 256")
  # The hash alone: the list names the file by a path of its own.
  read -r sum _ < "$tmp/$name.tar.gz.sha256sum"
  echo "$sum  $tmp/$name.tar.gz" | $check -c -
  mkdir -p tools/bin
  tar -xzf "$tmp/$name.tar.gz" -C tools/bin --strip-components=1 "$name/wasm-bindgen"
fi
echo "ready: just engine"
