import { Plugin, FileView, Notice, PluginSettingTab, Setting } from "obsidian";
import { engine } from "./engine.js";
import HOST from "./frame/host.js";
import PEN from "./frame/pen.js";
import { buttons, buttonSettings } from "./buttons.js";
import { goal, Links, QUOTE } from "./links.js";
import { PenBar } from "./pen-bar.js";
import { penSettings } from "./pen-settings.js";
import { PIXELS, QUALITY } from "./quality.js";

const BASE = "https://darkline.invalid/app/"; // never fetched: host.js answers for it
const KEPT = "reader-app:/:settings:v1"; // Darkline's own settings, as TOML
class V extends FileView {
  getViewType() { return "darkline"; }
  canAcceptExtension(e) { return e === "pdf"; }
  async onLoadFile(file) {
    const t0 = performance.now(), log = (ev, m) => (window.__spike ??= []).push({ ev, m, ms: Math.round(performance.now() - t0) });
    this.release(); const urls = this.urls = [];
    const blob = (parts, type = "text/javascript") => { const u = URL.createObjectURL(new Blob([].concat(parts), { type })); urls.push(u); return u; };
    let kit; try { kit = await engine(); } catch (e) { this.contentEl.empty(); this.contentEl.createEl("p", { text: `Darkline could not start: ${e.message}` }); return; }
    if (this.file !== file) return; log("engine");
    // Workers can't ask the plugin for files: hand them their wasm as a blob.
    const worker = (name) => blob([`globalThis.__DL_BASE=${JSON.stringify(BASE)};{const f=fetch.bind(globalThis);globalThis.fetch=(u,o)=>f(String(u?.url??u).split("?")[0].endsWith("_bg.wasm")?${JSON.stringify(blob(kit.get(`${name}/${name}_bg.wasm`), "application/wasm"))}:u,o)}\n`, kit.get(`${name}-worker.js`)]);
    const workers = {}, script = blob(kit.get("dl.js"));
    this.contentEl.empty(); this.contentEl.style.padding = "0";
    const f = this.contentEl.createEl("iframe"); f.style.cssText = "width:100%;height:100%;border:0"; this.frame = f;
    const nav = document.querySelector(".mobile-navbar"); const bottom = this.app.isMobile && nav?.getBoundingClientRect().height ? Math.max(0, Math.round(innerHeight - nav.getBoundingClientRect().top)) : 0; log("bottom", bottom);
    const hex = (v) => { const e = document.body.createDiv(); e.style.color = `var(${v})`; const m = getComputedStyle(e).color.match(/[\d.]+/g).map(Number); e.remove(); return "#" + m.slice(0, 3).map((x) => Math.round(x).toString(16).padStart(2, "0")).join(""); };
    const theme = { base: hex("--background-primary"), deep: hex("--background-secondary"), raised: hex("--background-modifier-form-field"), text: hex("--text-normal"), muted: hex("--text-muted"), border: hex("--background-modifier-border"), accent: hex("--interactive-accent") };
    localStorage.setItem(KEPT, `appearance = "${document.body.hasClass("theme-dark") ? "dark" : "light"}"\n${this.plugin.settings.darkline}`);
    const host = { theme, base: BASE, bottom, pixels: PIXELS[this.plugin.settings.quality]?.(this.app.isMobile) ?? 0, name: file.name, log, read: async (p) => { const f = kit.get(p); if (!f) throw new Error(`no ${p}`); return f; }, pdf: () => this.app.vault.readBinary(file), worker: (p) => { const n = p.startsWith("sign") ? "sign" : "ocr"; return workers[n] ??= worker(n); },
      save: (b) => (host.last = (host.last ?? Promise.resolve()).catch(() => {}).then(() => this.write(file, host, b))),
      saveAs: (o, b) => this.writeNew(file, o, b) };
    host.pen = this.plugin.settings.pen; host.press = () => this.pressed(); host.buttons = this.plugin.settings.buttons.join(); host.penState = (s) => this.bar?.state(s); host.mark = (m) => this.marked(file, host, m); host.asks = this.goal ? [this.ask("go", this.goal)] : []; this.goal = null; this.host = host; host.mtime = file.stat.mtime; this.toolbar(host); host.touched = -1e9; host.saved = 0;
    window.__dlHost = host;
    f.srcdoc = new TextDecoder().decode(kit.get("index.html")).replace('<meta charset="utf-8">', `<meta charset="utf-8"><script>globalThis.__DL_HOST=parent.__dlHost;</script><script src="${blob([HOST, "\n", PEN])}"></script><script type="module" src="${script}"></script>`);
    log("srcdoc");
    f.addEventListener("load", () => { f.contentWindow.addEventListener("pointerdown", (e) => { host.lastPress = { x: e.clientX, y: e.clientY }; }, { capture: true, passive: true }); for (const n of ["pointerup", "keyup"]) f.contentWindow.addEventListener(n, () => { host.touched = performance.now(); }, { capture: true, passive: true }); });
  }
  release() { this.urls?.forEach((u) => URL.revokeObjectURL(u)); this.urls = null; }
  async reopen() { if (this.file) { const f = this.file; await this.onUnloadFile(f); await this.onLoadFile(f); } }
  // Darkline hands over an edit 1 s after it rests: give a fresh one time to arrive before the frame goes.
  async onUnloadFile() {
    const h = this.host; if (!h) return; this.host = null;
    h.flush?.();
    for (let t = performance.now(); h.saved < h.touched && performance.now() - Math.max(t, h.touched) < 2500;) await new Promise((r) => setTimeout(r, 50));
    await h.last?.catch(() => {});
    this.bar?.remove(); this.bar = null; this.release();
  }
  async write(file, host, bytes) {
    const vault = this.app.vault; let to = file;
    host.log("save", bytes.byteLength);
    if (host.foreign) { // changed elsewhere (sync) while open here: keep both
      const path = file.path.replace(/\.pdf$/i, "") + " (my changes).pdf"; to = vault.getAbstractFileByPath(path) ?? await vault.createBinary(path, bytes);
      if (!host.warned) { host.warned = true; new Notice(`${file.name} was changed elsewhere. Your changes are saved in "${path}".`, 0); }
    }
    host.writing = true;
    try { await vault.modifyBinary(to, bytes); host.saved = performance.now(); host.mtime = file.stat.mtime; } finally { setTimeout(() => { host.writing = false; }, 300); }
  }
  // Copies and exports: a new file beside the PDF, never over it. `o` names the same one again if it is written twice.
  async writeNew(file, o, bytes) {
    const { vault } = this.app; let to = o.file && vault.getAbstractFileByPath(o.file); if (to) return void await vault.modifyBinary(to, bytes);
    const name = o.suggestedName.replace(/[\\/:*?"<>|#^[\]]/g, "-"), dot = name.lastIndexOf("."), [stem, end] = dot > 0 ? [name.slice(0, dot), name.slice(dot)] : [name, ""], folder = file.parent?.path && file.parent.path !== "/" ? file.parent.path + "/" : "";
    let path = folder + name; for (let i = 1; await vault.adapter.exists(path); i++) path = `${folder}${stem} ${i}${end}`;
    o.file = path; await vault.createBinary(path, bytes); new Notice(`Saved as "${path}"`);
  }
  constructor(leaf, plugin) { super(leaf); this.plugin = plugin; this.registerEvent(this.app.vault.on("modify", (f) => this.changed(f))); }
  async changed(f) {
    const h = this.host; if (!h || f !== this.file || h.writing || f.stat.mtime === h.mtime) return;
    if ((h.saved >= h.touched || performance.now() - h.touched > 4000) && !h.unsaved?.()) { h.log("reload"); this.host = null; this.bar?.remove(); await this.onLoadFile(f); } else { // perhaps only a tap: look again once an edit would have been saved
      h.foreign = true; h.log("foreign"); setTimeout(() => { if (this.host === h && !h.warned && f === this.file) this.changed(f); }, 4500); }
  }
  // A press in the PDF stays in its frame: without this, Obsidian's menus would stay open over it.
  pressed() { this.bar?.close(); const body = this.contentEl.ownerDocument.body; const open = !!body.querySelector(".menu"); if (open) body.dispatchEvent(new MouseEvent("mousedown", { bubbles: true })); return open; }
  toolbar(host) {
    this.bar?.remove(); this.contentEl.style.position = "relative"; this.contentEl.style.setProperty("--dl-inset", `${host.bottom}px`);
    this.bar = new PenBar(this.contentEl, host.pen, { undo: () => host.penUndo(), redo: () => host.penRedo(), done: () => host.penDone() }, () => this.plugin.save());
  }
  // A link to a place in the PDF: `#page=3&annotation=…`.
  setEphemeralState(state) {
    super.setEphemeralState(state); const g = goal(state?.subpath); if (!g) return;
    if (this.host) this.send("go", g); else this.goal = g;
  }
  ask(verb, m) { return [verb, m.page, m.id, m.rect ? [...m.rect].join(" ") : ""].join("\t"); }
  send(verb, m) { this.host.asks.push(this.ask(verb, m)); this.host.touched = verb === "delete" ? performance.now() : this.host.touched; this.host.wake?.(); }
  // Darkline speaks of a highlight: 0 a link to it is wanted, 1 it was tapped, 2 a link led here.
  marked(file, host, m) {
    host.log("mark", m.why); if (m.why === 2) { host.flash?.(m); return; }
    const r = this.frame.getBoundingClientRect(), press = host.lastPress ?? { x: r.width / 2, y: r.height / 2 }, id = { page: m.page, id: m.id, rect: m.rect };
    // Not inside Darkline's own frame of work, and after the tap's click has passed.
    setTimeout(() => this.plugin.links.menu(file, m, { x: r.x + press.x, y: r.y + press.y }, m.why === 1 ? () => this.host === host && this.send("delete", id) : null), 30);
  }
}
class Settings extends PluginSettingTab {
  constructor(app, plugin) { super(app, plugin); this.plugin = plugin; }
  display() {
    const { containerEl: el, plugin } = this; el.empty();
    new Setting(el).setName("Page quality").setDesc("How finely pages are drawn. Finer looks sharper; coarser scrolls more smoothly, most of all on large tablets. Never changes the PDF itself.")
      .addDropdown((d) => d.addOptions(QUALITY).setValue(plugin.settings.quality).onChange(async (v) => { plugin.settings.quality = v; await plugin.save(); await plugin.reopen(); }));
    buttonSettings(el, plugin.settings, () => { plugin.save(); for (const v of plugin.views()) { v.host.buttons = plugin.settings.buttons.join(); v.send("bar", { page: 0, id: v.host.buttons }); } });
    new Setting(el).setName("Quotes in notes").setDesc("What is added to a note for a highlight. Use {{text}}, {{link}}, {{page}}, {{file}} and {{color}}.")
      .addTextArea((x) => { x.setPlaceholder(QUOTE).setValue(plugin.settings.quote || QUOTE).onChange(async (v) => { plugin.settings.quote = v === QUOTE ? "" : v; await plugin.save(); }); x.inputEl.rows = 5; });
    new Setting(el).setName("Pen menu").setDesc("Pinned colours and thicknesses, as they were at first.")
      .addButton((b) => b.setButtonText("Reset").onClick(async () => { Object.assign(plugin.settings.pen, penSettings()); await plugin.save(); new Notice("Pen menu reset"); }));
  }
}

export default class DarklinePlugin extends Plugin {
  async onload() {
    const saved = (await this.loadData()) ?? {};
    this.settings = { quality: "auto", quote: "", darkline: "", ...saved, buttons: buttons(saved.buttons), pen: penSettings(saved.pen) };
    this.links = new Links(this);
    // What is set inside Darkline, such as its desktop toolbar, belongs to the vault. Other vaults' windows share this storage: only what follows a touch here counts.
    this.registerDomEvent(window, "storage", (e) => {
      if (e.key !== KEPT || e.newValue === null || !this.views().some((v) => performance.now() - v.host.touched < 3000)) return;
      const own = e.newValue.replace(/^appearance\s*=.*\n?/m, ""); if (own !== this.settings.darkline) { this.settings.darkline = own; this.save(); }
    });
    this.addSettingTab(new Settings(this.app, this));
    this.registerView("darkline", (l) => new V(l, this));
    this.app.viewRegistry.unregisterExtensions(["pdf"]); this.registerExtensions(["pdf"], "darkline");
  }
  views() { return this.app.workspace.getLeavesOfType("darkline").map((l) => l.view).filter((v) => v.host); }
  save() { return this.saveData(this.settings); }
  async reopen() { for (const l of this.app.workspace.getLeavesOfType("darkline")) await l.view.reopen?.(); }
  onunload() { this.app.viewRegistry.registerExtensions(["pdf"], "pdf"); }
}
