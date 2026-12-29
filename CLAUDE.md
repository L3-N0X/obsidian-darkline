# Working on this project

Read "Development" in README.md first. `just check` before every commit; `just test-app` after changes to `src/`
that can be seen, with a build in `dist/`.

- `darkline/` and `rune/` are patched clones, ignored by git. After editing them run `just patches`, or the change is
  not in the repository.
- `Host` in `src/types.ts` is also used by the Rust side (`embed.rs` in Darkline). Change both together.
- Everything has to be inside `main.js`: Obsidian doesn't allow plugins to download their parts.
- `src/frame/` runs in the PDF's frame, before Darkline: no Obsidian there, and its own window and document.
- Pen changes need real events from a device (`adb shell input stylus`): made-up ones miss Chromium's quirks.
- Never build or test in a vault that isn't `dev-vault/`, `build/obsidian/` or the device's test vault.
- `main` only takes pull requests. Never push to it, also where the account could.
