import { expect, test } from "vitest";
import {
  clean,
  fits,
  MM,
  type Paper,
  paper,
  pdf,
  ruling,
  SIZES,
  STYLES,
  type Style,
  sized,
} from "../../src/paper";

const styles = Object.keys(STYLES) as Style[];
const every: Paper[] = styles.flatMap((style) =>
  Object.keys(SIZES).flatMap((size) =>
    [1, STYLES[style].gap, 7.3, 10, 50]
      .filter((gap) => fits(style, gap))
      .flatMap((gap) => [
        { style, size, gap, wide: false },
        { style, size, gap, wide: true },
      ]),
  ),
);

test("every line is on the paper", () => {
  for (const p of every.filter((p) => p.style !== "blank")) {
    const [w, h] = sized(p.size, p.wide);
    for (const { lines } of ruling(p)) {
      expect(lines.length, JSON.stringify(p)).toBeGreaterThan(0);
      for (const [x0, y0, x1, y1] of lines)
        if (Math.min(x0, y0, x1, y1) < 0 || Math.max(x0, x1) > w || Math.max(y0, y1) > h)
          throw new Error(`${JSON.stringify(p)}: ${[x0, y0, x1, y1]}`);
    }
  }
});

test("squares are as large as asked for, and as wide at both edges", () => {
  const [{ lines }] = ruling(paper({ style: "grid", gap: 5 }));
  const xs = lines.filter(([x0, , x1]) => x0 === x1).map(([x]) => x);
  expect(xs[1] - xs[0]).toBeCloseTo(5 * MM);
  expect(xs[0]).toBeCloseTo(SIZES.a4[1] - xs[xs.length - 1]);
  expect(xs[0]).toBeLessThanOrEqual(5 * MM);
});

test("a staff has five lines", () => {
  for (const p of every.filter((p) => p.style === "music")) expect(ruling(p)[0].lines.length % 5).toBe(0);
});

test("the PDF's table says where its objects are", () => {
  for (const p of every) {
    const text = new TextDecoder().decode(pdf(p));
    const table = Number(/startxref\n(\d+)/.exec(text)![1]);
    expect(text.slice(table, table + 8)).toBe("5 0 obj\n");
    const places = [...text.slice(table).matchAll(/^01(\w{8})0000/gm)].map((m) => Number.parseInt(m[1], 16));
    expect(places).toHaveLength(5);
    for (const [i, at] of places.entries()) expect(text.slice(at, at + 8)).toBe(`${i + 1} 0 obj\n`);
    const [, length, content] = /\/Length (\d+)>>\nstream\n([\s\S]*?)\nendstream/.exec(text)!;
    expect(content).toHaveLength(Number(length));
    expect(content).not.toMatch(/NaN|undefined|e-/);
  }
});

test("saved paper that makes no sense is put right", () => {
  expect(paper()).toEqual({ style: "grid", gap: 5, size: "a4", wide: false });
  expect(paper({ style: "music" }).gap).toBe(2);
  expect(paper({ style: "toString" as Style, size: "constructor", gap: 0 })).toEqual(paper());
});

test("names are fit for files and links", () => {
  expect(clean("Maths: [1/2] #3.pdf")).toBe("Maths- -1-2- -3");
  expect(clean(" ..hidden. ")).toBe("hidden");
  expect(clean("...")).toBe("");
});
