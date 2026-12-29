# Darkline for Obsidian

An Obsidian plugin that opens PDFs in [Darkline](https://github.com/anomalyco/darkline) (Apache-2.0),
compiled to WebAssembly: reading, annotating, and writing with a pen.

- `plugin/`: the plugin. `src/main.js` is the view and settings; `src/frame/` runs inside the PDF's frame
  (`host.js` stands in for the network and file system, `pen.js` draws ink as it is written).
- `web-static/`: the web files of Darkline's release that need no build.
- `patches/`: our changes to Darkline v1.9.2 and to its UI framework Rune, made on the `obsidian`
  branches of the clones in `darkline/` and `rune/` (not in this repository).
- `scripts/engine.sh fast|small|tiny`: builds the engine (`tiny` is what ships: as fast in use as the others, and the smallest). `scripts/pack.mjs fast|small|tiny`: packs it all into `dist/`.
- `tests/`: checks run against Obsidian on an Android tablet over adb (`offset.mjs`, `undo.mjs`, ...).

Everything the plugin needs is inside `main.js`: it downloads nothing to start. Text recognition
fetches its models from Darkline's release server the first time it is used.
