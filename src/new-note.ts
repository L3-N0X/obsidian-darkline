// A new PDF to write in: on paper made here (paper.ts), or a copy of one of the vault's own templates.
import { type App, Modal, Notice, normalizePath, Setting, type TFile, TFolder } from "obsidian";
import type DarklinePlugin from "./main";
import { clean, fits, type Paper, pdf, ruling, STYLES, type Style, sized, sizes } from "./paper";
import { VIEW } from "./view";

const NAME = "New handwritten note";
const ICON = "notebook-pen";

export function offerNotes(plugin: DarklinePlugin): void {
  const ask = (folder?: TFolder) => new NewNote(plugin, folder).open();
  plugin.addRibbonIcon(ICON, NAME, () => ask());
  plugin.addCommand({ id: "new-note", name: NAME, icon: ICON, callback: () => ask() });
  plugin.registerEvent(
    plugin.app.workspace.on("file-menu", (menu, file) => {
      if (!(file instanceof TFolder)) return;
      menu.addItem((i) =>
        i
          .setTitle(NAME)
          .setIcon(ICON)
          .setSection("action-primary")
          .onClick(() => ask(file)),
      );
    }),
  );
}

/** The PDFs in the folder of templates, and in the ones inside it. */
export function templates(app: App, folder: string): TFile[] {
  const path = normalizePath(folder);
  if (!folder.trim() || path === "/") return [];
  return app.vault
    .getFiles()
    .filter((f) => f.extension.toLowerCase() === "pdf" && f.path.startsWith(path + "/"))
    .sort((a, b) => a.path.localeCompare(b.path, undefined, { numeric: true }));
}

class NewNote extends Modal {
  private paper: Paper;
  /** The template's path; empty for paper made here. */
  private template: string;
  private title = window.moment().format("YYYY-MM-DD");
  private making = false;

  constructor(
    private plugin: DarklinePlugin,
    private folder?: TFolder,
  ) {
    super(plugin.app);
    this.paper = { ...plugin.settings.paper };
    this.template = plugin.settings.template;
  }

  onOpen() {
    const { contentEl: el, paper } = this;
    this.setTitle(NAME);
    el.addClass("dl-new");
    const own = templates(this.app, this.plugin.settings.templates);
    if (!own.some((f) => f.path === this.template)) this.template = "";
    const preview = createDiv({ cls: "dl-sheet", attr: { "aria-hidden": "true" } });
    const rows = createDiv();

    new Setting(el).setName("Name").addText((t) => {
      t.setValue(this.title).onChange((v) => {
        this.title = v;
      });
      t.inputEl.addEventListener("keydown", (e) => {
        if (e.key === "Enter" && !e.isComposing) void this.make();
      });
    });
    new Setting(el).setName("Paper").addDropdown((d) => {
      // Before a template's path stands what no style is called.
      for (const [id, { name }] of Object.entries(STYLES)) d.addOption(id, name);
      if (own.length) {
        const group = d.selectEl.createEl("optgroup", { attr: { label: "Your own" } });
        for (const f of own) group.createEl("option", { value: `/${f.path}`, text: f.basename });
      }
      d.setValue(this.template ? `/${this.template}` : paper.style).onChange((v) => {
        this.template = v.startsWith("/") ? v.slice(1) : "";
        if (!this.template) {
          paper.style = v as Style;
          paper.gap = STYLES[paper.style].gap;
        }
        draw();
      });
    });
    const show = () => {
      preview.toggle(!this.template);
      if (!this.template) sheet(preview, paper);
    };
    const draw = () => {
      rows.empty();
      show();
      if (this.template) return;
      const { what } = STYLES[paper.style];
      if (what)
        new Setting(rows).setName(`${what} (mm)`).addText((t) => {
          t.setValue(String(paper.gap)).onChange((v) => {
            const gap = parseFloat(v.replace(",", "."));
            const good = fits(paper.style, gap);
            t.inputEl.setAttr("aria-invalid", String(!good));
            if (!good) return;
            paper.gap = gap;
            show();
          });
          t.inputEl.inputMode = "decimal";
        });
      new Setting(rows).setName("Size").addDropdown((d) =>
        d
          .addOptions(sizes)
          .setValue(paper.size)
          .onChange((v) => {
            paper.size = v;
            show();
          }),
      );
      new Setting(rows).setName("Landscape").addToggle((t) =>
        t.setValue(paper.wide).onChange((v) => {
          paper.wide = v;
          show();
        }),
      );
    };
    draw();
    el.append(rows, preview);
    if (!own.length)
      el.createEl("p", {
        cls: "setting-item-description",
        text: "For paper of your own, such as planners or forms, choose a folder with PDFs under Settings → Darkline PDF → Your own paper.",
      });
    new Setting(el)
      .addButton((b) => b.setButtonText("Cancel").onClick(() => this.close()))
      .addButton((b) =>
        b
          .setButtonText("Create")
          .setCta()
          .onClick(() => this.make()),
      );
  }
  onClose() {
    this.contentEl.empty();
  }

  private async make() {
    if (this.making) return;
    this.making = true;
    try {
      const file = await this.write();
      this.close();
      // In Darkline also where Obsidian's viewer opens PDFs: that one can't write.
      await this.app.workspace
        .getLeaf(false)
        .setViewState({ type: VIEW, state: { file: file.path }, active: true });
      const { settings } = this.plugin;
      settings.paper = this.paper;
      settings.template = this.template;
      await this.plugin.save();
    } catch (e) {
      console.error(e);
      new Notice(`The note could not be made: ${(e as Error).message}`);
    } finally {
      this.making = false;
    }
  }

  private async write(): Promise<TFile> {
    const { vault, fileManager, workspace } = this.app;
    const name = clean(this.title) || "Untitled";
    const near = workspace.getActiveFile()?.path ?? "";
    const folder = this.folder ?? fileManager.getNewFileParent(near);
    let bytes: ArrayBuffer;
    if (this.template) {
      const from = vault.getFileByPath(this.template);
      if (!from) throw new Error(`${this.template} is gone.`);
      bytes = await vault.readBinary(from);
    } else bytes = pdf(this.paper);
    const at = (n: number) => normalizePath(`${folder.path}/${name}${n ? ` ${n}` : ""}.pdf`);
    let n = 0;
    while (await vault.adapter.exists(at(n))) n++;
    return vault.createBinary(at(n), bytes);
  }
}

/** Draws `paper` into `el`. */
function sheet(el: HTMLElement, paper: Paper) {
  const [w, h] = sized(paper.size, paper.wide);
  el.empty();
  const svg = el.createSvg("svg", { attr: { viewBox: `0 0 ${w} ${h}` } });
  for (const { grey, width, dots, lines } of ruling(paper))
    svg.createSvg("path", {
      attr: {
        d: lines.map(([x0, y0, x1, y1]) => `M${x0} ${y0}L${x1 + (dots ? width / 2 : 0)} ${y1}`).join(""),
        stroke: `rgb(${Array(3)
          .fill(Math.round(grey * 255))
          .join()})`,
        // So small, thin lines would hardly be seen.
        "stroke-width": width * 1.6,
        "stroke-linecap": "round",
        ...(dots ? { "stroke-dasharray": `0 ${dots}` } : {}),
      },
    });
}
