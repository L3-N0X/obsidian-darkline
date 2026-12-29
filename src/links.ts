// Highlights and notes: writing a link to a highlight, and finding the notes that link to one.
import { type App, FuzzySuggestModal, MarkdownView, Menu, Notice, type TAbstractFile, TFile } from "obsidian";
import type DarklinePlugin from "./main";
import type { Mark, Place } from "./types";

export const QUOTE = "> {{text}}\n>\n> {{link}}\n";

/** `#page=3&annotation=reader-…`. Highlights without a name are found again by their place. */
export function subpath(m: Place): string {
  return `#page=${m.page + 1}&${m.id ? "annotation=" + encodeURIComponent(m.id) : "rect=" + [...(m.rect ?? [])].map((v) => Math.round(v * 10) / 10).join(",")}`;
}

/** What a link's subpath asks to be shown; null when it names no page. */
export function goal(sub?: string): (Place & { rect: number[] | null }) | null {
  const q = new URLSearchParams((sub ?? "").replace(/^#/, "")),
    page = parseInt(q.get("page") ?? "", 10);
  if (!(page > 0)) return null;
  const rect = (q.get("rect") ?? "").split(",").map(Number);
  return {
    page: page - 1,
    id: q.get("annotation") ?? "",
    rect: rect.length === 4 && rect.every(Number.isFinite) ? rect : null,
  };
}

class PickNote extends FuzzySuggestModal<TFile> {
  constructor(
    app: App,
    private done: (note: TFile) => void,
  ) {
    super(app);
    this.setPlaceholder("Add to note…");
  }
  getItems() {
    return this.app.vault.getMarkdownFiles().sort((a, b) => b.stat.mtime - a.stat.mtime);
  }
  getItemText(f: TFile) {
    return f.path.replace(/\.md$/, "");
  }
  onChooseItem(f: TFile) {
    this.done(f);
  }
}

export class Links {
  private app: App;
  /** The note a highlight went to last, or was looked at last. */
  private last: TFile | null = null;

  constructor(private plugin: DarklinePlugin) {
    this.app = plugin.app;
    // The note used last is where a highlight most likely goes.
    const seen = (f?: TAbstractFile | null) => {
      if (f instanceof TFile && f.extension === "md") this.last = f;
    };
    plugin.registerEvent(this.app.workspace.on("file-open", seen));
    this.app.workspace.onLayoutReady(() =>
      seen(
        this.app.workspace
          .getLastOpenFiles()
          .map((p) => this.app.vault.getAbstractFileByPath(p))
          .find((f) => f instanceof TFile && f.extension === "md"),
      ),
    );
  }
  private link(pdf: TFile, m: Mark, from = "") {
    return this.app.fileManager.generateMarkdownLink(
      pdf,
      from,
      subpath(m),
      `${pdf.basename}, p. ${m.page + 1}`,
    );
  }
  private quote(pdf: TFile, m: Mark, from: string) {
    const text = m.text.replace(/\s+/g, " ").trim(),
      values: Record<string, string | number> = {
        text,
        link: this.link(pdf, m, from),
        page: m.page + 1,
        file: pdf.basename,
        color: m.color,
      };
    return (this.plugin.settings.quote || QUOTE).replace(/\{\{(\w+)\}\}/g, (all, k: string) =>
      String(values[k] ?? all),
    );
  }
  async copy(pdf: TFile, m: Mark) {
    await navigator.clipboard.writeText(this.quote(pdf, m, ""));
    new Notice("Link copied");
  }

  /** At the cursor where the note is open for editing, else at its end. */
  async add(note: TFile, pdf: TFile, m: Mark) {
    const text = this.quote(pdf, m, note.path),
      view = this.app.workspace
        .getLeavesOfType("markdown")
        .map((l) => l.view)
        .find(
          (v): v is MarkdownView => v instanceof MarkdownView && v.file === note && v.getMode() === "source",
        );
    if (view) {
      const e = view.editor,
        at = e.getCursor("to"),
        line = e.getLine(at.line),
        put = (line.trim() ? "\n\n" : "") + text + "\n";
      const pos = { line: at.line, ch: line.length };
      e.replaceRange(put, pos);
      e.setCursor(e.offsetToPos(e.posToOffset(pos) + put.length));
    } else await this.app.vault.process(note, (s) => s.replace(/\n*$/, s.trim() ? "\n\n" : "") + text);
    this.last = note;
    new Notice(`Added to ${note.basename}`);
  }

  /** The notes that link to this highlight, with the line each does so on. */
  private notes(pdf: TFile, m: Mark) {
    const { metadataCache: c, vault } = this.app,
      want = goal(subpath(m))!,
      out: { note: TFile; line: number }[] = [];
    for (const [path, to] of Object.entries(c.resolvedLinks)) {
      if (!to[pdf.path]) continue;
      const note = vault.getFileByPath(path),
        k = note && c.getFileCache(note);
      if (!k) continue;
      const hit = [...(k.links ?? []), ...(k.embeds ?? [])].find((l) => {
        const [target, ...sub] = l.link.split("#"),
          g = goal(sub.join("#"));
        return (
          g &&
          (want.id
            ? g.id === want.id
            : g.rect &&
              !g.id &&
              g.page === want.page &&
              g.rect.every((v, i) => Math.abs(v - (want.rect?.[i] ?? NaN)) < 1.5)) &&
          c.getFirstLinkpathDest(decodeURI(target), path) === pdf
        );
      });
      if (hit) out.push({ note, line: hit.position.start.line });
    }
    return out;
  }

  /** `remove` deletes the highlight; null offers no such thing. */
  menu(pdf: TFile, m: Mark, at: { x: number; y: number }, remove: (() => void) | null) {
    const menu = new Menu(),
      last =
        this.last && this.app.vault.getAbstractFileByPath(this.last.path) === this.last ? this.last : null,
      notes = this.notes(pdf, m);
    for (const { note, line } of notes)
      menu.addItem((i) =>
        i
          .setTitle(`Open ${note.basename}`)
          .setIcon("file-text")
          .onClick(() => void this.app.workspace.getLeaf("tab").openFile(note, { eState: { line } })),
      );
    if (notes.length) menu.addSeparator();
    if (last)
      menu.addItem((i) =>
        i
          .setTitle(`Add to ${last.basename}`)
          .setIcon("file-plus-2")
          .onClick(() => this.add(last, pdf, m)),
      );
    menu.addItem((i) =>
      i
        .setTitle("Add to another note…")
        .setIcon("search")
        .onClick(() => new PickNote(this.app, (f) => void this.add(f, pdf, m)).open()),
    );
    menu.addItem((i) =>
      i
        .setTitle("Copy link")
        .setIcon("link")
        .onClick(() => this.copy(pdf, m)),
    );
    if (remove) {
      menu.addSeparator();
      menu.addItem((i) => i.setTitle("Delete highlight").setIcon("trash-2").setWarning(true).onClick(remove));
    }
    menu.showAtPosition(at);
  }
}
