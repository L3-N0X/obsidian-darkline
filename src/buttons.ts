// The buttons of the touch layout's bars: which are shown, and in what order. Darkline knows them by these ids (ui/bars.rs).
import { Setting, setIcon } from "obsidian";
import type { DarklineSettings, Toolbar } from "./types";

export const BUTTONS: Record<string, [name: string, icon: string]> = {
  pages: ["Pages", "layout-grid"],
  highlight: ["Highlight", "highlighter"],
  underline: ["Underline", "underline"],
  strikeout: ["Strike through", "strikethrough"],
  draw: ["Draw", "pen-line"],
  shapes: ["Shapes", "shapes"],
  note: ["Note", "message-square"],
  text: ["Text box", "type"],
  "edit-text": ["Edit text", "pencil"],
  stamp: ["Stamp", "stamp"],
  sign: ["Sign", "signature"],
  add: ["Add", "plus"],
  tools: ["All tools", "briefcase"],
  read: ["Reading mode", "book-open"],
  undo: ["Undo", "undo-2"],
  find: ["Find", "search"],
};
const FIRST = ["pages", "highlight", "draw", "sign", "add", "tools", "read", "undo", "find"];
/** What it was before there was a toolbox: whoever kept that gets the new button, too. */
const BEFORE = "pages,highlight,draw,sign,add,read,undo,find";
export const buttons = (saved?: string[]) =>
  Array.isArray(saved) && saved.join() !== BEFORE
    ? [...new Set(saved)].filter((id) => BUTTONS[id])
    : [...FIRST];

const PLACES: Record<Toolbar, string> = {
  bar: "Bar at the top",
  left: "Floating on the left",
  right: "Floating on the right",
};
export const toolbar = (saved?: string): Toolbar =>
  saved && Object.hasOwn(PLACES, saved) ? (saved as Toolbar) : "bar";

/** `changed` saves the settings and tells the open PDFs. */
export function buttonSettings(el: HTMLElement, settings: DarklineSettings, changed: () => void) {
  new Setting(el)
    .setName("Toolbar position on tablets")
    .setDesc(
      "Floating leaves the full height to the page. Tap the page to hide or show the toolbar. Narrow panes and phones always use the bars.",
    )
    .addDropdown((d) =>
      d
        .addOptions(PLACES)
        .setValue(settings.toolbar)
        .onChange((v) => {
          settings.toolbar = toolbar(v);
          changed();
        }),
    );
  const box = el.createDiv({ cls: "dl-buttons" });
  const draw = () => {
    box.empty();
    const shown = settings.buttons,
      set = (list: string[]) => {
        settings.buttons = list;
        changed();
        draw();
      };
    new Setting(box)
      .setName("Toolbar on phones and tablets")
      .setHeading()
      .setDesc(
        "Which buttons are shown, and in what order. The rest stays within reach under ⋯ and Add. On a phone the tools sit in the bar at the bottom, which has room for six.",
      )
      .addExtraButton((b) =>
        b
          .setIcon("rotate-ccw")
          .setTooltip("Reset")
          .onClick(() => set([...FIRST])),
      );
    const row = (id: string, on: boolean, i = 0) => {
      const [name, icon] = BUTTONS[id],
        s = new Setting(box).setClass("dl-button-row"),
        move = (by: number) => {
          const l = [...shown];
          l.splice(i, 1);
          l.splice(i + by, 0, id);
          set(l);
        };
      s.setName(name);
      s.nameEl.prepend(createSpan({ cls: "dl-button-icon" }, (e) => setIcon(e, icon)));
      if (on) {
        s.addExtraButton((b) =>
          b
            .setIcon("chevron-up")
            .setTooltip("Move forward")
            .setDisabled(i === 0)
            .onClick(() => move(-1)),
        );
        s.addExtraButton((b) =>
          b
            .setIcon("chevron-down")
            .setTooltip("Move back")
            .setDisabled(i === shown.length - 1)
            .onClick(() => move(1)),
        );
      }
      s.addToggle((t) =>
        t.setValue(on).onChange((v) => set(v ? [...shown, id] : shown.filter((x) => x !== id))),
      );
    };
    for (const [i, id] of shown.entries()) row(id, true, i);
    for (const id of Object.keys(BUTTONS)) if (!shown.includes(id)) row(id, false);
  };
  draw();
  new Setting(el)
    .setName("Toolbar on the desktop")
    .setDesc(
      "Right-click the toolbar above a PDF and choose Customize toolbar. Your choice is kept in this vault.",
    );
}
