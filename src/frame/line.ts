// What a stroke keeps of its points. The PDF holds each of them three times (the line, its pressure and how it
// looks), and a pen gives more than a line needs.

/** x and y in the page's points, and how much of its width the line has there. */
export type Point = [x: number, y: number, width: number];

/** How far a line may be from where it was drawn, in points: a fifth of a pixel at 400 %. */
const NEAR = 0.05;
/** The most points one straight piece stands for; keeps long lines quick to go through. */
const MOST = 64;

const round = (v: number) => Math.round(v * 100) / 100;

/** How far `p` is from the straight piece between `a` and `b`. */
function away(p: Point, a: Point, b: Point) {
  const [dx, dy] = [b[0] - a[0], b[1] - a[1]],
    long = dx * dx + dy * dy,
    t = long && Math.min(1, Math.max(0, ((p[0] - a[0]) * dx + (p[1] - a[1]) * dy) / long));
  return Math.hypot(p[0] - a[0] - dx * t, p[1] - a[1] - dy * t);
}

/**
 * The points a line of this width needs to look the same. The PDF draws straight pieces, each as wide as the
 * middle of its two ends: a piece grows for as long as the line and its edges stay where they were. `zoom` is
 * the one it was written at: small writing on a page brought close keeps more.
 */
export function thin(line: Point[], width: number, zoom: number): Point[] {
  const near = Math.min(NEAR, 0.15 / zoom);
  const straight = (from: number, to: number) => {
    const [a, b] = [line[from], line[to]],
      middle = (a[2] + b[2]) / 2;
    for (let i = from; i <= to; i++)
      if ((Math.abs(line[i][2] - middle) * width) / 2 > near || away(line[i], a, b) > near) return false;
    return true;
  };
  const out = [line[0]];
  for (let from = 0; from < line.length - 1; ) {
    let to = from + 1;
    while (to + 1 < line.length && to - from < MOST && straight(from, to + 1)) to++;
    out.push(line[to]);
    from = to;
  }
  return out.map((p) => p.map(round) as Point);
}
