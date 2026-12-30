// What the pen remembers: a colour and a width for each tool, the pinned colours and widths.
export const PALETTE = [
  "#000000",
  "#868e96",
  "#e03131",
  "#f08c00",
  "#ffd43b",
  "#2f9e44",
  "#1971c2",
  "#9c36b5",
];
export type Tool = "pen" | "mark" | "shape" | "erase";
export type Shape = "line" | "arrow" | "rect" | "ellipse";
export const SHAPES: Shape[] = ["line", "arrow", "rect", "ellipse"];
export interface PenSettings {
  tool: Tool;
  shape: Shape;
  /** Shapes are drawn in the pen's. */
  color: { pen: string; mark: string };
  /** In the page's points. */
  width: Record<Tool, number>;
  /** The pinned ones. */
  widths: Record<Tool, number[]>;
  palette: string[];
  /** What the colour picker mixes in. */
  space: "hsv" | "oklch";
  /** How much pressure changes the thickness, 0 to 1. */
  pressure: number;
}

/** The thinnest and the thickest of each tool. */
export const WIDTHS: Record<Tool, [number, number]> = {
  pen: [0.3, 12],
  mark: [4, 40],
  shape: [0.5, 12],
  erase: [2, 40],
};
const START: Record<Tool, number[]> = {
  pen: [1, 1.8, 3, 5],
  mark: [8, 12, 18, 26],
  shape: [1, 2, 3, 5],
  erase: [4, 8, 16, 28],
};

/** What was saved, with what is missing filled in. */
export function penSettings(
  saved: Partial<Omit<PenSettings, "color" | "width">> & {
    color?: PenSettings["color"] | string;
    width?: PenSettings["width"] | number;
  } = {},
): PenSettings {
  const { color, width } = saved; // the first versions kept one colour and one width
  const colors = typeof color === "string" ? { pen: color } : color;
  const sizes = typeof width === "number" ? { pen: width } : width;
  const widths = (tool: Tool) => (saved.widths?.[tool]?.length ? saved.widths[tool] : [...START[tool]]);
  return {
    tool: saved.tool === "mark" || saved.tool === "shape" ? saved.tool : "pen", // never start by erasing
    shape: saved.shape && SHAPES.includes(saved.shape) ? saved.shape : "line",
    color: { pen: "#000000", mark: "#ffd43b", ...colors },
    width: { pen: 1.8, mark: 12, shape: 2, erase: 8, ...sizes },
    widths: { pen: widths("pen"), mark: widths("mark"), shape: widths("shape"), erase: widths("erase") },
    palette: saved.palette?.length ? saved.palette : [...PALETTE],
    space: saved.space === "oklch" ? "oklch" : "hsv",
    pressure: saved.pressure ?? 1,
  };
}
