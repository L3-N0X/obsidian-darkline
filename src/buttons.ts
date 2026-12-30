// The buttons of the touch layout's bars: which are shown, and in what order. Darkline knows them by these ids (ui/bars.rs).
import type { Toolbar } from "./types";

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

export const PLACES: Record<Toolbar, string> = {
  bar: "Bar at the top",
  left: "Floating on the left",
  right: "Floating on the right",
};
export const toolbar = (saved?: string): Toolbar =>
  saved && Object.hasOwn(PLACES, saved) ? (saved as Toolbar) : "bar";
