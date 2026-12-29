#!/usr/bin/env bash
# Puts dist/ into a test vault on an Android device, over adb. In .env: DEV, the device's serial or address
# (`adb devices`), and DEVICE_VAULT, the vault's folder. A `just dev` build there reloads itself.
set -euo pipefail
cd "$(dirname "$0")/.."
vault=${DEVICE_VAULT:-/sdcard/Documents/DarklineTest}
adb=(adb ${DEV:+-s "$DEV"})
# Never into a vault that was not meant for this.
"${adb[@]}" shell "[ -d '$vault/.obsidian' ]" || { echo "no vault at $vault on the device; see DEVICE_VAULT in .env" >&2; exit 1; }
id=$(node -p 'require("./manifest.json").id')
to=$vault/.obsidian/plugins/$id
"${adb[@]}" shell "mkdir -p '$to'"
for name in engine.pack manifest.json styles.css main.js dev-stamp; do # the stamp last: it starts the reload
  if [ -f "dist/$name" ]; then "${adb[@]}" push --sync "dist/$name" "$to/$name" > /dev/null; fi
done
echo "in $vault; after a release build, turn the plugin off and on there"
