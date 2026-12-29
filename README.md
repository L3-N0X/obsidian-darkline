# Darkline for Obsidian

An Obsidian plugin that opens PDFs in [Darkline](https://github.com/anomalyco/darkline), compiled to
WebAssembly, on desktop and mobile: reading, annotating, writing with a pen, text recognition, and
links between highlights and notes.

> Early version, for testing. Keep a copy of PDFs that matter.

## What it does

- **Pen**: ink is drawn the moment the pen moves, follows its pressure, and ignores the palm. Fingers scroll.
- **Pen menu**: a colour and thickness for each tool. Colours and thicknesses can be pinned, changed and
  removed: open the panel, or press long on one in the menu. The colour picker takes pasted colours
  (`#e03131`, `rgb(…)`, `oklch(…)`, names) and mixes in HSV or OKLCH.
- **Highlights and notes**: select text and choose *Link to note* to highlight it and add the quote with a
  link to a note. The link leads back to that highlight, and tapping the highlight lists the notes that
  link to it. What is added to the note can be changed in the settings.
- **Toolbar**: on phones and tablets the plugin's settings choose which buttons are shown and in what order; the
  rest stays under ⋯ and *Add*. On the desktop, right-click the toolbar and choose *Customize toolbar*.
- **Page quality**: a setting between fast scrolling and full screen resolution.
- Changes are saved to the PDF itself, a second after you stop. Exports and copies become new files beside it. If the file was changed elsewhere meanwhile (sync), yours go to
  a copy, "… (my changes).pdf".
  In the desktop layout, signed PDFs and ones with redactions are not saved by themselves: use Ctrl+S.

## Good to know

- **Size**: everything is inside `main.js`, about 15.5 MB, because Obsidian plugins may not download
  their parts. The first PDF after starting Obsidian takes a moment longer to open: the engine is unpacked.
- **Obsidian Sync**: the Standard plan syncs files up to 5 MB, so the plugin has to be installed on each
  device. Plus syncs up to 200 MB a file.
- **Network use**: none to open, read or edit PDFs. Text recognition downloads its models from
  Darkline's release server (`anoma.ly`) the first time it is used; recognition itself runs on the device.
  Some of Darkline's own functions go online when you use them, such as checking a digital signature.
- **Other PDF plugins**: this one takes over opening `.pdf` files, so plugins that extend Obsidian's own
  PDF view (such as PDF++) have no effect on them while it is on.

## Install for testing

Copy `main.js`, `manifest.json` and `styles.css` into `<vault>/.obsidian/plugins/darkline-pdf/` and turn
the plugin on under Community plugins.

## Building

Needs Rust 1.99.1 with the `wasm32-unknown-unknown` target, `wasm-bindgen` 0.2.130 in `tools/bin`, Node and pnpm.

```sh
pnpm install
scripts/setup.sh            # clones Darkline and Rune at the pinned versions and applies patches/
scripts/engine.sh tiny      # Darkline to WebAssembly: about 8 minutes (`fast` for testing: 4)
node scripts/pack.mjs tiny  # everything into dist/
```

- `plugin/`: the plugin. `src/main.js` is the view and the settings, `src/pen-bar.js` and `src/color.js` the
  pen menu, `src/links.js` highlights and notes, `src/buttons.js` the toolbar settings. `src/frame/` runs inside the PDF's frame: `host.js` stands
  in for the network and the file system, `pen.js` draws ink as it is written.
- `web-static/`: the files of Darkline's web release that need no build.
- `patches/`: our changes to Darkline v1.9.3 and to its UI framework Rune, made on the `obsidian` branches of
  the clones in `darkline/` and `rune/` (not in this repository). `scripts/patches.sh` writes them.
- `tests/`: checks against a running Obsidian: `offset.mjs`, `undo.mjs`, `menu.mjs` and `away.mjs` with real stylus and
  finger events on an Android device over adb (`DEV` is its serial), `ui.mjs`, `bar.mjs`, `links.mjs` and `save.mjs` in a desktop test vault. `scripts/check.sh` runs the engine's own.

## Licences

Darkline is by anomalyco, under Apache-2.0 or MIT; Rune is by anomalyco, under MIT; brotli-dec-wasm is
under MIT or Apache-2.0. This plugin is not made or endorsed by anomalyco. See `THIRD-PARTY.md`.
