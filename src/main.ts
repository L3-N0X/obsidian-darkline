import { debounce, getLanguage, Plugin } from "obsidian";
import { buttons, toolbar } from "./buttons";
import { type Around, hand, take } from "./darkline";
import { reloadOnBuild } from "./dev-reload";
import { Links } from "./links";
import { offerNotes } from "./new-note";
import { paper } from "./paper";
import { penSettings } from "./pen-settings";
import { DarklineSettingTab } from "./settings";
import type { DarklineSettings } from "./types";
import { DarklineView, offerPage, VIEW } from "./view";
import { offerViewers, openWith } from "./viewer";

export default class DarklinePlugin extends Plugin {
  declare settings: DarklineSettings;
  links!: Links;
  private tab!: DarklineSettingTab;

  async onload() {
    this.settings = await this.read();
    this.links = new Links(this);
    // What is set inside Darkline, such as its desktop toolbar, belongs to the vault. Other vaults'
    // windows share this storage: only what follows a touch here counts.
    this.registerDomEvent(window, "storage", (e) => {
      const own = take(this.settings.darkline, e, this.around());
      if (own === null || own === this.settings.darkline) return;
      if (!this.views().some((v) => performance.now() - v.host!.touched < 3000)) return;
      this.settings.darkline = own;
      void this.save();
      this.tab.update();
    });
    this.tab = new DarklineSettingTab(this.app, this);
    this.addSettingTab(this.tab);
    this.registerView(VIEW, (leaf) => new DarklineView(leaf, this));
    this.openPdfs();
    offerViewers(this);
    offerNotes(this);
    offerPage(this);
    // Light, dark, another theme or accent colour. Obsidian says so for many a change that is none.
    const recolour = debounce(() => {
      for (const v of this.views()) v.recolour();
    }, 200);
    this.registerEvent(this.app.workspace.on("css-change", recolour));
    if (__DEV__) reloadOnBuild(this);
  }

  onunload() {
    openWith(this, false);
  }

  /** The settings came from another device. */
  async onExternalSettingsChange() {
    const { pen, ...rest } = await this.read();
    const { quality, darkline } = this.settings;
    // Open pen menus hold on to the pen's.
    Object.assign(this.settings.pen, pen);
    Object.assign(this.settings, rest);
    this.openPdfs();
    this.tab.update();
    if (quality !== rest.quality) this.reopen();
    else {
      this.showButtons();
      if (darkline !== rest.darkline) this.handOver();
    }
  }

  private async read(): Promise<DarklineSettings> {
    const saved = ((await this.loadData()) ?? {}) as Partial<DarklineSettings>;
    return {
      open: true,
      quality: "auto",
      quote: "",
      darkline: "",
      templates: "",
      template: "",
      ...saved,
      buttons: buttons(saved.buttons),
      toolbar: toolbar(saved.toolbar),
      pen: penSettings(saved.pen),
      paper: paper(saved.paper),
    };
  }

  /** The views with a PDF open. */
  views(): DarklineView[] {
    const all = this.app.workspace.getLeavesOfType(VIEW).map((l) => l.view);
    return all.filter((v): v is DarklineView => v instanceof DarklineView && !!v.host);
  }

  save(): Promise<void> {
    return this.saveData(this.settings);
  }

  /** What Darkline follows Obsidian in. */
  around(): Around {
    // Of the main window: a new one gets its theme a moment later.
    const { body } = this.app.workspace.containerEl.ownerDocument;
    return { dark: body.hasClass("theme-dark"), language: getLanguage() };
  }

  openPdfs() {
    openWith(this, this.settings.open);
  }

  showButtons() {
    for (const v of this.views()) v.showButtons();
  }

  /** Has the open PDFs follow Darkline's own settings as they are now. */
  handOver() {
    hand(this.settings.darkline, this.around());
    // The desktop layout looks by itself, the touch layout only as it starts.
    for (const v of this.views()) if (v.host?.place) void v.reopen();
  }

  reopen() {
    for (const view of this.views()) void view.reopen();
  }
}
