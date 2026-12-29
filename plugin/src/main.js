import { Plugin, FileView, Notice, PluginSettingTab, Setting, setIcon } from "obsidian";
import { engine } from "./engine.js";
import HOST from "./frame/host.js";
import PEN from "./frame/pen.js";
import { PIXELS, QUALITY } from "./quality.js";

const BASE = "https://darkline.invalid/app/"; // never fetched: host.js answers for it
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
    localStorage.setItem("reader-app:/:settings:v1", `appearance = "${document.body.hasClass("theme-dark") ? "dark" : "light"}"\n`);
    const host = { theme, base: BASE, bottom, pixels: PIXELS[this.plugin.settings.quality]?.(this.app.isMobile) ?? 0, name: file.name, log, read: async (p) => { const f = kit.get(p); if (!f) throw new Error(`no ${p}`); return f; }, pdf: () => this.app.vault.readBinary(file), worker: (p) => { const n = p.startsWith("sign") ? "sign" : "ocr"; return workers[n] ??= worker(n); },
      save: (b) => (host.last = (host.last ?? Promise.resolve()).catch(() => {}).then(() => this.write(file, host, b))) };
    host.pen = this.plugin.settings.pen; host.penState = (s) => this.penState(s); this.host = host; host.mtime = file.stat.mtime; this.toolbar(host); host.touched = -1e9; host.saved = 0;
    window.__dlHost = host;
    f.srcdoc = new TextDecoder().decode(kit.get("index.html")).replace('<meta charset="utf-8">', `<meta charset="utf-8"><script>globalThis.__DL_HOST=parent.__dlHost;</script><script src="${blob([HOST, "\n", PEN])}"></script><script type="module" src="${script}"></script>`);
    log("srcdoc");
    f.addEventListener("load", () => { for (const n of ["pointerup", "keyup"]) f.contentWindow.addEventListener(n, () => { host.touched = performance.now(); }, { capture: true, passive: true }); });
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
  constructor(leaf, plugin) { super(leaf); this.plugin = plugin; this.registerEvent(this.app.vault.on("modify", (f) => this.changed(f))); }
  async changed(f) {
    const h = this.host; if (!h || f !== this.file || h.writing || f.stat.mtime === h.mtime) return;
    if ((h.saved >= h.touched || performance.now() - h.touched > 4000) && !h.unsaved?.()) { h.log("reload"); this.host = null; this.bar?.remove(); await this.onLoadFile(f); } else { // perhaps only a tap: look again once an edit would have been saved
      h.foreign = true; h.log("foreign"); setTimeout(() => { if (this.host === h && !h.warned && f === this.file) this.changed(f); }, 4500); }
  }
  // Obsidian's own elements and colours, so themes and snippets reach it.
  toolbar(host) {
    this.bar?.remove(); const bar = this.bar = this.contentEl.createDiv({ cls: "dl-pen" }), pen = host.pen, all = [];
    this.contentEl.style.position = "relative"; bar.hide(); bar.style.setProperty("--dl-inset", `${host.bottom}px`);
    const mark = () => { for (const [el, on] of all) el.toggleClass("is-active", on()); this.plugin.save(); };
    const button = (icon, label, act, on) => { const b = bar.createEl("button", { cls: "clickable-icon", attr: { "aria-label": label } }); setIcon(b, icon); b.onclick = () => { act(); mark(); }; if (on) all.push([b, on]); return b; };
    const gap = () => bar.createDiv({ cls: "dl-gap" });
    button("pencil", "Pen", () => { pen.tool = "pen"; }, () => pen.tool === "pen");
    button("highlighter", "Highlighter", () => { pen.tool = "mark"; }, () => pen.tool === "mark");
    button("eraser", "Eraser", () => { pen.tool = "erase"; }, () => pen.tool === "erase");
    gap();
    const pick = (c) => { pen.color = c; if (pen.tool === "erase") pen.tool = "pen"; };
    for (const c of ["#000000", "#868e96", "#e03131", "#f08c00", "#ffd43b", "#2f9e44", "#1971c2", "#9c36b5"]) { const b = bar.createEl("button", { cls: "dl-swatch", attr: { "aria-label": c } }); b.style.setProperty("--dl", c); b.onclick = () => { pick(c); mark(); }; all.push([b, () => pen.color === c]); }
    const own = bar.createEl("input", { cls: "dl-own", attr: { type: "color", "aria-label": "Own colour" } }); own.value = pen.color; own.oninput = () => { pick(own.value); mark(); };
    gap();
    for (const w of [1, 1.8, 3, 5]) { const b = bar.createEl("button", { cls: "clickable-icon dl-width", attr: { "aria-label": `${w} pt` } }); const dot = b.createDiv(); dot.style.width = dot.style.height = `${3 + w * 2.6}px`; b.onclick = () => { pen.width = w; if (pen.tool === "erase") pen.tool = "pen"; mark(); }; all.push([b, () => pen.width === w]); }
    gap();
    this.undoEl = button("undo-2", "Undo", () => host.penUndo()); this.redoEl = button("redo-2", "Redo", () => host.penRedo());
    button("check", "Done", () => host.penDone()); mark();
  }
  penState(s) { this.bar?.toggle(s.on); this.undoEl?.toggleClass("is-disabled", !s.undo); this.redoEl?.toggleClass("is-disabled", !s.redo); }
}
class Settings extends PluginSettingTab {
  constructor(app, plugin) { super(app, plugin); this.plugin = plugin; }
  display() {
    const { containerEl: el, plugin } = this; el.empty();
    new Setting(el).setName("Page quality").setDesc("How finely pages are drawn. Finer looks sharper; coarser scrolls more smoothly, most of all on large tablets. Never changes the PDF itself.")
      .addDropdown((d) => d.addOptions(QUALITY).setValue(plugin.settings.quality).onChange(async (v) => { plugin.settings.quality = v; await plugin.save(); await plugin.reopen(); }));
  }
}

export default class DarklinePlugin extends Plugin {
  async onload() {
    const saved = (await this.loadData()) ?? {};
    this.settings = { quality: "auto", ...saved, pen: { tool: "pen", color: "#000000", width: 1.8, ...saved.pen } };
    if (this.settings.pen.tool === "erase") this.settings.pen.tool = "pen"; // never start by erasing
    this.addSettingTab(new Settings(this.app, this));
    this.registerView("darkline", (l) => new V(l, this));
    this.app.viewRegistry.unregisterExtensions(["pdf"]); this.registerExtensions(["pdf"], "darkline");
  }
  save() { return this.saveData(this.settings); }
  async reopen() { for (const l of this.app.workspace.getLeavesOfType("darkline")) await l.view.reopen?.(); }
  onunload() { this.app.viewRegistry.registerExtensions(["pdf"], "pdf"); }
}
