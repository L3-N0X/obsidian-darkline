import type { SaveOptions } from "../types";

const H = globalThis.__DL_HOST,
  BASE = (globalThis.__DL_BASE = H.base);
// Moved to another place in the window, a frame loads anew: what the last page in it left is dead.
H.wake = H.halt = H.place = undefined;
// Obsidian adds these to its own windows. It needs them here, too: a dialog that opens while the PDF has the
// keyboard gives it back as it closes, and fails halfway on an element without them.
Node.prototype.instanceOf = function (this: Node, type: { new (): object; name: string }) {
  const own = (globalThis as unknown as Record<string, new () => object>)[type.name];
  return this instanceof type || (!!own && this instanceof own);
} as Node["instanceOf"];
Object.defineProperties(Node.prototype, { win: { get: () => window }, doc: { get: () => document } });
Element.prototype.hasClass = function (name) {
  return this.classList.contains(name);
};
// First, before the pen keeps it. A tap that closes one of Obsidian's menus does nothing else; the pen writes on.
const spent = new Set<number>();
for (const type of ["pointerdown", "pointermove", "pointerup", "pointercancel"] as const)
  addEventListener(
    type,
    (e) => {
      if (type === "pointerdown" && H.press?.() && e.pointerType !== "pen") spent.add(e.pointerId);
      if (!spent.has(e.pointerId)) return;
      e.stopImmediatePropagation();
      if (type === "pointerup" || type === "pointercancel") spent.delete(e.pointerId);
    },
    { capture: true, passive: true },
  );
// A frame at a large tablet's full density is 4.6 million pixels, too many to scroll smoothly: the
// quality setting says how many to draw.
const full = devicePixelRatio,
  budget = H.pixels ? Math.sqrt(H.pixels / (innerWidth * innerHeight)) : full;
const most = Math.min(full, Math.max(1, budget));
if (most < full)
  Object.defineProperty(globalThis, "devicePixelRatio", { get: () => most, configurable: true });
H.fullScale = full;
/** A path within Darkline's build; null for anything else. */
const rel = (from: RequestInfo | URL): string | null => {
  const u = (from instanceof Request ? from.url : String(from)).split("?")[0];
  return u.startsWith(BASE) ? u.slice(BASE.length).replace(/^\.\//, "") : null;
};
const mime = (p: string) =>
  p.endsWith(".wasm")
    ? "application/wasm"
    : p.endsWith(".js")
      ? "text/javascript"
      : "application/octet-stream";
const of = globalThis.fetch.bind(globalThis);
globalThis.fetch = async (u, o) => {
  const p = rel(u);
  if (p === null) return of(u, o);
  H.log("asset", p);
  try {
    return new Response(await H.read(/^ocr[_-]/.test(p) ? "ocr/" + p : p), {
      headers: { "content-type": mime(p) },
    });
  } catch {
    return new Response("", { status: 404 });
  }
};
globalThis.Worker = class extends Worker {
  constructor(u: string | URL, o?: WorkerOptions) {
    const p = rel(u);
    H.log("worker", String(u));
    super(p === null ? u : H.worker(p), o);
  }
};
Object.defineProperty(globalThis, "launchQueue", {
  value: {
    setConsumer(f: (launch: object) => void) {
      f({ files: [{ getFile: async () => new File([await H.pdf()], H.name) }] });
    },
  },
});
(globalThis as { showSaveFilePicker?: unknown }).showSaveFilePicker = async (o?: SaveOptions) => ({
  kind: "file",
  name: o?.suggestedName ?? H.name,
  queryPermission: async () => "granted",
  requestPermission: async () => "granted",
  getFile: async () => new File([await H.pdf()], H.name),
  createWritable: async () => {
    const parts: BlobPart[] = [],
      other = o?.suggestedName && o.suggestedName !== H.name;
    return {
      write: async (d: BlobPart | { data: BlobPart }) => {
        const x = typeof d === "object" && "data" in d ? d.data : d;
        parts.push(typeof x === "string" ? x : (x as Uint8Array<ArrayBuffer>).slice()); // a copy: wasm memory moves on
      },
      truncate: async () => {},
      seek: async () => {},
      abort: async () => {},
      close: async () => {
        const b = await new Blob(parts).arrayBuffer();
        return other ? H.saveAs(o, b) : H.save(b);
      },
    };
  },
});
// Edits are saved as they rest, and a prompt to stay would keep Obsidian's own window from closing.
let asking = false;
addEventListener(
  "beforeunload",
  (e) => {
    if (asking) return;
    H.flush?.();
    e.stopImmediatePropagation();
  },
  { capture: true },
);
// The prompt tells whether there is something to save, though.
H.dirty = () => {
  const leave = new Event("beforeunload", { cancelable: true });
  asking = true;
  dispatchEvent(leave);
  asking = false;
  return leave.defaultPrevented;
};
if (H.bottom) {
  const s = document.createElement("style");
  s.id = "__inset";
  s.textContent = `body > div[style*="safe-area"]{padding-bottom:${H.bottom}px !important}`;
  document.head.append(s);
}
// Palm rejection: the UI framework drops a pen stroke when any finger lands, so fingers are held
// back while the pen is down and just after. A palm already resting is cancelled as the pen lands.
const pen = { id: null as number | null, last: -1e9 },
  live = new Map<number, PointerEvent>(),
  held = new Set<number>(),
  PALM = 400;
export const fake = (type: string, e: PointerEvent, over?: PointerEventInit) => {
  const n = new PointerEvent(type, {
    bubbles: true,
    cancelable: true,
    composed: true,
    pointerId: e.pointerId,
    pointerType: e.pointerType,
    clientX: e.clientX,
    clientY: e.clientY,
    isPrimary: e.isPrimary,
    ...over,
  });
  n.__dl = true;
  e.target?.dispatchEvent(n);
};
for (const type of [
  "pointerover",
  "pointerdown",
  "pointermove",
  "pointerup",
  "pointercancel",
  "pointerout",
] as const)
  addEventListener(
    type,
    (e) => {
      if (e.__dl) return;
      const end = type === "pointerup" || type === "pointercancel";
      if (e.pointerType === "pen") {
        if (type === "pointerdown") {
          pen.id = e.pointerId;
          for (const [id, t] of live) {
            held.add(id);
            fake("pointercancel", t);
          }
          live.clear();
          H.log("pen", e.pressure);
        }
        if (pen.id === null) return;
        pen.last = performance.now();
        if (end) pen.id = null;
        // The framework ignores a cancelled pen and would wait for its lift for ever.
        if (type === "pointercancel") {
          H.log("pencancel");
          fake("pointerup", e, { button: 0, buttons: 0 });
        }
      } else if (e.pointerType === "touch") {
        if (type === "pointerdown" && (pen.id !== null || performance.now() - pen.last < PALM)) {
          held.add(e.pointerId);
          H.log("palm");
        }
        if (held.has(e.pointerId)) {
          e.stopImmediatePropagation();
          if (end) held.delete(e.pointerId);
          return;
        }
        if (type === "pointerdown" || (type === "pointermove" && live.has(e.pointerId)))
          live.set(e.pointerId, e);
        if (end) live.delete(e.pointerId);
      }
    },
    { capture: true },
  );
addEventListener("runepresent", () => H.log("present"), { once: true });
// The first scroll makes the GPU build what it needs, a second's freeze: do it as the file opens.
addEventListener(
  "runepresent",
  () =>
    setTimeout(() => {
      const c = document.querySelector("canvas"),
        w = (d: number) =>
          c?.dispatchEvent(
            new WheelEvent("wheel", {
              bubbles: true,
              cancelable: true,
              clientX: innerWidth / 2,
              clientY: innerHeight / 2,
              deltaY: d,
            }),
          );
      w(24);
      setTimeout(() => {
        w(-200);
        H.log("warm");
      }, 120);
    }, 250),
  { once: true },
);
addEventListener("visibilitychange", () => {
  if (document.hidden) H.flush?.();
});
addEventListener("error", (e) => H.log("error", String(e.message)));
addEventListener("unhandledrejection", (e) => H.log("reject", String(e.reason)));
// Points out the highlight a link led to, once the page has come to rest.
H.flash = (m) => {
  if (!H.place) return;
  let last = "",
    still = 0;
  const f = (): void => {
    const v = H.place!(),
      k = v.join();
    still = k === last ? still + 1 : 0;
    last = k;
    if (still < 3) return void requestAnimationFrame(f);
    for (let i = 1; i + 4 < v.length; i += 5)
      if (v[i] === m.page) {
        const [x0, y0, x1, y1] = [...m.rect],
          z = v[0],
          d = document.createElement("div");
        d.style.cssText = `position:fixed;pointer-events:none;z-index:2147483646;left:${v[i + 1] + x0 * z - 6}px;top:${v[i + 2] + y0 * z - 6}px;width:${(x1 - x0) * z + 12}px;height:${(y1 - y0) * z + 12}px;border-radius:8px;box-sizing:border-box;border:3px solid ${H.theme.accent}`;
        document.body.append(d);
        d.animate(
          [
            { opacity: 0, transform: "scale(1.08)" },
            { opacity: 1, transform: "none", offset: 0.15 },
            { opacity: 1, offset: 0.7 },
            { opacity: 0 },
          ],
          1800,
        ).onfinish = () => d.remove();
      }
  };
  requestAnimationFrame(f);
};
