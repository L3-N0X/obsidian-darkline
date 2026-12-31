// The plugin's page in Obsidian's settings. Obsidian draws it from these definitions, and finds them in its search.
import {
  type App,
  debounce,
  Menu,
  Notice,
  PluginSettingTab,
  type SettingDefinitionItem,
  type SettingDefinitionPage,
  setIcon,
} from "obsidian";
import { BUTTONS, buttons, PLACES } from "./buttons";
import { get, put } from "./darkline";
import { QUOTE } from "./links";
import type DarklinePlugin from "./main";
import { penSettings } from "./pen-settings";
import { QUALITY } from "./quality";
import type { DarklineSettings } from "./types";

/** Before the name of one of Darkline's own settings (darkline.ts). */
const OWN = "darkline.";

const PAGES: Record<string, string> = {
  original: "As in the PDF",
  "follow-app": "Dark when Obsidian is dark",
  dark: "Always dark",
  sepia: "Sepia",
  sage: "Sage",
  custom: "Your own colours",
};

export class DarklineSettingTab extends PluginSettingTab {
  /** Dragging in the colour picker changes a colour many times a second. */
  private redraw = debounce(() => this.plugin.handOver(), 300, true);

  constructor(
    app: App,
    private plugin: DarklinePlugin,
  ) {
    super(app, plugin);
  }

  getControlValue(key: string): unknown {
    const { settings } = this.plugin;
    if (key.startsWith(OWN)) return get(settings.darkline, key.slice(OWN.length));
    if (key === "quote") return settings.quote || QUOTE;
    return settings[key as keyof DarklineSettings];
  }

  async setControlValue(key: string, value: unknown) {
    const { plugin } = this;
    const { settings } = plugin;
    if (key.startsWith(OWN))
      settings.darkline = put(settings.darkline, key.slice(OWN.length), value as string | boolean);
    else if (key === "quote") settings.quote = value === QUOTE ? "" : String(value);
    else Object.assign(settings, { [key]: value });
    await plugin.save();
    if (key.startsWith(OWN)) this.redraw();
    else if (key === "open") plugin.openPdfs();
    else if (key === "quality") plugin.reopen();
    else if (key === "toolbar") plugin.showButtons();
  }

  getSettingDefinitions(): SettingDefinitionItem[] {
    const { settings } = this.plugin;
    const own = (key: string) => get(settings.darkline, key);
    const custom = () => own("page-theme") === "custom";
    return [
      {
        name: "Open PDFs in Darkline",
        desc: "When off, a click opens Obsidian's own viewer, and Darkline is in the PDF's menu.",
        aliases: ["default PDF viewer"],
        control: { type: "toggle", key: "open" },
      },
      {
        type: "group",
        heading: "Pages",
        items: [
          {
            name: "Page colours",
            desc: "Only on the screen. Never changes the PDF itself.",
            aliases: ["dark mode", "night", "invert", "page colors", "theme"],
            control: { type: "dropdown", key: `${OWN}page-theme`, options: PAGES },
          },
          {
            name: "Paper colour",
            aliases: ["paper color"],
            visible: custom,
            control: { type: "color", key: `${OWN}page-paper` },
          },
          {
            name: "Ink colour",
            aliases: ["ink color", "text color"],
            visible: custom,
            control: { type: "color", key: `${OWN}page-ink` },
          },
          {
            name: "Keep image colours on dark pages",
            desc: "Photos and colour figures stay as they are. Black and white scans still turn dark.",
            aliases: ["invert images", "image colors"],
            visible: () => ["follow-app", "dark", "custom"].includes(String(own("page-theme"))),
            control: { type: "toggle", key: `${OWN}preserve-images` },
          },
          {
            name: "Page quality",
            desc: "How finely pages are drawn. Finer looks sharper; coarser scrolls more smoothly, most of all on large tablets.",
            aliases: ["resolution", "performance"],
            control: { type: "dropdown", key: "quality", options: QUALITY },
          },
        ],
      },
      {
        type: "group",
        heading: "Notes and pen",
        items: [
          {
            name: "Your own paper",
            desc: "A folder with PDFs to choose from for a new handwritten note: planners, forms, sheet music. Each note is a copy.",
            aliases: ["template", "handwritten", "notebook"],
            control: { type: "folder", key: "templates", placeholder: "Templates/Paper" },
          },
          {
            name: "Quotes in notes",
            desc: "What is added to a note for a highlight. Use {{text}}, {{link}}, {{page}}, {{file}} and {{color}}.",
            aliases: ["template", "highlight"],
            control: { type: "textarea", key: "quote", placeholder: QUOTE, rows: 5 },
          },
          {
            name: "Pen menu",
            desc: "Pinned colours and thicknesses, as they were at first.",
            render: (setting) => {
              setting.addButton((b) =>
                b.setButtonText("Reset").onClick(async () => {
                  Object.assign(settings.pen, penSettings());
                  await this.plugin.save();
                  new Notice("Pen menu reset");
                }),
              );
            },
          },
        ],
      },
      {
        type: "group",
        heading: "Toolbar",
        items: [
          {
            name: "Toolbar position on tablets",
            desc: "Floating leaves the full height to the page. Tap the page to hide or show the toolbar. Narrow panes and phones always use the bars.",
            control: { type: "dropdown", key: "toolbar", options: PLACES },
          },
          this.buttons(),
          {
            name: "Toolbar on the desktop",
            desc: "Right-click the toolbar above a PDF and choose Customize toolbar. Your choice is kept in this vault.",
          },
        ],
      },
      {
        type: "group",
        heading: "Scans and scripts",
        items: [
          {
            name: "Recognise text in scans automatically",
            desc: "Makes scanned pages searchable as you read, on this device. The first scan downloads the models from anoma.ly. When off, start it yourself with Recognise text.",
            aliases: ["OCR", "network", "privacy"],
            control: { type: "toggle", key: `${OWN}auto-ocr` },
          },
          {
            name: "Run scripts in PDFs on the desktop",
            desc: "Forms can check what is typed and work out totals. Scripts can't reach your files, and a print or a link asks first.",
            aliases: ["JavaScript", "security"],
            control: { type: "toggle", key: `${OWN}scripts` },
          },
        ],
      },
      {
        type: "group",
        heading: "Mouse and keyboard on the desktop",
        items: [
          {
            name: "Smooth scrolling",
            desc: "Steps of the mouse wheel glide into place.",
            control: { type: "toggle", key: `${OWN}smooth-scroll` },
          },
          {
            name: "Turn pages with the arrow keys",
            desc: "Left and right go to the previous or next page. When off, each arrow key scrolls a little.",
            control: { type: "toggle", key: `${OWN}arrow-key-navigation` },
          },
        ],
      },
    ];
  }

  /** The touch layout's buttons: drag to sort, delete to hide. */
  private buttons(): SettingDefinitionPage {
    const { settings } = this.plugin;
    const set = (list: string[], redraw = true) => {
      settings.buttons = list;
      void this.plugin.save();
      this.plugin.showButtons();
      if (redraw) this.update();
    };
    return {
      type: "page",
      name: "Toolbar on phones and tablets",
      desc: "Which buttons are shown, and in what order.",
      items: [
        {
          name: "Buttons",
          desc: "The rest stays within reach under ⋯ and Add. On a phone the tools sit in the bar at the bottom, which has room for six.",
          render: (setting) => {
            setting.addButton((b) => b.setButtonText("Reset").onClick(() => set(buttons())));
          },
        },
        {
          type: "list",
          heading: "Shown",
          emptyState: "No buttons. Everything is under ⋯ and Add.",
          items: settings.buttons.map((id) => ({
            name: BUTTONS[id][0],
            searchable: false,
            render: (setting) => {
              setting.setClass("dl-button-row");
              setting.nameEl.prepend(
                createSpan({ cls: "dl-button-icon" }, (e) => setIcon(e, BUTTONS[id][1])),
              );
            },
          })),
          onReorder: (from, to) => {
            const list = [...settings.buttons];
            list.splice(to, 0, ...list.splice(from, 1));
            set(list, false); // Obsidian has moved the row already
          },
          onDelete: (i) => set(settings.buttons.filter((_, n) => n !== i)),
          addItem: {
            name: "Add button",
            action: (el) => {
              const menu = new Menu();
              for (const [id, [name, icon]] of Object.entries(BUTTONS))
                if (!settings.buttons.includes(id))
                  menu.addItem((i) =>
                    i
                      .setTitle(name)
                      .setIcon(icon)
                      .onClick(() => set([...settings.buttons, id])),
                  );
              const { left, bottom } = el.getBoundingClientRect();
              menu.showAtPosition({ x: left, y: bottom }, el.ownerDocument);
            },
          },
        },
      ],
    };
  }
}
