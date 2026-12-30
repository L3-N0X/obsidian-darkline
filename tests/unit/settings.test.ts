import { expect, test } from "vitest";
import { BUTTONS, buttons, toolbar } from "../../src/buttons";
import { PALETTE, penSettings } from "../../src/pen-settings";

test("the first versions' single colour and width are kept", () => {
  const pen = penSettings({ color: "#123456", width: 4 });
  expect(pen.color).toEqual({ pen: "#123456", mark: "#ffd43b" });
  expect(pen.width).toEqual({ pen: 4, mark: 12, shape: 2, erase: 8 });
});

test("what was saved stays, what is missing is filled in", () => {
  const pen = penSettings({ palette: ["#abcdef"], pressure: 0, space: "oklch" });
  expect(pen).toMatchObject({ palette: ["#abcdef"], pressure: 0, space: "oklch", tool: "pen" });
  expect(pen.widths.pen.length).toBeGreaterThan(0);
});

test("never starts by erasing", () => expect(penSettings({ tool: "erase" }).tool).toBe("pen"));

test("two vaults don't share their pinned colours", () => {
  penSettings().palette.push("#ffffff");
  expect(penSettings().palette).toEqual(PALETTE);
});

test("the toolbar drops what is unknown or there twice, and may be empty", () => {
  expect(buttons(["draw", "gone", "draw", "find"])).toEqual(["draw", "find"]);
  expect(buttons([])).toEqual([]);
  expect(buttons("pages,highlight,draw,sign,add,read,undo,find".split(","))).toContain("tools");
  expect(buttons().every((id) => id in BUTTONS)).toBe(true);
});

test("the toolbar is a bar unless a side was chosen", () => {
  expect([toolbar("left"), toolbar("right")]).toEqual(["left", "right"]);
  expect([toolbar(), toolbar("gone"), toolbar("toString")]).toEqual(["bar", "bar", "bar"]);
});
