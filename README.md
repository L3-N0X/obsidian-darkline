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
- **Highlights and notes**: select text and choose _Link to note_ to highlight it and add the quote with a
  link to a note. The link leads back to that highlight, and tapping the highlight lists the notes that
  link to it. What is added to the note can be changed in the settings.
- **Toolbar**: on phones and tablets the plugin's settings choose which buttons are shown and in what order; the
  rest stays under ⋯ and _Add_. On the desktop, right-click the toolbar and choose _Customize toolbar_.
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

## Install

Take `main.js`, `manifest.json` and `styles.css` from the latest release, put them into
`<vault>/.obsidian/plugins/darkline-pdf/` and turn the plugin on under Community plugins.

## Development

Needs [just](https://just.systems), Node 24, pnpm and rustup.

```sh
just setup    # once: packages, Darkline and Rune with our patches, the Rust tools
just dev      # opens the test vault and rebuilds at every change
```

`just` lists everything else. The test vault is `dev-vault/`, in an Obsidian of its own: its settings, plugins and
windows are apart from the ones you use. The plugin in it is linked to `dist/`, so a saved change is there a moment
later. The first `just dev` builds the engine, which takes a few minutes; after that only changes to the engine do.

| To…                                                           |                                                    |
| ------------------------------------------------------------- | -------------------------------------------------- |
| check what CI checks, in seconds (also runs before each push) | `just check`, `just fix`                           |
| test the built plugin in hidden Obsidians, half a minute      | `just test-app`                                    |
| change Darkline itself: edit `darkline/` or `rune/`, then     | `just check-engine`, `just engine`, `just patches` |
| try it on an Android device (`.env.example`)                  | `just device`                                      |
| build what is released                                        | `just engine tiny`, `just build`                   |
| release                                                       | `just release patch`                               |

**CI** checks formatting, lint, types, unit tests, that the code bundles and that the patches apply. The engine is
built only on `main`, and only when something it is made from changed. `just release` opens a pull request
with a new version; once that is merged and built, CI publishes it as a GitHub release.

Where things are:

- `src/`: the plugin. `main.ts` starts it, `view.ts` is an open PDF, `types.ts` says what it shares with the PDF's
  frame. `pen-bar.ts` and `color.ts` are the pen menu, `links.ts` highlights and notes, `buttons.ts` the toolbar
  settings. `src/frame/` runs inside the frame: `host.ts` stands in for the network and the file system, `pen.ts`
  draws ink as it is written.
- `web-static/`: the files of Darkline's web release that need no build.
- `patches/`: our changes to Darkline and to its UI framework Rune, at the versions in `scripts/versions.sh`. Their
  clones, `darkline/` and `rune/`, are not in this repository: only what `just patches` writes is.
- `tests/unit/`: run by `just check`. `tests/desktop/`: run by `just test-app`. `tests/device/`: with real stylus and
  finger events on an Android device over adb, by hand; each file says what it needs.

## Licences

Darkline is by anomalyco, under Apache-2.0 or MIT; Rune is by anomalyco, under MIT; brotli-dec-wasm is
under MIT or Apache-2.0. This plugin is not made or endorsed by anomalyco. See `THIRD-PARTY.md`.
