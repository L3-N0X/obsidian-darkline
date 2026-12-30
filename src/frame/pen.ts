// The pen: drawn here on its own canvas the moment it moves, handed to Darkline once it rests.
// Darkline redraws a page for every change, far too slow to do between two letters.
import { fromHex } from "../color";
import type { PenState } from "../types";

/** x and y in the page's points, and how much of its width the line has there. */
type Point = [x: number, y: number, width: number];
interface Page {
  x: number;
  y: number;
  w: number;
  h: number;
}
interface Stroke {
  /** The last sample's time and the pen's pointer. */
  t: number;
  id: number;
  erase: boolean;
  /** A highlighter's line: see-through, the same width all along. */
  even: boolean;
  color: string;
  opacity: number;
  width: number;
  style: string;
  page: number;
  at: Page;
  z: number;
  pts: Point[];
}
type Sample = Pick<PointerEvent, "clientX" | "clientY" | "pressure">;

/** What Darkline is told (embed.rs in patches/darkline.patch). */
const Op = { ink: 0, erase: 1, undo: 2, redo: 3, done: 4, first: 5 };

const H = globalThis.__DL_HOST,
  REST = 2500,
  LONGEST = 20000,
  HEADER = 64;
const view = { on: false, undo: false, redo: false };
let pending: Stroke[] = [],
  undone: Stroke[] = [],
  sent: Stroke[] = [],
  queue: number[][] = [],
  cur: Stroke | null = null,
  timer = 0,
  since = 0,
  dpr = 1;
let cv: HTMLCanvasElement | undefined, g: CanvasRenderingContext2D;
// Strokes are kept in their page's own points from the moment the pen lands, so nothing that
// scrolls or zooms before they are handed over can move them.
let place = { key: "", z: 1, pages: new Map<number, Page>() },
  following = false;
function look() {
  const v = H.place?.() ?? [1],
    key = v.join();
  if (key === place.key) return false;
  const pages = new Map<number, Page>();
  for (let i = 1; i + 4 < v.length; i += 5)
    pages.set(v[i], { x: v[i + 1], y: v[i + 2], w: v[i + 3], h: v[i + 4] });
  place = { key, z: v[0], pages };
  return true;
}
function pageAt(x: number, y: number) {
  let best: number | null = null,
    least = Infinity;
  for (const [i, p] of place.pages) {
    const d = Math.hypot(Math.max(p.x - x, 0, x - p.x - p.w), Math.max(p.y - y, 0, y - p.y - p.h));
    if (d < least) {
      least = d;
      best = i;
    }
  }
  return best;
}
// Ink not yet in the page moves with it.
function follow() {
  if (following) return;
  following = true;
  const f = () => {
    if (look()) repaint();
    if (pending.length || sent.length) requestAnimationFrame(f);
    else following = false;
  };
  requestAnimationFrame(f);
}
const pen = H.pen; // pen-settings.js; the menu changes it
const HL = 0.35;
function canvas() {
  if (cv) return;
  cv = document.createElement("canvas");
  cv.style.cssText = "position:fixed;inset:0;width:100%;height:100%;pointer-events:none;z-index:2147483647";
  document.body.append(cv);
  g = cv.getContext("2d", { desynchronized: true })!;
  size();
  addEventListener("resize", () => {
    error = null;
    size();
  });
}
function size() {
  if (!cv) return;
  dpr = Math.min(H.fullScale ?? devicePixelRatio, 2);
  cv.width = Math.round(innerWidth * dpr);
  cv.height = Math.round(innerHeight * dpr);
  g.lineCap = g.lineJoin = "round";
  repaint();
}
const mid = (a: Point, b: Point): Point => [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2, (a[2] + b[2]) / 2];
// Runs f with the canvas in the stroke's page points.
function on_page(s: Stroke, f: () => void) {
  const p = place.pages.get(s.page);
  if (!p) return;
  const k = place.z * dpr;
  g.setTransform(k, 0, 0, k, p.x * dpr, p.y * dpr);
  f();
  g.setTransform(1, 0, 0, 1, 0, 0);
}
// One piece of a line: from the middle of a–b, by way of b, to the middle of b–c.
function piece(s: Stroke, a: Point, b: Point, c: Point) {
  const p = mid(a, b),
    q = mid(b, c);
  g.strokeStyle = s.style;
  g.lineWidth = Math.max(0.4 / place.z, (s.width * (p[2] + q[2])) / 2);
  g.beginPath();
  g.moveTo(p[0], p[1]);
  g.quadraticCurveTo(b[0], b[1], q[0], q[1]);
  g.stroke();
}
// A see-through line is one path, or its joints would show darker.
function whole(s: Stroke) {
  const p = s.pts;
  g.strokeStyle = s.style;
  g.lineWidth = s.width;
  g.beginPath();
  g.moveTo(p[0][0], p[0][1]);
  for (let i = 1; i < p.length - 1; i++) {
    const q = mid(p[i], p[i + 1]);
    g.quadraticCurveTo(p[i][0], p[i][1], q[0], q[1]);
  }
  const l = p[p.length - 1];
  g.lineTo(l[0], l[1]);
  g.stroke();
}
function draw(s: Stroke) {
  on_page(s, () => {
    if (s.even) return whole(s);
    const p = s.pts;
    for (let i = 0; i < p.length; i++)
      piece(s, p[Math.max(0, i - 1)], p[i], p[Math.min(p.length - 1, i + 1)]);
  });
}
function repaint() {
  if (!cv) return;
  look();
  g.clearRect(0, 0, cv.width, cv.height);
  g.save();
  g.beginPath();
  g.rect(0, HEADER * dpr, cv.width, cv.height);
  g.clip(); // not over the top bar
  for (const s of [...sent, ...pending]) draw(s);
  if (cur && !cur.erase) draw(cur);
  g.restore();
}
// The curve as drawn, as points close enough together for the PDF's straight pieces.
function flat(s: Stroke): Point[] {
  const p = s.pts,
    out = [p[0]];
  if (p.length === 1) return [p[0], [p[0][0] + 0.1, p[0][1], p[0][2]]];
  const put = (q: Point) => {
    const l = out[out.length - 1];
    if (Math.hypot(q[0] - l[0], q[1] - l[1]) > 0.8 / s.z) out.push(q);
  };
  for (let i = 1; i < p.length - 1; i++) {
    const a = mid(p[i - 1], p[i]),
      b = p[i],
      c = mid(p[i], p[i + 1]),
      n = Math.min(
        12,
        Math.max(
          1,
          Math.ceil(
            ((Math.hypot(b[0] - a[0], b[1] - a[1]) + Math.hypot(c[0] - b[0], c[1] - b[1])) * s.z) / 3,
          ),
        ),
      );
    for (let k = 1; k <= n; k++) {
      const t = k / n,
        u = 1 - t;
      put([0, 1, 2].map((j) => u * u * a[j] + 2 * u * t * b[j] + t * t * c[j]) as Point);
    }
  }
  out.push(p[p.length - 1]);
  return out;
}
const wake = () => H.wake?.();
const op = (kind: number, s: Stroke | null = null, pts: Point[] = []) => {
  const [r, gr, b] = fromHex(s?.color ?? "#000000");
  queue.push([kind, pts.length, s?.page ?? 0, s?.width ?? 0, r, gr, b, s?.opacity ?? 1, ...pts.flat()]);
};
function flush() {
  clearTimeout(timer);
  if (!pending.length) return;
  for (const s of pending)
    op(
      Op.ink,
      s,
      flat(s).map((p) => [p[0], p[1], s.even ? 1 : Math.min(0.999, p[2])]),
    );
  sent.push(...pending);
  pending = [];
  undone = [];
  H.touched = parent.performance.now();
  H.log("flush", sent.length);
  wake();
  tell();
}
const later = () => {
  clearTimeout(timer);
  timer = window.setTimeout(() => {
    if (!cur) flush();
  }, REST);
};
H.inkTake = () => {
  if (!queue.length) return new Float64Array(0);
  const all = Float64Array.from(queue.flat());
  queue = [];
  const gone = sent.slice(); // Darkline paints these from its next frame on.
  requestAnimationFrame(() =>
    requestAnimationFrame(() =>
      requestAnimationFrame(() => {
        sent = sent.filter((s) => !gone.includes(s));
        repaint();
      }),
    ),
  );
  return all;
};
let told = "";
const tell = () => {
  if (!cv) return; // the desktop layout draws by itself and tells the plugin so
  const s: PenState = {
      on: view.on,
      undo: view.undo || pending.length > 0,
      redo: undone.length > 0 || (view.redo && !pending.length),
    },
    k = JSON.stringify(s);
  if (k !== told) {
    told = k;
    H.penState?.(s);
  }
};
H.inkView = (v) => {
  const on = v[0] === 1;
  if (on) canvas();
  if (view.on && !on) flush();
  Object.assign(view, { on, undo: v[1] === 1, redo: v[2] === 1 });
  tell();
};
H.penUndo = () => {
  if (pending.length) {
    undone.push(pending.pop()!);
    repaint();
    later();
  } else {
    op(Op.undo);
    H.touched = parent.performance.now();
    wake();
  }
  tell();
};
H.penRedo = () => {
  if (undone.length) {
    pending.push(undone.pop()!);
    repaint();
    follow();
    later();
  } else {
    op(Op.redo);
    H.touched = parent.performance.now();
    wake();
  }
  tell();
};
H.penDone = () => {
  flush();
  op(Op.done);
  wake();
};
H.flush = flush;
H.unsaved = () => pending.length > 0 || queue.length > 0 || !!cur;
// Light smoothing of the hand, and a touch of a curve on pressure so light writing stays visible.
const press = (p: number) => 1 + (0.3 + 0.7 * Math.min(1, Math.max(0, p)) ** 0.8 - 1) * pen.pressure;
function add(cur: Stroke, e: Sample) {
  const at = cur.at,
    x = (e.clientX - at.x) / cur.z,
    y = (e.clientY - at.y) / cur.z,
    l = cur.pts[cur.pts.length - 1],
    k = 0.7;
  const p: Point = [
    l[0] + (x - l[0]) * k,
    l[1] + (y - l[1]) * k,
    e.pressure > 0 ? l[2] + (press(e.pressure) - l[2]) * 0.4 : l[2],
  ];
  if (Math.hypot(p[0] - l[0], p[1] - l[1]) * cur.z < 0.35) return;
  cur.pts.push(p);
  const n = cur.pts.length;
  if (cur.erase) {
    on_page(cur, () => {
      g.fillStyle = "rgba(128,128,128,.25)";
      g.beginPath();
      g.arc(p[0], p[1], cur.width, 0, 7);
      g.fill();
    });
    return;
  }
  if (cur.even) return; // drawn whole, below
  if (n > 2) on_page(cur, () => piece(cur, cur.pts[n - 3], cur.pts[n - 2], cur.pts[n - 1]));
}
// "pointerrawupdate" is the pen's position a frame early, but Chromium gives it in the top
// window's coordinates, not this frame's. "pointermove" repeats the same samples in the right
// ones: the difference is the error. Until one pair has been seen, moves alone draw.
let early: PointerEvent | null = null,
  error: [number, number] | null = null;
const near = (a: number, b: number) => Math.abs(a - b) < 0.05;
function samples(e: PointerEvent) {
  const c = e.getCoalescedEvents?.() ?? [];
  return c.length ? c : [e];
}
function take(cur: Stroke, list: PointerEvent[], x: number, y: number) {
  for (const s of list) {
    if (s.timeStamp <= cur.t) continue;
    cur.t = s.timeStamp;
    add(cur, { clientX: s.clientX - x, clientY: s.clientY - y, pressure: s.pressure });
  }
  if (cur.even && !cur.erase) repaint();
}
function ahead(cur: Stroke, e: PointerEvent) {
  const c = samples(e);
  early = c[c.length - 1];
  if (error) take(cur, c, error[0], error[1]);
}
function move(cur: Stroke, e: PointerEvent) {
  const c = samples(e),
    l = c[c.length - 1];
  if (early && near(early.timeStamp, l.timeStamp))
    error = [early.clientX - l.clientX, early.clientY - l.clientY];
  take(cur, c, 0, 0);
  H.stat?.push(performance.now() - e.timeStamp);
}
const raw = "onpointerrawupdate" in globalThis;
const on = (type: string, f: (e: PointerEvent) => void) =>
  addEventListener(type, f as EventListener, { capture: true, passive: false });
/** The stroke this event belongs to, if it is the pen that draws. */
const mine = (e: PointerEvent) =>
  cur && e.pointerId === cur.id && e.pointerType === "pen" && !e.__dl ? cur : null;
const eat = (e: PointerEvent) => {
  e.preventDefault();
  e.stopImmediatePropagation();
};
on("pointerdown", (e) => {
  if (e.__dl) return;
  if (e.pointerType === "touch") {
    if (pending.length) later();
    return;
  }
  if (e.pointerType !== "pen" || !view.on) return;
  if (e.clientY < HEADER) {
    flush();
    return;
  }
  H.halt?.();
  look();
  const page = pageAt(e.clientX, e.clientY);
  if (page === null) return;
  eat(e);
  clearTimeout(timer);
  undone = [];
  const at = place.pages.get(page)!,
    z = place.z;
  const erase = pen.tool === "erase" || (e.buttons & 34) !== 0,
    even = pen.tool === "mark";
  if (erase) flush();
  const color = pen.color[even ? "mark" : "pen"],
    opacity = even ? HL : 1,
    [r, gr, b] = fromHex(color).map((v) => Math.round(v * 255));
  early = null;
  cur = {
    t: e.timeStamp,
    id: e.pointerId,
    erase,
    even,
    color,
    opacity,
    width: pen.width[erase ? "erase" : even ? "mark" : "pen"] / (erase ? 2 : 1),
    style: `rgba(${r},${gr},${b},${opacity})`,
    page,
    at,
    z,
    pts: [[(e.clientX - at.x) / z, (e.clientY - at.y) / z, press(e.pressure)]],
  };
  if (!pending.length) since = performance.now();
  if (!H.penDown) {
    H.penDown = true;
    op(Op.first);
    wake();
  }
});
if (raw)
  on("pointerrawupdate", (e) => {
    const s = mine(e);
    if (s) {
      ahead(s, e);
      e.stopImmediatePropagation();
    }
  });
on("pointermove", (e) => {
  const s = mine(e);
  if (s) {
    move(s, e);
    eat(e);
  }
});
for (const t of ["pointerup", "pointercancel"])
  on(t, (e) => {
    const s = mine(e);
    if (!s) return;
    eat(e);
    if (t === "pointerup" && s.pts.length > 1)
      add(s, { clientX: e.clientX, clientY: e.clientY, pressure: 0 });
    cur = null;
    H.touched = parent.performance.now();
    if (s.erase) {
      op(Op.erase, s, s.pts);
      wake();
      repaint();
      return;
    }
    pending.push(s);
    if (s.even) repaint();
    else {
      const p = s.pts,
        n = p.length;
      on_page(s, () => piece(s, p[Math.max(0, n - 2)], p[n - 1], p[n - 1]));
      if (n < 3) draw(s);
    }
    follow();
    if (performance.now() - since > LONGEST) flush();
    else later();
    tell();
  });
