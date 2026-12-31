import { expect, test } from "vitest";
import { type Point, thin } from "../../src/frame/line";

/** Loops like handwriting's, as wide as the pen presses. */
const loops = Array.from({ length: 400 }, (_, i): Point => {
  const t = i / 12;
  return [50 + i / 5 + 4 * Math.cos(t), 80 + 6 * Math.sin(t), 0.6 + 0.3 * Math.sin(t / 2)];
});

test("a straight line of one width needs few points", () => {
  const line = Array.from({ length: 101 }, (_, i): Point => [i, i / 2, 1]);
  expect(thin(line, 2, 1).length).toBeLessThan(5);
});

test("a thinned line stays where it was, and as wide", () => {
  const width = 2;
  const out = thin(loops, width, 1);
  expect(out.length).toBeLessThan(loops.length / 2);
  for (const [x, y, w] of loops) {
    // The piece of the thinned line that is closest.
    const off = out.slice(1).map((b, i) => {
      const a = out[i];
      const [dx, dy] = [b[0] - a[0], b[1] - a[1]];
      const t = Math.min(1, Math.max(0, ((x - a[0]) * dx + (y - a[1]) * dy) / (dx * dx + dy * dy)));
      return Math.hypot(x - a[0] - dx * t, y - a[1] - dy * t, (((a[2] + b[2]) / 2 - w) * width) / 2);
    });
    expect(Math.min(...off)).toBeLessThan(0.09); // both ways at once, and rounded
  }
});

test("writing brought close keeps more", () => {
  expect(thin(loops, 2, 8).length).toBeGreaterThan(thin(loops, 2, 1).length);
});

test("the ends stay, and a dot stays a dot", () => {
  const out = thin(loops, 2, 1);
  const cents = (p: Point) => p.map((v) => Math.round(v * 100) / 100);
  expect(out[0]).toEqual(cents(loops[0]));
  expect(out[out.length - 1]).toEqual(cents(loops[loops.length - 1]));
  expect(
    thin(
      [
        [1, 2, 0.5],
        [1.1, 2, 0.5],
      ],
      2,
      1,
    ),
  ).toHaveLength(2);
});
