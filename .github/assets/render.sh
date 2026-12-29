#!/usr/bin/env sh
# Makes the README's header and GitHub's social preview from src/brand.html, and the PDF in the README's
# pictures from src/tides.html. Needs Google Chrome or Chromium, and the fonts Manrope, Archivo Black and Carlito.
# Upload social-preview.png under the repository's Settings → General → Social preview.
set -eu
cd "$(dirname "$0")"
chrome=$(command -v google-chrome-stable || command -v google-chrome || command -v chromium || command -v chromium-browser)

shot() { # name hash width height scale
  "$chrome" --headless=new --disable-gpu --hide-scrollbars --force-device-scale-factor="$5" \
    --default-background-color=00000000 --virtual-time-budget=2000 \
    --window-size="$3,$4" --screenshot="$PWD/$1" "file://$PWD/src/brand.html#$2" 2> /dev/null
}

shot banner.png banner 1280 400 2
shot social-preview.png social 1280 640 1
"$chrome" --headless=new --disable-gpu --no-pdf-header-footer --virtual-time-budget=2000 \
  --print-to-pdf="$PWD/../../tests/vault/How Tides Work.pdf" "file://$PWD/src/tides.html" 2> /dev/null
