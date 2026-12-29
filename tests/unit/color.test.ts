import { expect, test } from "vitest";
import {
  type Color,
  fromHex,
  hsvToRgb,
  maxChroma,
  okToRgb,
  parse,
  rgbToHsv,
  rgbToOk,
  shows,
  toHex,
} from "../../src/color";

const SOME = ["#000000", "#ffffff", "#e03131", "#ffd43b", "#2f9e44", "#1971c2", "#808080", "#010203"];

test.each(SOME)("%s survives HSV and OKLCH", (hex) => {
  expect(toHex(hsvToRgb(rgbToHsv(fromHex(hex))))).toBe(hex);
  expect(toHex(okToRgb(rgbToOk(fromHex(hex))))).toBe(hex);
});

test.each([
  ["#e03131", "#e03131"],
  ["  E64980 ", "#e64980"],
  ["#0af", "#00aaff"],
  ["#11223344", "#112233"],
  ['"#fff";', "#ffffff"],
  ["oklch(100% 0 0)", "#ffffff"],
  ["oklch(0.628 0.2577 29.23)", "#ff0000"],
])("reads %s", (text, hex) => expect(parse(text)).toBe(hex));

test("matches known values", () => {
  expect(rgbToHsv([1, 0, 0])).toEqual([0, 1, 1]);
  const [l, c, h] = rgbToOk([1, 0, 0]);
  expect(l).toBeCloseTo(0.628, 3);
  expect(c).toBeCloseTo(0.2577, 3);
  expect(h).toBeCloseTo(29.23, 1);
});

test("a colour the screen can't show gives up chroma, not lightness or hue", () => {
  const wanted: Color = [0.7, 0.4, 150];
  expect(shows(wanted)).toBe(false);
  const [l, c, h] = rgbToOk(okToRgb(wanted));
  expect(l).toBeCloseTo(0.7, 2);
  expect(c).toBeCloseTo(maxChroma(0.7, 150), 2);
  expect(h).toBeCloseTo(150, 0);
});
