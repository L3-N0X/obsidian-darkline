<img src=".github/assets/banner.png" alt="Darkline for Obsidian: the full PDF editor inside your vault" width="100%">

<p align="center">
  <a href="https://github.com/L3-N0X/obsidian-darkline/releases/latest"><img alt="Download the latest release" src="https://img.shields.io/badge/download-latest%20release-a27ded?style=for-the-badge&labelColor=16121f&logo=github&logoColor=white"></a>
  <img alt="Obsidian 1.13 or newer" src="https://img.shields.io/badge/obsidian-1.13%2B-a27ded?style=for-the-badge&labelColor=16121f&logo=obsidian&logoColor=white">
  <img alt="Desktop and mobile" src="https://img.shields.io/badge/runs%20on-desktop%20%C2%B7%20mobile-a27ded?style=for-the-badge&labelColor=16121f">
  <a href="https://github.com/anomalyco/darkline"><img alt="Powered by Darkline, written in Rust" src="https://img.shields.io/badge/engine-darkline%20%C2%B7%20rust-a27ded?style=for-the-badge&labelColor=16121f&logo=rust&logoColor=white"></a>
</p>

<p align="center">
  <a href="#install"><b>Install</b></a> ·
  <a href="#what-it-does"><b>Features</b></a> ·
  <a href="#good-to-know"><b>Good to know</b></a> ·
  <a href="#development"><b>Development</b></a> ·
  <a href="https://github.com/L3-N0X/obsidian-darkline/releases"><b>Releases</b></a>
</p>

---

**Open a PDF in Obsidian and edit it right there.** Write on it with a pen, highlight it, change its text, recognise a scan, sort its pages or fill in a form. Everything is saved into the PDF itself, so any other PDF app shows it too, and every highlight can link to your notes.

It works on desktop and mobile, without an account and without uploading your files. The engine is [Darkline](https://github.com/anomalyco/darkline), an open source PDF editor written in Rust, which runs inside Obsidian as WebAssembly.

<img src=".github/assets/pen.webp" alt="Solving an exercise by hand in a PDF on a tablet: blue handwriting, a sketch, then a red circle around the result" width="100%">

<p align="center"><sub>In real time on an Android tablet. The strokes are played back, the speed is the plugin's.</sub></p>

> [!IMPORTANT]
> This is an early version. Keep a copy of PDFs that matter, and please [report](https://github.com/L3-N0X/obsidian-darkline/issues) what goes wrong.

## Why this plugin?

Obsidian shows PDFs, but it can't change them. There are good plugins for single jobs: one links quotes, one draws, one merges files. Some keep your drawings in a file of their own, where no other app finds them. And for the rest you still leave Obsidian and open a real PDF editor.

This plugin brings that editor into your vault, as one tool:

<table>
  <tr>
    <td width="33%" valign="top">
      <h3>✍️ A pen that keeps up</h3>
      <p>Ink appears as the pen moves and follows its pressure. The palm is ignored, fingers scroll.</p>
    </td>
    <td width="33%" valign="top">
      <h3>💾 Saved by itself</h3>
      <p>A second after you stop, your changes are in the PDF, as normal annotations. No export, no extra files.</p>
    </td>
    <td width="33%" valign="top">
      <h3>🔗 Part of your notes</h3>
      <p>Send a highlight to a note as a quote with a link. The link leads back to the exact spot.</p>
    </td>
  </tr>
  <tr>
    <td width="33%" valign="top">
      <h3>📝 Real editing</h3>
      <p>Change the text that is already on the page, redact for good, sign, stamp and fill in forms.</p>
    </td>
    <td width="33%" valign="top">
      <h3>🧰 A full toolbox</h3>
      <p>Merge, split, crop, compress, encrypt, and export to Markdown, Word or Excel.</p>
    </td>
    <td width="33%" valign="top">
      <h3>🔒 On your device</h3>
      <p>Reading, editing and text recognition all happen locally. Your PDFs are never uploaded.</p>
    </td>
  </tr>
</table>

## What it does

### Link highlights to your notes

Select text, choose **Link to note**, and the quote is in your note. Click its link to jump back to the highlight.

<img src=".github/assets/link.webp" alt="Selecting a sentence in a PDF, adding it to the note beside it as a quote, scrolling on and jumping back with the link" width="100%">

<details>
<summary><b>More about notes and links</b></summary>

<br>

- Add a quote to the note you have open, to another one, or copy only the link.
- On phones and tablets, tap a highlight to see the notes that link to it.
- Choose what is added in _Settings → Quotes in notes_, with `{{text}}`, `{{link}}`, `{{page}}`, `{{file}}` and `{{color}}`.
- With the PDF beside your note, pin the note's tab. Its links then open in the PDF next to it instead of replacing the note.

</details>

### Edit the text that is already there

Double-click a paragraph and type. The lines wrap again as you go.

<img src=".github/assets/edit.webp" alt="Changing the end of a sentence in a PDF by typing into it" width="100%">

<details>
<summary><b>Everything you can put on a page</b></summary>

<br>

|                              |                                                          |
| ---------------------------- | -------------------------------------------------------- |
| **Pen, highlighter, eraser** | Pressure, and a colour and thickness for each tool.      |
| **Shapes**                   | Lines, arrows, rectangles and ellipses.                  |
| **Text markup**              | Highlight, underline and strike through.                 |
| **Notes and text boxes**     | Comments, and text anywhere on the page.                 |
| **Text and images**          | Change, move or delete what the PDF came with.           |
| **Forms**                    | Fill in fields and tick boxes.                           |
| **Signatures and stamps**    | Draw or type your signature, or use a picture of it.     |
| **Redaction**                | Removes the text underneath instead of only covering it. |

A PDF often contains only the letters it uses. If you type one that is missing, the editor tells you and leaves the text as it was.

</details>

<details>
<summary><b>The pen menu</b></summary>

<br>

- **Draw** opens it on every device, with the same colours, thicknesses and shapes.
- Pin the colours and thicknesses you use. To change or remove one, press long on it or right-click it.
- The colour picker mixes in HSV or OKLCH and takes pasted colours: `#e03131`, `rgb(…)`, `oklch(…)` or names.
- Undo and redo are right beside the colours.

</details>

### Start with an empty page

You don't need a PDF to write one. **New handwritten note** makes it, on the paper you choose.

<details>
<summary><b>Paper, pages and your own templates</b></summary>

<br>

- Find it in the ribbon on the left, in the command palette and in a folder's menu.
- Choose blank paper, squares, dots, lines, a coordinate system or music staves, with the spacing and size you like. Your last choice is remembered.
- **New page like this one** adds a page of the same paper after the one you are on, without what you wrote there. It is in the pen menu, above the PDF, in the command palette and under **All tools** on phones and tablets. It works in every PDF you can edit.
- For paper of your own, such as planners, daily pages, forms or sheet music, put PDFs into a folder and choose it under _Settings → Darkline PDF → Your own paper_. Each note starts as a copy, and the template stays as it is.

</details>

### Use a full PDF toolbox

On the desktop, **⋯ → All tools** has more than 40 of them. Phones and tablets have their own **All tools** with the ones you need most.

<img src=".github/assets/tools.png" alt="The list of all tools, in four groups: organize, optimize and protect, convert and export, inspect" width="100%">

<details>
<summary><b>What is in the toolbox</b></summary>

<br>

|               |                                                                                                              |
| ------------- | ------------------------------------------------------------------------------------------------------------ |
| **Organise**  | Merge, split, extract, insert, replace, reverse and crop pages. Page numbers, headers and footers, booklets. |
| **Protect**   | Encrypt with a password, restrict permissions, redact, remove metadata, add a watermark.                     |
| **Shrink**    | Reduce the file size, and see what takes up the space.                                                       |
| **Export**    | Markdown, Word, Excel, plain text, images and PDF/A.                                                         |
| **Recognise** | Make scans searchable and selectable, on your device.                                                        |
| **Inspect**   | Fonts, attachments, hidden text, security and accessibility.                                                 |

Exports and copies become new files beside the PDF.

</details>

### Read and write on the go

Phones and tablets have a layout of their own, with large buttons, and a reading mode that fits the text to the screen.

<img src=".github/assets/phones.webp" alt="The phone layout: a page with its toolbar, handwriting with the pen menu, and reading mode" width="100%">

<details>
<summary><b>What is different on mobile</b></summary>

<br>

- Marking up, writing, shapes, editing text, redacting, signing, arranging pages, exporting and text recognition are all there.
- **All tools** merges, splits, crops, numbers, watermarks, protects and more, with files from the vault or from the device. Measuring, comparing two PDFs, replacing pages, signing with a certificate and looking into fonts and accessibility are only on the desktop.
- Draw with a pen or a finger. Once a pen has touched the page, fingers only scroll and zoom.
- Under _Settings → Darkline PDF → Toolbar on phones and tablets_, choose which buttons are shown and drag them into order. The rest stays under **⋯** and **Add**. (On the desktop, right-click the toolbar and choose _Customize toolbar_.)
- On a tablet the toolbar can float at the left or right instead, so the page gets the full height: _Settings → Toolbar position on tablets_.
- _Page quality_ in the settings lets you choose between smoother scrolling and sharper pages.

</details>

### Feel at home in Obsidian

Everything is under _Settings → Darkline PDF_, and Obsidian's settings search finds it.

<details>
<summary><b>What follows Obsidian, and what you can set</b></summary>

<br>

- **Light and dark**: the editor follows Obsidian's theme. With _Page colours → Dark when Obsidian is dark_ the pages do, too. Sepia, sage and colours of your own are there as well, and none of them changes the PDF.
- **Language**: the editor speaks Obsidian's language where it has it (English and German), unless you choose one inside it.
- **Either viewer**: a PDF's menu and the commands _Open in Obsidian's PDF viewer_ and _Open in Darkline_ switch between the two. To have clicks open Obsidian's viewer, turn off _Open PDFs in Darkline_.
- **Text recognition** of scans starts by itself. Turn that off to start it only when you want it.
- **In the vault**: all settings are kept in the plugin's folder. When they arrive from another device, they apply at once.

</details>

## Install

In Obsidian, open _Settings → Community plugins → Browse_, search for **Darkline PDF**, install it and turn it on.

<details>
<summary><b>Install it by hand</b></summary>

<br>

1. Download `main.js`, `manifest.json` and `styles.css` from the [latest release](https://github.com/L3-N0X/obsidian-darkline/releases/latest).
2. Put them into `<your vault>/.obsidian/plugins/darkline-pdf/`.
3. Restart Obsidian and turn on **Darkline PDF** under _Settings → Community plugins_.

</details>

PDFs now open in Darkline. Turn the plugin off to get Obsidian's own viewer back; your annotations stay in the files.

## Good to know

<details>
<summary><b>How is my work saved?</b></summary>

<br>

Into the PDF itself, a second after you stop. If the file was changed elsewhere in the meantime, for example by sync, your version goes to a copy named "… (my changes).pdf", so neither is lost.

On the desktop, signed PDFs and ones with redactions are not saved by themselves: press <kbd>Ctrl</kbd>+<kbd>S</kbd>.

</details>

<details>
<summary><b>Does it go online?</b></summary>

<br>

Not to open, read or edit PDFs, and it sends no usage data. Signing and checking signatures work offline, too. It goes online for this only:

- **Text recognition** downloads its models from Darkline's server, `anoma.ly`, the first time it is used. It then runs on your device. As it starts by itself on scans, you can turn that off in the settings.
- **Links in a PDF** open in your browser when you click them.
- **Forms with a send button** can send what you filled in to the address in the PDF. The desktop layout shows you the
  address and the fields, and asks first.

</details>

<details>
<summary><b>What does it use in Obsidian, and why?</b></summary>

<br>

Obsidian's directory lists what a plugin has access to. This is what it is for:

- **The list of files in your vault** is there to choose from: the notes a quote can go to, the PDFs and pictures for
  tools that take a second file, and the PDFs in the folder of your own paper. The plugin opens only the one you choose.
- **The clipboard** is written to when you copy: a link to a highlight, or text and pictures in the editor. It is read
  only when you paste.
- **WebAssembly** is the editor itself: Darkline, its text recognition and its signing are written in Rust and compiled
  to three WASM files inside `main.js`; a small fourth one, brotli-dec-wasm, unpacks them. This repository's CI builds
  the three from the versions in `scripts/versions.sh` with the changes in `patches/`. Each release is signed as built
  there, and [can be made again](#development) byte for byte.
- **Web addresses in these files** are mostly names of file formats (`schemas.openxmlformats.org`, `ns.adobe.com`,
  `w3.org`), licences of fonts, and Darkline's own pages, which only open when you click them. The one that is
  contacted is `anoma.ly`, for text recognition as above. There are no time stamp servers for signing.

</details>

<details>
<summary><b>Why is it 16 MB?</b></summary>

<br>

The whole editor is inside `main.js`, because Obsidian plugins may not download their parts. The first PDF after starting Obsidian takes a moment longer to open while the engine is unpacked.

With **Obsidian Sync**, the Standard plan syncs files up to 5 MB, so install the plugin on each device by hand. The Plus plan syncs up to 200 MB a file.

</details>

<details>
<summary><b>Does it work with other PDF plugins?</b></summary>

<br>

This plugin takes over opening `.pdf` files. Plugins that extend Obsidian's own PDF viewer, such as PDF++, work in that viewer only: open a PDF there from its menu, or turn off _Open PDFs in Darkline_ in the settings.

</details>

<details>
<summary><b>What has been tested?</b></summary>

<br>

Linux, and Android on a tablet with a pen and on a phone. It should also run on Windows, macOS, iPhone and iPad, but nobody has tried it there yet, and signing with a certificate and text recognition on mobile are untested too. Reports are welcome.

</details>

## Development

[CONTRIBUTING.md](CONTRIBUTING.md) says how to report a bug or send a change.

<details>
<summary><b>Set up, build and test</b></summary>

<br>

Needs [just](https://just.systems), Node 24, pnpm and rustup.

```sh
just setup    # once: packages, Darkline and Rune with our patches, the Rust tools
just dev      # opens the test vault and rebuilds at every change
```

`just` lists everything else. The test vault is `dev-vault/`, in an Obsidian of its own: its settings, plugins and
windows are apart from the ones you use. The plugin in it is linked to `dist/`, so a saved change is there a moment
later. The first `just dev` builds the engine, which takes a few minutes; after that only changes to the engine do.
When a pull brings new patches, `just dev` and `just engine` apply them to `darkline/` and `rune/` and build again. They
stop if you have changes there that were made on older patches.

| To…                                                           |                                                    |
| ------------------------------------------------------------- | -------------------------------------------------- |
| check what CI checks, in seconds (also runs before each push) | `just check`, `just fix`                           |
| test the built plugin in hidden Obsidians, half a minute      | `just test-app`                                    |
| change Darkline itself: edit `darkline/` or `rune/`, then     | `just check-engine`, `just engine`, `just patches` |
| try it on an Android device (`.env.example`)                  | `just device`                                      |
| build what is released                                        | `just engine tiny`, `just build`                   |
| make a released `main.js` again, without Rust                 | `pnpm install`, `pnpm run build` at its tag        |
| release                                                       | `just release patch`                               |

**CI** checks formatting, lint, the rules of Obsidian's review, types, unit tests, that the code bundles and that the
patches apply. The engine is built only on `main`, and only when something it is made from changed. `just release` opens
a pull request with a new version; once that is merged and built, CI publishes it as a GitHub release, with a signed
proof that the files were built there (`gh attestation verify main.js -R L3-N0X/obsidian-darkline`).

A new engine gets a pre-release of its own, `engine-…`. `pnpm run build` takes it from there where Rust is missing, as
Obsidian's review does when it builds the plugin again.

**A new version of Darkline**: change `scripts/versions.sh` (Rune's revision is the one in Darkline's `Cargo.toml`,
unless a comment there says otherwise), merge our patches onto it in `darkline/` and `rune/`, then `just patches force`,
`just check-engine`, `just engine tiny`, `just build` and `just test-app`.

Where things are:

- `src/`: the plugin. `main.ts` starts it, `view.ts` is an open PDF, `leaving.ts` lets a closed one save its last
  edit, `types.ts` says what it shares with the PDF's frame. `pen-bar.ts` and `color.ts` are the pen menu,
  `links.ts` highlights and notes, `buttons.ts` the toolbar's buttons, `settings.ts` the page in Obsidian's
  settings, `paper.ts` draws ruled paper and `new-note.ts` asks which, `darkline.ts` Darkline's own settings, `viewer.ts`
  which viewer opens a PDF. `src/frame/` runs inside the frame: `host.ts` stands in for the network and the file
  system, `pen.ts` draws ink as it is written.
- `patches/`: our changes to Darkline and to its UI framework Rune, at the versions in `scripts/versions.sh`. Their
  clones, `darkline/` and `rune/`, are not in this repository: only what `just patches` writes is.
- `tests/unit/`: run by `just check`. `tests/desktop/`: run by `just test-app`. `tests/device/`: with real stylus and
  finger events on an Android device over adb, by hand; each file says what it needs.
- `.github/assets/`: the pictures in this file. `render.sh` makes the header.

</details>

## Licences

This plugin is under the [MIT licence](LICENSE).

Darkline is by anomalyco, under Apache-2.0 or MIT; Rune is by anomalyco, under MIT; brotli-dec-wasm is
under MIT or Apache-2.0. See [THIRD-PARTY.md](THIRD-PARTY.md). This plugin is not made or endorsed by anomalyco.
