// Which viewer a PDF opens in: Darkline or Obsidian's own.
import { type Menu, type TAbstractFile, TFile, type WorkspaceLeaf } from "obsidian";
import type DarklinePlugin from "./main";
import { VIEW } from "./view";

const OWN = "pdf"; // Obsidian's
const NAMES: Record<string, [name: string, icon: string]> = {
  [VIEW]: ["Open in Darkline", "pen-line"],
  [OWN]: ["Open in Obsidian's PDF viewer", "file-text"],
};

/** Has clicked PDFs open in Darkline, or in Obsidian's viewer again. */
export function openWith({ app }: DarklinePlugin, darkline: boolean): void {
  app.viewRegistry.unregisterExtensions(["pdf"]);
  app.viewRegistry.registerExtensions(["pdf"], darkline ? VIEW : OWN);
}

const show = (leaf: WorkspaceLeaf, file: TFile, type: string) =>
  leaf.setViewState({ type, state: { file: file.path }, active: true });

/** The commands and the menu entries that open a PDF in the other viewer. */
export function offerViewers(plugin: DarklinePlugin): void {
  const { workspace } = plugin.app;
  const commands: [id: string, from: string, to: string][] = [
    ["open-in-darkline", OWN, VIEW],
    ["open-in-obsidian", VIEW, OWN],
  ];
  for (const [id, from, to] of commands)
    plugin.addCommand({
      id,
      name: NAMES[to][0],
      icon: NAMES[to][1],
      checkCallback: (checking) => {
        const leaf = workspace.getMostRecentLeaf();
        const file = workspace.getActiveFile();
        if (!leaf || leaf.view.getViewType() !== from || file?.extension !== "pdf") return false;
        if (!checking) void show(leaf, file, to);
        return true;
      },
    });
  const add = (menu: Menu, file: TAbstractFile, _source: string, leaf?: WorkspaceLeaf) => {
    if (!(file instanceof TFile) || file.extension !== "pdf") return;
    const type = leaf?.view.getViewType();
    const inside = type === VIEW || type === OWN;
    const to = (inside ? type === VIEW : plugin.settings.open) ? OWN : VIEW;
    const [name, icon] = NAMES[to];
    menu.addItem((i) =>
      i
        .setTitle(name)
        .setIcon(icon)
        .setSection("open")
        .onClick(() => void show(inside && leaf ? leaf : workspace.getLeaf("tab"), file, to)),
    );
  };
  plugin.registerEvent(workspace.on("file-menu", add));
}
