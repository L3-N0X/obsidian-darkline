(() => {
  const H = globalThis.__DL_HOST, BASE = globalThis.__DL_BASE = H.base; let consumer;
  // A frame at a large tablet's full density is 4.6 million pixels, too many to scroll smoothly: the
  // quality setting says how many to draw.
  const full = devicePixelRatio, budget = H.pixels ? Math.sqrt(H.pixels / (innerWidth * innerHeight)) : full;
  const most = Math.min(full, Math.max(1, budget));
  if (most < full) Object.defineProperty(globalThis, "devicePixelRatio", { get: () => most, configurable: true });
  H.fullScale = full;
  const rel = (u) => { u = String(u?.url ?? u).split("?")[0]; return u.startsWith(BASE) ? u.slice(BASE.length).replace(/^\.\//, "") : null; };
  const mime = (p) => p.endsWith(".wasm") ? "application/wasm" : p.endsWith(".js") ? "text/javascript" : "application/octet-stream";
  const of = globalThis.fetch.bind(globalThis);
  globalThis.fetch = async (u, o) => { const p = rel(u); if (p === null) return of(u, o); H.log("asset", p); try { return new Response(await H.read(/^ocr[_-]/.test(p) ? "ocr/" + p : p), { headers: { "content-type": mime(p) } }); } catch { return new Response("", { status: 404 }); } };
  const W = globalThis.Worker;
  globalThis.Worker = function (u, o) { const p = rel(u); H.log("worker", String(u)); if (p === null) return new W(u, o); return new W(H.worker(p), o); };
  Object.defineProperty(globalThis, "launchQueue", { value: { setConsumer(f) { f({ files: [{ getFile: async () => new File([await H.pdf()], H.name) }] }); } } });
  globalThis.showSaveFilePicker = async (o) => ({ kind: "file", name: o?.suggestedName ?? H.name, queryPermission: async () => "granted", requestPermission: async () => "granted", getFile: async () => new File([await H.pdf()], H.name),
    createWritable: async () => { const parts = []; return { write: async (d) => { const x = d?.data ?? d; parts.push(x.slice ? x.slice() : x); }, truncate: async () => {}, seek: async () => {}, abort: async () => {}, close: async () => H.save(await new Blob(parts).arrayBuffer()) }; } });
  if (H.bottom) { const s = document.createElement("style"); s.id="__inset"; s.textContent = `body > div[style*="safe-area"]{padding-bottom:${H.bottom}px !important}`; document.head.append(s); }
  // Palm rejection: the UI framework drops a pen stroke when any finger lands, so fingers are held
  // back while the pen is down and just after. A palm already resting is cancelled as the pen lands.
  const pen = { id: null, last: -1e9 }, live = new Map(), held = new Set(), PALM = 400;
  const fake = (type, e, over) => { const n = new PointerEvent(type, { bubbles: true, cancelable: true, composed: true, pointerId: e.pointerId, pointerType: e.pointerType, clientX: e.clientX, clientY: e.clientY, isPrimary: e.isPrimary, ...over }); n.__dl = true; e.target.dispatchEvent(n); };
  for (const type of ["pointerover", "pointerdown", "pointermove", "pointerup", "pointercancel", "pointerout"]) addEventListener(type, (e) => {
    if (e.__dl) return;
    const end = type === "pointerup" || type === "pointercancel";
    if (e.pointerType === "pen") {
      if (type === "pointerdown") { pen.id = e.pointerId; for (const [id, t] of live) { held.add(id); fake("pointercancel", t); } live.clear(); H.log("pen", e.pressure); }
      if (pen.id === null) return;
      pen.last = performance.now();
      if (end) pen.id = null;
      // The framework ignores a cancelled pen and would wait for its lift for ever.
      if (type === "pointercancel") { H.log("pencancel"); fake("pointerup", e, { button: 0, buttons: 0 }); }
    } else if (e.pointerType === "touch") {
      if (type === "pointerdown" && (pen.id !== null || performance.now() - pen.last < PALM)) { held.add(e.pointerId); H.log("palm"); }
      if (held.has(e.pointerId)) { e.stopImmediatePropagation(); if (end) held.delete(e.pointerId); return; }
      if (type === "pointerdown" || (type === "pointermove" && live.has(e.pointerId))) live.set(e.pointerId, e);
      if (end) live.delete(e.pointerId);
    }
  }, { capture: true });
  addEventListener("runepresent", () => H.log("present"), { once: true });
  // The first scroll makes the GPU build what it needs, a second's freeze: do it as the file opens.
  addEventListener("runepresent", () => setTimeout(() => { const c = document.querySelector("canvas"), w = (d) => c.dispatchEvent(new WheelEvent("wheel", { bubbles: true, cancelable: true, clientX: innerWidth / 2, clientY: innerHeight / 2, deltaY: d })); w(24); setTimeout(() => { w(-200); H.log("warm"); }, 120); }, 250), { once: true });
  addEventListener("visibilitychange", () => { if (document.hidden) H.flush?.(); });
  addEventListener("error", (e) => H.log("error", String(e.message)));
  addEventListener("unhandledrejection", (e) => H.log("reject", String(e.reason)));
})();
