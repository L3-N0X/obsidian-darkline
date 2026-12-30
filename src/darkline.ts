// Darkline's own settings. It keeps them as TOML in the browser's storage, which every vault shares: here they
// belong to the vault (`DarklineSettings.darkline`), and an opened PDF is handed them.

/** Where Darkline reads them. */
const KEPT = "reader-app:/:settings:v1";
/** The touch layout has a place of its own for each of these. */
const TOUCH: Record<string, string> = {
  "page-theme": "reader-app:/:dark-pages:v1",
  "page-paper": "reader-app:/:page-paper:v1",
  "page-ink": "reader-app:/:page-ink:v1",
  "preserve-images": "reader-app:/:preserve-images:v1",
};
const TOUCH_APPEARANCE = "reader-app:/:appearance:v1";

type Value = string | boolean;

/** What Darkline does when nothing is set, for those that Obsidian's settings show. */
export const DEFAULTS: Record<string, Value> = {
  "page-theme": "original",
  "page-paper": "#FAF4E8",
  "page-ink": "#3B3026",
  "preserve-images": true,
  "auto-ocr": true,
  scripts: true,
  "smooth-scroll": true,
  "arrow-key-navigation": false,
};

/** What comes from Obsidian, not from the vault's settings. */
export interface Around {
  dark: boolean;
  /** Obsidian's language, as a tag. */
  language: string;
}

/** Where the first table begins: only what is above it is a setting without a table. */
const tables = (toml: string) => {
  const at = toml.search(/^\s*\[/m);
  return at < 0 ? toml.length : at;
};
const line = (key: string) => new RegExp(`^${key}[ \\t]*=[ \\t]*(.*)(?:\\n|$)`, "m");

function find(toml: string, key: string): Value | undefined {
  const text = line(key).exec(toml.slice(0, tables(toml)))?.[1] ?? "";
  const [, a, b, on] = /^(?:"([^"]*)"|'([^']*)'|(true|false)\b)/.exec(text) ?? [];
  return on ? on === "true" : (a ?? b);
}

/** A setting without a table. */
export const get = (toml: string, key: string): Value | undefined => find(toml, key) ?? DEFAULTS[key];

/** The settings with this one changed; as Darkline does, a default is not written. */
export function put(toml: string, key: string, value: Value): string {
  const at = tables(toml);
  const rest = toml.slice(0, at).replace(line(key), "") + toml.slice(at);
  return value === DEFAULTS[key] ? rest : `${key} = ${JSON.stringify(value)}\n${rest}`;
}

/** Gives the vault's settings to Darkline: to PDFs opened from now on, and at once to the desktop layout. */
export function hand(toml: string, { dark, language }: Around): void {
  const store = window.localStorage;
  const appearance = dark ? "dark" : "light";
  // One chosen in Darkline goes first.
  const words = find(toml, "language") === undefined ? `language = "${language}"\n` : "";
  store.setItem(KEPT, `appearance = "${appearance}"\n${words}${toml}`);
  store.setItem(TOUCH_APPEARANCE, appearance);
  for (const [key, place] of Object.entries(TOUCH)) store.setItem(place, String(get(toml, key)));
}

/** The vault's settings after Darkline changed one in its storage; null when that is none of them. */
export function take(
  toml: string,
  { key, newValue }: Pick<StorageEvent, "key" | "newValue">,
  { language }: Pick<Around, "language">,
): string | null {
  if (key === KEPT && newValue !== null) {
    const own = newValue.replace(line("appearance"), "");
    return find(own, "language") === language ? own.replace(line("language"), "") : own;
  }
  const [name] = Object.entries(TOUCH).find(([, place]) => place === key) ?? [];
  if (!name) return null;
  if (name === "preserve-images") return put(toml, name, newValue !== "false");
  return put(toml, name, newValue || DEFAULTS[name]);
}
