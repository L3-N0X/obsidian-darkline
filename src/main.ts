import { Plugin } from "obsidian";
import { buttons, toolbar } from "./buttons";
import { reloadOnBuild } from "./dev-reload";
import { Links } from "./links";
import { penSettings } from "./pen-settings";
import { DarklineSettingTab } from "./settings";
import type { DarklineSettings } from "./types";
import { DarklineView, KEPT, VIEW } from "./view";

export default class DarklinePlugin extends Plugin {
  declare settings: DarklineSettings;
  links!: Links;

  async onload() {
    const saved = ((await this.loadData()) ?? {}) as Partial<DarklineSettings>;
    this.settings = {
      quality: "auto",
      quote: "",
      darkline: "",
      ...saved,
      buttons: buttons(saved.buttons),
      toolbar: toolbar(saved.toolbar),
      pen: penSettings(saved.pen),
    };
    this.links = new Links(this);
    // What is set inside Darkline, such as its desktop toolbar, belongs to the vault. Other vaults'
    // windows share this storage: only what follows a touch here counts.
    this.registerDomEvent(window, "storage", (e) => {
      if (e.key !== KEPT || e.newValue === null) return;
      if (!this.views().some((v) => performance.now() - v.host!.touched < 3000)) return;
      const own = e.newValue.replace(/^appearance\s*=.*\n?/m, "");
      if (own === this.settings.darkline) return;
      this.settings.darkline = own;
      void this.save();
    });
    this.addSettingTab(new DarklineSettingTab(this.app, this));
    this.registerView(VIEW, (leaf) => new DarklineView(leaf, this));
    this.app.viewRegistry.unregisterExtensions(["pdf"]);
    this.registerExtensions(["pdf"], VIEW);
    if (__DEV__) reloadOnBuild(this);
  }

  onunload() {
    this.app.viewRegistry.registerExtensions(["pdf"], "pdf");
  }

  /** The views with a PDF open. */
  views(): DarklineView[] {
    const all = this.app.workspace.getLeavesOfType(VIEW).map((l) => l.view);
    return all.filter((v): v is DarklineView => v instanceof DarklineView && !!v.host);
  }

  save(): Promise<void> {
    return this.saveData(this.settings);
  }

  async reopen() {
    for (const view of this.views()) await view.reopen();
  }
}
