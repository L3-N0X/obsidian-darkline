#!/usr/bin/env bash
# Builds Darkline to WebAssembly in build/engine-<mode>, with the other files of its web release that the plugin
# needs: they fit only the same version of it.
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
  done | cat - scripts/versions.sh scripts/engine.sh | git hash-object --stdin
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
out=$root/build/engine-$mode
cd darkline
nice -n 10 bash ../rune/scripts/web-build.sh reader-desktop --no-default-features --no-html --out "$out"

# What else scripts/web.sh makes there, less what a plugin has no use for: the offline copy, Google Drive, plugins.
rm -rf "$out"/{assets,locales,ocr,sign}
mkdir -p "$out"/{assets,locales,ocr,sign}
web=apps/desktop/assets/web
cp "$web"/{index.html,appearance.js,boot.js,notice.js,pwa.js} "$out/"
cp apps/desktop/assets/icon/png/icon-128.png "$out/icon.png"
cp "$web"/ocr/*.js "$out/ocr/"
cp "$web"/sign/worker.js "$out/sign/"
cp vendor/hayro-cmap/assets/cmaps.brotli apps/desktop/assets/DancingScript.ttf "$out/assets/"
python3 - vendor/hayro-font "$out/assets/standard-fonts.bin" <<'END'
import pathlib, re, struct, sys
font, out = map(pathlib.Path, sys.argv[1:])
# In the order web.sh packs them.
names = re.findall(r'"(Foxit\w+\.pfb)"', pathlib.Path("scripts/web.sh").read_text())
assert len(names) == 14, names
fonts = [(font / "assets" / name).read_bytes() for name in names]
out.write_bytes(b"DLF1" + b"".join(struct.pack("<I", len(f)) for f in fonts) + b"".join(fonts))
END
RUSTFLAGS='' nice -n 10 cargo run -q -p reader-i18n --example web_locales -- "$out/all-locales"
mv "$out/all-locales/de.bin" "$out/locales/" # with English, those the plugin offers
rm -r "$out/all-locales"

nice -n 10 cargo build -p reader-ocr-wasm --target wasm32-unknown-unknown --profile ocr-wasm
RUSTFLAGS='' nice -n 10 cargo build -p reader-sign-wasm --target wasm32-unknown-unknown --profile plugins-wasm
target=${CARGO_TARGET_DIR:-target}/wasm32-unknown-unknown
bind() { # name, module
  wasm-bindgen --target web --out-dir "$out/$1" --out-name "$1" --no-typescript --remove-name-section "$2"
}
bind ocr "$target/ocr-wasm/reader_ocr_wasm.wasm"
bind sign "$target/plugins-wasm/reader_sign_wasm.wasm"

if [ "$mode" = tiny ]; then
  wasm_opt=$(bash scripts/install-binaryen.sh)/wasm-opt
  shrink() { # module, level
    nice -n 10 "$wasm_opt" "$2" \
      --enable-simd --enable-bulk-memory --enable-nontrapping-float-to-int --enable-sign-ext --enable-reference-types \
      --enable-exception-handling --enable-multivalue --enable-mutable-globals "$1" -o "$1.opt"
    mv -f "$1.opt" "$1"
  }
  jobs=()
  shrink "$out/app_bg.wasm" -Os & jobs+=($!)
  shrink "$out/sign/sign_bg.wasm" -Oz & jobs+=($!)
  shrink "$out/ocr/ocr_bg.wasm" -O3 & jobs+=($!)
  for job in "${jobs[@]}"; do wait "$job"; done
  ls -l "$out/app_bg.wasm"
fi
echo "$source" > "$out/source"
