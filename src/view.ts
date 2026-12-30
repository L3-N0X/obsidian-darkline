import FRAME from "engine:frame";
import { FileView, Notice, Platform, type TAbstractFile, TFile, type WorkspaceLeaf } from "obsidian";
import { engine, type Files } from "./engine";
import { goal } from "./links";
import type DarklinePlugin from "./main";
import { PenBar } from "./pen-bar";
import { PIXELS } from "./quality";
import { type Job, ToolsModal } from "./tools";
import {
  type Host,
  type JobFile,
  type Mark,
  type Place,
  type SaveOptions,
  type Told,
  type Toolbar,
  Why,
} from "./types";

export const VIEW = "darkline";
export const KEPT = "reader-app:/:settings:v1"; // Darkline's own settings, as TOML
const BASE = "https://darkline.invalid/app/"; // never fetched: frame/host.ts answers for it

/** Jobs that leave the PDF as it is. */
const COPIES = new Set(["extract", "split", "protect", "archive", "show"]);

export class DarklineView extends FileView {
  /** There while a PDF is open. */
  host: Host | null = null;
  bar: PenBar | null = null;
  frame: HTMLIFrameElement | null = null;
  private urls: string[] = [];
  /** New files there is nothing said about yet. */
  private wrote: string[] = [];
  private telling = 0;
  /** Up while a job of the toolbox runs. */
  private working: Notice | null = null;
  /** Where a link asked to go before the PDF was open. */
  private goal: Place | null = null;

  constructor(
    leaf: WorkspaceLeaf,
    private plugin: DarklinePlugin,
  ) {
    super(leaf);
    this.registerEvent(this.app.vault.on("modify", (f) => void this.changed(f)));
  }

  getViewType() {
    return VIEW;
  }

  canAcceptExtension(extension: string) {
    return extension === "pdf";
  }

  async onLoadFile(file: TFile) {
    const start = performance.now();
    const log = (ev: string, m?: unknown) =>
      void (window.__dlLog ??= []).push({ ev, m, ms: Math.round(performance.now() - start) });
    this.release();
    let kit: Files;
    try {
      kit = await engine(this.plugin);
    } catch (e) {
      this.contentEl.empty();
      this.contentEl.createEl("p", { text: `Darkline could not start: ${(e as Error).message}` });
      return;
    }
    if (this.file !== file) return;
    log("engine");
    this.contentEl.empty();
    this.contentEl.addClass("dl-view");
    const frame = this.contentEl.createEl("iframe", { cls: "dl-frame" });
    this.frame = frame;

    const { body } = this.contentEl.ownerDocument;
    const dark = body.hasClass("theme-dark");
    // Not the vault's own part of it: Darkline reads this very key.
    window.localStorage.setItem(
      KEPT,
      `appearance = "${dark ? "dark" : "light"}"\n${this.plugin.settings.darkline}`,
    );
    const host = this.connect(file, kit, log);
    this.host = host;
    window.__dlHost = host;
    this.toolbar(host);
    log("bottom", host.bottom);

    const script = `<script src="${this.blob(FRAME)}"></script>`;
    const app = `<script type="module" src="${this.blob(part(kit, "dl.js"))}"></script>`;
    frame.srcdoc = new TextDecoder()
      .decode(part(kit, "index.html"))
      .replace(
        '<meta charset="utf-8">',
        `<meta charset="utf-8"><script>globalThis.__DL_HOST=parent.__dlHost;</script>${script}${app}`,
      );
    log("srcdoc");
    frame.addEventListener("load", () => {
      const inside = frame.contentWindow!;
      const quietly = { capture: true, passive: true };
      inside.addEventListener(
        "pointerdown",
        (e) => {
          host.lastPress = { x: e.clientX, y: e.clientY };
        },
        quietly,
      );
      for (const type of ["pointerup", "keyup"])
        inside.addEventListener(
          type,
          () => {
            host.touched = performance.now();
          },
          quietly,
        );
    });
  }

  private connect(file: TFile, kit: Files, log: Host["log"]): Host {
    const { settings } = this.plugin;
    const workers: Record<string, string> = {};
    const host: Host = {
      theme: theme(this.contentEl.ownerDocument.body),
      base: BASE,
      bottom: this.bottom(),
      pixels: PIXELS[settings.quality]?.(this.app.isMobile) ?? 0,
      name: file.name,
      pen: settings.pen,
      buttons: settings.buttons.join(),
      toolbar: this.place(),
      asks: this.goal ? [ask("go", this.goal)] : [],
      jobs: [],
      mtime: file.stat.mtime,
      touched: -1e9,
      saved: 0,
      log,
      read: async (path) => part(kit, path),
      pdf: () => this.app.vault.readBinary(file),
      worker: (path) => {
        const name = path.startsWith("sign") ? "sign" : "ocr";
        return (workers[name] ??= this.worker(kit, name));
      },
      save: (bytes) =>
        (host.last = (host.last ?? Promise.resolve())
          .catch(() => {})
          .then(() => this.write(file, host, bytes))),
      saveAs: (options, bytes) => this.writeNew(file, options, bytes),
      press: () => this.pressed(),
      penState: (state) => this.bar?.state(state),
      penPick: (tool, color, width) => this.bar?.take(tool, color, width),
      mark: (mark) => this.marked(file, host, mark),
      told: (told) => this.told(file, host, told),
    };
    this.goal = null;
    return host;
  }

  private blob(content: BlobPart | BlobPart[], type = "text/javascript"): string {
    const url = URL.createObjectURL(new Blob(Array.isArray(content) ? content : [content], { type }));
    this.urls.push(url);
    return url;
  }

  /** Workers can't ask the plugin for files: hand them their wasm as a blob. */
  private worker(kit: Files, name: string): string {
    const wasm = this.blob(part(kit, `${name}/${name}_bg.wasm`), "application/wasm");
    return this.blob([
      `globalThis.__DL_BASE=${JSON.stringify(BASE)};{const f=fetch.bind(globalThis);globalThis.fetch=(u,o)=>f(String(u?.url??u).split("?")[0].endsWith("_bg.wasm")?${JSON.stringify(wasm)}:u,o)}\n`,
      part(kit, `${name}-worker.js`),
    ]);
  }

  /** How much of the view Obsidian's bar on phones and tablets covers. */
  private bottom(): number {
    const nav = this.app.isMobile
      ? this.contentEl.ownerDocument.querySelector(".mobile-navbar")?.getBoundingClientRect()
      : undefined;
    return nav?.height ? Math.max(0, Math.round(innerHeight - nav.top)) : 0;
  }

  private release() {
    for (const url of this.urls) URL.revokeObjectURL(url);
    this.urls = [];
  }

  async reopen() {
    const { file } = this;
    if (!file) return;
    await this.onUnloadFile();
    await this.onLoadFile(file);
  }

  // Darkline hands over an edit 1 s after it rests: give a fresh one time to arrive before the frame goes.
  async onUnloadFile() {
    const h = this.host;
    if (!h) return;
    this.host = null;
    h.flush?.();
    const start = performance.now();
    while (h.saved < h.touched && performance.now() - Math.max(start, h.touched) < 2500)
      await new Promise((r) => window.setTimeout(r, 50));
    await h.last?.catch(() => {});
    this.bar?.remove();
    this.bar = null;
    this.release();
  }

  private async write(file: TFile, host: Host, bytes: ArrayBuffer) {
    const { vault } = this.app;
    let to = file;
    host.log("save", bytes.byteLength);
    if (host.foreign) {
      // changed elsewhere (sync) while open here: keep both
      const path = file.path.replace(/\.pdf$/i, "") + " (my changes).pdf";
      to = vault.getFileByPath(path) ?? (await vault.createBinary(path, bytes));
      if (!host.warned) {
        host.warned = true;
        new Notice(`${file.name} was changed elsewhere. Your changes are saved in "${path}".`, 0);
      }
    }
    host.writing = true;
    try {
      await vault.modifyBinary(to, bytes);
      host.saved = performance.now();
      host.mtime = file.stat.mtime;
    } finally {
      window.setTimeout(() => {
        host.writing = false;
      }, 300);
    }
  }

  /**
   * Copies and exports: a new file beside the PDF, never over it. `options` names the same one again if it
   * is written twice.
   */
  private async writeNew(file: TFile, options: SaveOptions, bytes: ArrayBuffer) {
    const { vault } = this.app;
    const again = options.file && vault.getFileByPath(options.file);
    if (again) return vault.modifyBinary(again, bytes);
    const name = (options.suggestedName ?? file.name).replace(/[\\/:*?"<>|#^[\]]/g, "-");
    const dot = name.lastIndexOf(".");
    const [stem, end] = dot > 0 ? [name.slice(0, dot), name.slice(dot)] : [name, ""];
    const folder = file.parent?.path && file.parent.path !== "/" ? file.parent.path + "/" : "";
    let path = folder + name;
    for (let i = 1; await vault.adapter.exists(path); i++) path = `${folder}${stem} ${i}${end}`;
    options.file = path;
    await vault.createBinary(path, bytes);
    this.wrote.push(path);
    window.clearTimeout(this.telling);
    this.telling = window.setTimeout(() => {
      const [first, ...rest] = this.wrote.splice(0);
      new Notice(rest.length ? `Saved "${first}" and ${rest.length} more` : `Saved as "${first}"`);
    }, 300);
  }

  private async changed(f: TAbstractFile) {
    const h = this.host;
    if (!h || !(f instanceof TFile) || f !== this.file || h.writing || f.stat.mtime === h.mtime) return;
    if ((h.saved >= h.touched || performance.now() - h.touched > 4000) && !h.unsaved?.()) {
      h.log("reload");
      this.host = null;
      this.bar?.remove();
      await this.onLoadFile(f);
      return;
    }
    // Perhaps only a tap: look again once an edit would have been saved.
    h.foreign = true;
    h.log("foreign");
    window.setTimeout(() => {
      if (this.host === h && !h.warned && f === this.file) void this.changed(f);
    }, 4500);
  }

  // A press in the PDF stays in its frame: without this, Obsidian's menus would stay open over it.
  private pressed(): boolean {
    this.bar?.close();
    const { body } = this.contentEl.ownerDocument;
    const open = !!body.querySelector(".menu");
    if (open) body.dispatchEvent(new MouseEvent("mousedown", { bubbles: true }));
    return open;
  }

  private toolbar(host: Host) {
    this.bar?.remove();
    this.contentEl.setCssProps({ "--dl-inset": `${host.bottom}px` });
    this.bar = new PenBar(
      this.contentEl,
      host.pen,
      {
        undo: () => host.penUndo?.(),
        redo: () => host.penRedo?.(),
        done: () => host.penDone?.(),
        // Darkline's shortcuts work while its frame has the focus.
        back: () => this.frame?.contentWindow?.focus(),
      },
      () => {
        void this.plugin.save();
        host.wake?.(); // the desktop layout looks what to draw then
      },
    );
  }

  // A link to a place in the PDF: `#page=3&annotation=…`.
  setEphemeralState(state: unknown) {
    super.setEphemeralState(state);
    const place = goal((state as { subpath?: string } | null)?.subpath);
    if (!place) return;
    if (this.host) this.send("go", place);
    else this.goal = place;
  }

  /** Asks Darkline for something: `go` to a highlight, `delete` it, `bar`, the buttons to show, or `side`, where. */
  private send(verb: "go" | "delete" | "bar" | "side", place: Place) {
    if (!this.host) return;
    this.host.asks.push(ask(verb, place));
    if (verb === "delete") this.host.touched = performance.now();
    this.host.wake?.();
  }

  /** Shows the toolbar as it is in the settings now. */
  showButtons() {
    if (!this.host) return;
    this.host.buttons = this.plugin.settings.buttons.join();
    this.send("bar", { page: 0, id: this.host.buttons });
    this.host.toolbar = this.place();
    this.send("side", { page: 0, id: this.host.toolbar });
  }

  private place(): Toolbar {
    return Platform.isPhone ? "bar" : this.plugin.settings.toolbar;
  }

  // The toolbox and the pen speak with Darkline here, in the touch layout only.
  private told(file: TFile, host: Host, { tools, pen, done, failed }: Told) {
    if (this.host !== host) return;
    if (pen) this.bar?.shape(pen === "shape" ? undefined : pen);
    // Not inside Darkline's own frame of work, and after the tap's click has passed.
    if (tools)
      window.setTimeout(
        () => new ToolsModal(this.app, file, tools, (job, files) => this.work(host, job, files)).open(),
        30,
      );
    if (done === undefined && failed === undefined) return;
    this.working?.hide();
    this.working = null;
    if (failed || done) new Notice(failed ?? done ?? "", failed ? 8000 : undefined);
  }

  private work(host: Host, job: Job, files: JobFile[]) {
    if (this.host !== host) return;
    if (job.do !== "show") this.working = new Notice("Working…", 0);
    // What Darkline does it does at once: the notice has to be on screen first.
    window.setTimeout(() => {
      if (this.host !== host) return void this.working?.hide();
      if (!COPIES.has(job.do)) host.touched = performance.now();
      host.flush?.();
      host.jobs.push({ job: JSON.stringify(job), files });
      host.wake?.();
    }, 60);
  }

  private marked(file: TFile, host: Host, m: Mark) {
    host.log("mark", m.why);
    if (m.why === Why.shown) {
      host.flash?.(m);
      return;
    }
    if (!this.frame) return;
    const r = this.frame.getBoundingClientRect();
    const press = host.lastPress ?? { x: r.width / 2, y: r.height / 2 };
    const place: Place = { page: m.page, id: m.id, rect: m.rect };
    const remove = () => {
      if (this.host === host) this.send("delete", place);
    };
    // Not inside Darkline's own frame of work, and after the tap's click has passed.
    window.setTimeout(
      () =>
        this.plugin.links.menu(
          file,
          m,
          { x: r.x + press.x, y: r.y + press.y },
          m.why === Why.tap ? remove : null,
        ),
      30,
    );
  }
}

function part(kit: Files, path: string): Uint8Array<ArrayBuffer> {
  const file = kit.get(path);
  if (!file) throw new Error(`no ${path}`);
  return file;
}

function ask(verb: string, place: Place): string {
  return [verb, place.page, place.id, place.rect ? [...place.rect].join(" ") : ""].join("\t");
}

/** Obsidian's colours, as the theme has them now. */
function theme(body: HTMLElement): Record<string, string> {
  const probe = body.createDiv();
  const hex = (name: string) => {
    probe.style.color = `var(${name})`;
    const rgb = (getComputedStyle(probe).color.match(/[\d.]+/g) ?? []).slice(0, 3);
    return "#" + rgb.map((v) => Math.round(Number(v)).toString(16).padStart(2, "0")).join("");
  };
  const out = {
    base: hex("--background-primary"),
    deep: hex("--background-secondary"),
    raised: hex("--background-modifier-form-field"),
    text: hex("--text-normal"),
    muted: hex("--text-muted"),
    border: hex("--background-modifier-border"),
    accent: hex("--interactive-accent"),
  };
  probe.remove();
  return out;
}
