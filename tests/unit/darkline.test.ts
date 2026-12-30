import { expect, test } from "vitest";
import { get, put, take } from "../../src/darkline";

const KEPT = "reader-app:/:settings:v1";
const TOML = 'version = 1\nauto-ocr = false\nlanguage = "de"\n\n[toolbar]\ntools = ["a"]\nscripts = false\n';

test("reads what is set, and the default of what is not", () => {
  expect(get(TOML, "auto-ocr")).toBe(false);
  expect(get(TOML, "language")).toBe("de");
  expect(get("", "page-theme")).toBe("original");
  expect(get(TOML, "scripts")).toBe(true); // the one in a table is another
});

test("changes one setting and leaves the rest", () => {
  const dark = put(TOML, "page-theme", "dark");
  expect(get(dark, "page-theme")).toBe("dark");
  expect(put(dark, "page-theme", "sepia").match(/page-theme/g)).toHaveLength(1);
  expect(put(dark, "page-theme", "original")).toBe(TOML); // a default is not written
  expect(put(TOML, "scripts", false).endsWith('[toolbar]\ntools = ["a"]\nscripts = false\n')).toBe(true);
});

test("what came from Obsidian does not become the vault's", () => {
  const change = (newValue: string) =>
    take("", { key: KEPT, newValue: `appearance = "dark"\n${newValue}` }, { language: "en" });
  expect(change('language = "en"\nscripts = false\n')).toBe("scripts = false\n");
  expect(change('language = "de"\n')).toBe('language = "de"\n');
});

test("the touch layout's choices join the others", () => {
  const change = (key: string, newValue: string | null) =>
    take(TOML, { key: `reader-app:/:${key}:v1`, newValue }, { language: "en" });
  expect(get(change("dark-pages", "sage")!, "page-theme")).toBe("sage");
  expect(get(change("preserve-images", "false")!, "preserve-images")).toBe(false);
  expect(change("preserve-images", null)).toBe(TOML);
  expect(change("state", "{}")).toBeNull();
});
