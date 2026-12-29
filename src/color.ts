// Colours as the picker needs them: sRGB 0..1 to and from hex, HSV and OKLCH.
/** Three numbers: a colour in any of the spaces. */
export type Color = [number, number, number];

const clamp = (v: number) => Math.min(1, Math.max(0, v));
export const toHex = (c: readonly number[]): string =>
  "#" +
  c
    .map((v) =>
      Math.round(clamp(v) * 255)
        .toString(16)
        .padStart(2, "0"),
    )
    .join("");
export const fromHex = (h: string) => [1, 3, 5].map((i) => parseInt(h.slice(i, i + 2), 16) / 255) as Color;

/** Anything written as a colour: `#e03131`, `e03131`, `#fa0`, `rgb(…)`, `oklch(…)`, a name. Hex, or null. */
export function parse(text: string): string | null {
  const s = text.trim().replace(/^["']|["';]+$/g, ""),
    hex = s.replace(/^#/, "");
  if (/^[0-9a-f]{3,4}$/i.test(hex))
    return ("#" + [...hex.slice(0, 3)].map((c) => c + c).join("")).toLowerCase();
  if (/^([0-9a-f]{6}|[0-9a-f]{8})$/i.test(hex)) return ("#" + hex.slice(0, 6)).toLowerCase();
  const m = s.match(/^oklch\(\s*([\d.]+)(%?)[\s,]+([\d.]+)(%?)[\s,]+([\d.]+)(?:deg)?/i);
  if (m) return toHex(okToRgb([+m[1] / (m[2] ? 100 : 1), +m[3] * (m[4] ? 0.004 : 1), +m[5]]));
  if (
    !s ||
    !CSS.supports("color", s) ||
    /^(inherit|initial|unset|revert|currentcolor|transparent|var)/i.test(s)
  )
    return null;
  const g = createEl("canvas").getContext("2d", { willReadFrequently: true })!;
  g.fillStyle = s;
  g.fillRect(0, 0, 1, 1);
  return toHex([...g.getImageData(0, 0, 1, 1).data].slice(0, 3).map((v) => v / 255));
}

export function rgbToHsv([r, g, b]: Color): Color {
  const v = Math.max(r, g, b),
    d = v - Math.min(r, g, b);
  const h = d === 0 ? 0 : v === r ? ((g - b) / d + 6) % 6 : v === g ? (b - r) / d + 2 : (r - g) / d + 4;
  return [h * 60, v ? d / v : 0, v];
}
export function hsvToRgb([h, s, v]: Color): Color {
  return [5, 3, 1].map((n) => {
    const k = (n + h / 60) % 6;
    return v - v * s * Math.max(0, Math.min(k, 4 - k, 1));
  }) as Color;
}

// OKLab: Björn Ottosson's matrices.
const lin = (v: number) => (v <= 0.04045 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4),
  gam = (v: number) => (v <= 0.0031308 ? 12.92 * v : 1.055 * v ** (1 / 2.4) - 0.055);
export function rgbToOk(c: Color): Color {
  const [r, g, b] = c.map(lin);
  const l = Math.cbrt(0.4122214708 * r + 0.5363325363 * g + 0.0514459929 * b),
    m = Math.cbrt(0.2119034982 * r + 0.6806995451 * g + 0.1073969566 * b),
    s = Math.cbrt(0.0883024619 * r + 0.2817188376 * g + 0.6299787005 * b);
  const A = 1.9779984951 * l - 2.428592205 * m + 0.4505937099 * s,
    B = 0.0259040371 * l + 0.7827717662 * m - 0.808675766 * s;
  return [
    0.2104542553 * l + 0.793617785 * m - 0.0040720468 * s,
    Math.hypot(A, B),
    ((Math.atan2(B, A) * 180) / Math.PI + 360) % 360,
  ];
}
/** Linear light, so out-of-range values say the screen can't show it. */
function okToLinear([L, C, h]: Color): Color {
  const A = C * Math.cos((h * Math.PI) / 180),
    B = C * Math.sin((h * Math.PI) / 180);
  const l = (L + 0.3963377774 * A + 0.2158037573 * B) ** 3,
    m = (L - 0.1055613458 * A - 0.0638541728 * B) ** 3,
    s = (L - 0.0894841775 * A - 1.291485548 * B) ** 3;
  return [
    4.0767416621 * l - 3.3077115913 * m + 0.2309699292 * s,
    -1.2684380046 * l + 2.6097574011 * m - 0.3413193965 * s,
    -0.0041960863 * l - 0.7034186147 * m + 1.707614701 * s,
  ];
}
export const shows = (ok: Color) => okToLinear(ok).every((v) => v > -0.0005 && v < 1.0005);
/** The most chroma the screen can show at this lightness and hue. */
export function maxChroma(L: number, h: number): number {
  let a = 0,
    b = 0.4;
  for (let i = 0; i < 14; i++) {
    const m = (a + b) / 2;
    if (shows([L, m, h])) a = m;
    else b = m;
  }
  return a;
}
/** Lightness and hue are kept; chroma gives way to what the screen can show. */
export function okToRgb([L, C, h]: Color): Color {
  L = clamp(L);
  return okToLinear([L, shows([L, C, h]) ? C : Math.min(C, maxChroma(L, h)), h]).map((v) =>
    clamp(gam(clamp(v))),
  ) as Color;
}
