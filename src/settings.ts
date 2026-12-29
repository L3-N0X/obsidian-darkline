import { type App, Notice, PluginSettingTab, Setting } from "obsidian";
import { buttonSettings } from "./buttons";
import { QUOTE } from "./links";
import type DarklinePlugin from "./main";
import { penSettings } from "./pen-settings";
import { QUALITY } from "./quality";

export class DarklineSettingTab extends PluginSettingTab {
  constructor(
    app: App,
    private plugin: DarklinePlugin,
  ) {
    super(app, plugin);
  }

  display() {
    const { containerEl: el, plugin } = this;
    el.empty();
    new Setting(el)
      .setName("Page quality")
      .setDesc(
        "How finely pages are drawn. Finer looks sharper; coarser scrolls more smoothly, most of all on large tablets. Never changes the PDF itself.",
      )
      .addDropdown((d) =>
        d
          .addOptions(QUALITY)
          .setValue(plugin.settings.quality)
          .onChange(async (v) => {
            plugin.settings.quality = v;
            await plugin.save();
            await plugin.reopen();
          }),
      );
    buttonSettings(el, plugin.settings, () => {
      void plugin.save();
      for (const v of plugin.views()) v.showButtons();
    });
    new Setting(el)
      .setName("Quotes in notes")
      .setDesc(
        "What is added to a note for a highlight. Use {{text}}, {{link}}, {{page}}, {{file}} and {{color}}.",
      )
      .addTextArea((x) => {
        x.setPlaceholder(QUOTE)
          .setValue(plugin.settings.quote || QUOTE)
          .onChange(async (v) => {
            plugin.settings.quote = v === QUOTE ? "" : v;
            await plugin.save();
          });
        x.inputEl.rows = 5;
      });
    new Setting(el)
      .setName("Pen menu")
      .setDesc("Pinned colours and thicknesses, as they were at first.")
      .addButton((b) =>
        b.setButtonText("Reset").onClick(async () => {
          Object.assign(plugin.settings.pen, penSettings());
          await plugin.save();
          new Notice("Pen menu reset");
        }),
      );
  }
}
