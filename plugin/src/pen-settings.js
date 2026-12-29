// What the pen remembers: a colour and a width for each tool, the pinned colours and widths.
export const PALETTE = ["#000000", "#868e96", "#e03131", "#f08c00", "#ffd43b", "#2f9e44", "#1971c2", "#9c36b5"];
export const WIDTHS = { pen: [0.3, 12], mark: [4, 40], erase: [2, 40] };
const START = { pen: [1, 1.8, 3, 5], mark: [8, 12, 18, 26], erase: [4, 8, 16, 28] };
export function penSettings(saved = {}) {
  const old = typeof saved.color === "string" ? { color: { pen: saved.color }, width: { pen: saved.width } } : saved;
  const tool = saved.tool === "mark" ? "mark" : "pen"; // never start by erasing
  return {
    tool, color: { pen: "#000000", mark: "#ffd43b", ...old.color }, width: { pen: 1.8, mark: 12, erase: 8, ...old.width },
    widths: Object.fromEntries(Object.keys(START).map((t) => [t, saved.widths?.[t]?.length ? saved.widths[t] : [...START[t]]])),
    palette: saved.palette?.length ? saved.palette : [...PALETTE], space: saved.space === "oklch" ? "oklch" : "hsv", pressure: saved.pressure ?? 1,
  };
}
