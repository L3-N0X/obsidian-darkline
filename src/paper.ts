// Paper to write on: ruled pages, made here as PDFs of a few kilobytes. The same lines are the dialog's preview.
export const MM = 72 / 25.4;

export const SIZES: Record<string, [name: string, width: number, height: number]> = {
  a4: ["A4", 595.28, 841.89],
  a3: ["A3", 841.89, 1190.55],
  a5: ["A5", 419.53, 595.28],
  letter: ["Letter", 612, 792],
  legal: ["Legal", 612, 1008],
  tabloid: ["Tabloid", 792, 1224],
};
export const sizes = Object.fromEntries(Object.entries(SIZES).map(([id, [name]]) => [id, name]));
/** Width and height in points. */
export const sized = (id: string, wide: boolean): [number, number] => {
  const [, w, h] = SIZES[id];
  return wide ? [h, w] : [w, h];
};

export type Style = "blank" | "grid" | "dots" | "lines" | "axes" | "music";
/** What each is called, how far apart its lines are at first, in millimetres, and what that is called. */
export const STYLES: Record<Style, { name: string; gap: number; what?: string }> = {
  blank: { name: "Blank", gap: 5 },
  grid: { name: "Squares", gap: 5, what: "Size of the squares" },
  dots: { name: "Dots", gap: 5, what: "Space between the dots" },
  lines: { name: "Lines", gap: 8, what: "Space between the lines" },
  axes: { name: "Coordinate system", gap: 5, what: "Size of the squares" },
  music: { name: "Music", gap: 2, what: "Space between a staff's lines" },
};
/** Whether lines can be this far apart. A staff is four of them high, and has to fit. */
export const fits = (style: Style, gap: number) => gap >= 1 && gap <= (style === "music" ? 10 : 50);

export interface Paper {
  style: Style;
  /** In millimetres. */
  gap: number;
  size: string;
  wide: boolean;
}
/** What was saved, with what is missing or makes no sense filled in. */
export function paper(saved: Partial<Paper> = {}): Paper {
  const style = saved.style && Object.hasOwn(STYLES, saved.style) ? saved.style : "grid";
  const { gap } = saved;
  return {
    style,
    gap: typeof gap === "number" && fits(style, gap) ? gap : STYLES[style].gap,
    size: saved.size && Object.hasOwn(SIZES, saved.size) ? saved.size : "a4",
    wide: saved.wide === true,
  };
}

/** Lines of one look. */
export interface Ink {
  /** How dark, from 0, black, to 1. */
  grey: number;
  width: number;
  /** Round dots this far apart instead of a line. */
  dots?: number;
  /** x0, y0, x1, y1 in points from the top left. */
  lines: [number, number, number, number][];
}

/** From the first place to the last, as many as fit between `from` and `to` and as far from both. */
function spread(from: number, to: number, gap: number): number[] {
  // A hair more, as a length that is a whole number of gaps seldom is one in floating point.
  const n = Math.floor((to - from) / gap + 1e-6);
  const start = from + (to - from - n * gap) / 2;
  return Array.from({ length: n + 1 }, (_, i) => start + i * gap);
}
/** As `spread`, but one is in the middle; without those at the very edge. */
function around(length: number, gap: number): number[] {
  const n = Math.ceil(length / 2 / gap) - 1;
  return Array.from({ length: 2 * n + 1 }, (_, i) => length / 2 + (i - n) * gap);
}

/** What is printed on a sheet of `paper`. */
export function ruling({ style, gap: mm, size, wide }: Paper): Ink[] {
  const [w, h] = sized(size, wide);
  const gap = mm * MM;
  const across = (y: number): Ink["lines"][0] => [0, y, w, y];
  const down = (x: number): Ink["lines"][0] => [x, 0, x, h];
  const squares = {
    grey: 0.8,
    width: 0.4,
    lines: [...around(w, gap).map(down), ...around(h, gap).map(across)],
  };
  switch (style) {
    case "blank":
      return [];
    case "grid":
      return [squares];
    case "dots": {
      const xs = around(w, gap);
      const row = (y: number): Ink["lines"][0] => [xs[0], y, xs[xs.length - 1], y];
      return [{ grey: 0.6, width: 1.1, dots: gap, lines: around(h, gap).map(row) }];
    }
    case "lines": {
      // Room for a heading, and none for half a line at the end.
      const top = 25 * MM;
      const n = Math.floor((h - 10 * MM - top) / gap);
      const lines = Array.from({ length: n + 1 }, (_, i) => across(top + i * gap));
      return [{ grey: 0.7, width: 0.5, lines }];
    }
    case "axes": {
      const [x, y, edge, tip] = [w / 2, h / 2, 10 * MM, 2 * MM];
      const arrows: Ink["lines"] = [
        [edge, y, w - edge, y],
        [w - edge - tip, y - tip / 2, w - edge, y],
        [w - edge - tip, y + tip / 2, w - edge, y],
        [x, h - edge, x, edge],
        [x - tip / 2, edge + tip, x, edge],
        [x + tip / 2, edge + tip, x, edge],
      ];
      return [squares, { grey: 0.3, width: 1, lines: arrows }];
    }
    case "music": {
      const [side, edge] = [12 * MM, 18 * MM];
      // A staff is four gaps high, with six below it for notes and words.
      const tops = spread(edge, h - edge - 4 * gap, 10 * gap);
      const staff = (top: number) =>
        [0, 1, 2, 3, 4].map((i): Ink["lines"][0] => [side, top + i * gap, w - side, top + i * gap]);
      return [{ grey: 0.45, width: 0.5, lines: tops.flatMap(staff) }];
    }
  }
}

const short = (v: number) => String(Math.round(v * 100) / 100);

/** One page of `paper` as a PDF. */
export function pdf(paper: Paper): ArrayBuffer {
  const [w, h] = sized(paper.size, paper.wide);
  // A PDF counts from the bottom; the first line turns that over.
  const draw = [`1 0 0 -1 0 ${short(h)} cm 1 J 1 j`];
  for (const { grey, width, dots, lines } of ruling(paper)) {
    draw.push(`${grey} G ${width} w [${dots ? `0 ${dots.toFixed(4)}` : ""}] 0 d`);
    // Half a dot's width more, or rounding could lose the last one.
    for (const [x0, y0, x1, y1] of lines)
      draw.push(`${short(x0)} ${short(y0)} m ${short(dots ? x1 + width / 2 : x1)} ${short(y1)} l`);
    draw.push("S");
  }
  const content = draw.join("\n");
  const objects = [
    "<</Type/Catalog/Pages 2 0 R>>",
    "<</Type/Pages/Count 1/Kids[3 0 R]>>",
    `<</Type/Page/Parent 2 0 R/MediaBox[0 0 ${w} ${h}]/Resources<<>>/Contents 4 0 R>>`,
    `<</Length ${content.length}>>\nstream\n${content}\nendstream`,
  ];
  let out = "%PDF-1.7\n";
  const at = objects.map((object, i) => {
    const start = out.length;
    out += `${i + 1} 0 obj\n${object}\nendobj\n`;
    return start;
  });
  // The table of objects as a stream: Darkline packs what is written later only into files that have it so, and
  // handwriting takes twice the space otherwise. Each row is a kind, a place and a generation, in hex.
  const row = (kind: number, place: number, generation: number) =>
    [kind, place, generation].map((v, i) => v.toString(16).padStart([2, 8, 4][i], "0")).join("");
  const [table, size] = [out.length, objects.length + 2];
  const rows = [row(0, 0, 0xffff), ...[...at, table].map((place) => row(1, place, 0))].join("\n") + ">";
  out += `${size - 1} 0 obj\n<</Type/XRef/Size ${size}/W[1 4 2]/Root 1 0 R/Filter/ASCIIHexDecode/Length ${rows.length}>>\n`;
  out += `stream\n${rows}\nendstream\nendobj\nstartxref\n${table}\n%%EOF\n`;
  return new TextEncoder().encode(out).buffer;
}

/** What a file may be called everywhere, also inside a link. */
export const clean = (name: string) =>
  name
    .replace(/[\\/:*?"<>|#^[\]]/g, "-")
    .replace(/\.pdf$/i, "")
    .replace(/^[.\s]+|[.\s]+$/g, "");
