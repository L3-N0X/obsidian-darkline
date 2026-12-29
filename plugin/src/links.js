// Highlights and notes: writing a link to a highlight, and finding the notes that link to one.
import { FuzzySuggestModal, MarkdownView, Menu, Notice, TFile } from "obsidian";

export const QUOTE = "> {{text}}\n>\n> {{link}}\n";

/** `#page=3&annotation=reader-…`. Highlights without a name are found again by their place. */
export function subpath(m) { return `#page=${m.page + 1}&${m.id ? "annotation=" + encodeURIComponent(m.id) : "rect=" + [...m.rect].map((v) => Math.round(v * 10) / 10).join(",")}`; }

/** What a link's subpath asks to be shown; null when it names no page. */
export function goal(sub) {
  const q = new URLSearchParams((sub ?? "").replace(/^#/, "")), page = parseInt(q.get("page"), 10); if (!(page > 0)) return null;
  const rect = (q.get("rect") ?? "").split(",").map(Number); return { page: page - 1, id: q.get("annotation") ?? "", rect: rect.length === 4 && rect.every(Number.isFinite) ? rect : null };
}

class PickNote extends FuzzySuggestModal {
  constructor(app, done) { super(app); this.done = done; this.setPlaceholder("Add to note…"); }
  getItems() { return this.app.vault.getMarkdownFiles().sort((a, b) => b.stat.mtime - a.stat.mtime); }
  getItemText(f) { return f.path.replace(/\.md$/, ""); }
  onChooseItem(f) { this.done(f); }
}

export class Links {
  constructor(plugin) {
    Object.assign(this, { plugin, app: plugin.app, last: null });
    // The note used last is where a highlight most likely goes.
    const seen = (f) => { if (f instanceof TFile && f.extension === "md") this.last = f; };
    plugin.registerEvent(this.app.workspace.on("file-open", seen)); this.app.workspace.onLayoutReady(() => seen(this.app.workspace.getLastOpenFiles().map((p) => this.app.vault.getAbstractFileByPath(p)).find((f) => f?.extension === "md")));
  }
  link(pdf, m, from = "") { return this.app.fileManager.generateMarkdownLink(pdf, from, subpath(m), `${pdf.basename}, p. ${m.page + 1}`); }
  quote(pdf, m, from) {
    const text = m.text.replace(/\s+/g, " ").trim(), values = { text, link: this.link(pdf, m, from), page: m.page + 1, file: pdf.basename, color: m.color };
    return (this.plugin.settings.quote || QUOTE).replace(/\{\{(\w+)\}\}/g, (all, k) => values[k] ?? all);
  }
  async copy(pdf, m) { await navigator.clipboard.writeText(this.quote(pdf, m, "")); new Notice("Link copied"); }

  /** At the cursor where the note is open for editing, else at its end. */
  async add(note, pdf, m) {
    const text = this.quote(pdf, m, note.path), view = this.app.workspace.getLeavesOfType("markdown").map((l) => l.view).find((v) => v instanceof MarkdownView && v.file === note && v.getMode() === "source");
    if (view) { const e = view.editor, at = e.getCursor("to"), line = e.getLine(at.line), put = (line.trim() ? "\n\n" : "") + text + "\n"; const pos = { line: at.line, ch: line.length }; e.replaceRange(put, pos); e.setCursor(e.offsetToPos(e.posToOffset(pos) + put.length)); }
    else await this.app.vault.process(note, (s) => s.replace(/\n*$/, s.trim() ? "\n\n" : "") + text);
    this.last = note; new Notice(`Added to ${note.basename}`);
  }

  /** The notes that link to this highlight, with the line each does so on. */
  notes(pdf, m) {
    const { metadataCache: c, vault } = this.app, want = goal(subpath(m)), out = [];
    for (const [path, to] of Object.entries(c.resolvedLinks)) {
      if (!to[pdf.path]) continue; const note = vault.getAbstractFileByPath(path), k = note instanceof TFile && c.getFileCache(note); if (!k) continue;
      const hit = [...(k.links ?? []), ...(k.embeds ?? [])].find((l) => { const [target, ...sub] = l.link.split("#"), g = goal(sub.join("#")); return g && (want.id ? g.id === want.id : g.rect && !g.id && g.page === want.page && g.rect.every((v, i) => Math.abs(v - want.rect[i]) < 1.5)) && c.getFirstLinkpathDest(decodeURI(target), path) === pdf; });
      if (hit) out.push({ note, line: hit.position.start.line });
    }
    return out;
  }

  menu(pdf, m, at, remove) {
    const menu = new Menu(), last = this.last && this.app.vault.getAbstractFileByPath(this.last.path) === this.last ? this.last : null, notes = this.notes(pdf, m);
    for (const { note, line } of notes) menu.addItem((i) => i.setTitle(`Open ${note.basename}`).setIcon("file-text").onClick(() => this.app.workspace.getLeaf("tab").openFile(note, { eState: { line } })));
    if (notes.length) menu.addSeparator();
    if (last) menu.addItem((i) => i.setTitle(`Add to ${last.basename}`).setIcon("file-plus-2").onClick(() => this.add(last, pdf, m)));
    menu.addItem((i) => i.setTitle("Add to another note…").setIcon("search").onClick(() => new PickNote(this.app, (f) => this.add(f, pdf, m)).open()));
    menu.addItem((i) => i.setTitle("Copy link").setIcon("link").onClick(() => this.copy(pdf, m)));
    if (remove) { menu.addSeparator(); menu.addItem((i) => i.setTitle("Delete highlight").setIcon("trash-2").setWarning(true).onClick(remove)); }
    menu.showAtPosition(at);
  }
}
