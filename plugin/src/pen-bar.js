// The pen's menu, in Obsidian's own elements and colours so themes and snippets reach it.
import { setIcon } from "obsidian";
import { fromHex, hsvToRgb, maxChroma, okToRgb, parse, rgbToHsv, rgbToOk, toHex } from "./color.js";
import { WIDTHS } from "./pen-settings.js";

const TOOLS = [["pen", "pencil", "Pen"], ["mark", "highlighter", "Highlighter"], ["erase", "eraser", "Eraser"]];
const round = (v, n) => Math.round(v * 10 ** n) / 10 ** n;

export class PenBar {
  /** `actions`: undo, redo, done. `changed` is called when something worth saving did. */
  constructor(parent, pen, actions, changed) {
    Object.assign(this, { parent, pen, actions, changed });
    this.bar = parent.createDiv({ cls: "dl-pen", attr: { role: "toolbar", "aria-label": "Pen" } });
    // Obsidian opens its side panels on a swipe; not from here.
    for (const t of ["touchstart", "touchmove"]) this.bar.addEventListener(t, (e) => e.stopPropagation(), { passive: true });
    this.can = { undo: false, redo: false }; this.fit = new ResizeObserver(() => this.draw()); this.fit.observe(parent); this.hide(); this.draw();
  }
  remove() { this.close(); this.fit.disconnect(); this.bar.remove(); }
  hide() { this.bar.hide(); this.close(); }
  state({ on, undo, redo }) { this.can = { undo, redo }; this.bar.toggle(on); if (!on) this.close(); this.undo?.toggleAttribute("disabled", !undo); this.redo?.toggleAttribute("disabled", !redo); }

  draw() {
    this.parent.toggleClass("dl-short", this.parent.clientHeight < 500);
    const { bar, pen } = this, erase = pen.tool === "erase", room = this.parent.clientWidth, wide = room >= 720;
    const key = JSON.stringify([pen.tool, pen.color, pen.width, pen.widths, pen.palette, wide, Math.floor(room / 48), this.panel?.kind]); if (key === this.key) return; this.key = key;
    bar.empty(); bar.toggleClass("is-wide", wide);
    const button = (parent, icon, label, act, on) => { const b = parent.createEl("button", { cls: "dl-b", attr: { "aria-label": label, ...(on === undefined ? {} : { "aria-pressed": String(on) }) } }); if (icon) setIcon(b, icon); b.toggleClass("is-active", !!on); b.onclick = act; return b; };
    const group = (cls = "") => bar.createDiv({ cls: `dl-group ${cls}` });
    const tools = group(); for (const [id, icon, label] of TOOLS) button(tools, icon, label, () => { pen.tool = id; if (this.panel?.kind === "color" && id === "erase") this.close(); else if (this.panel) this.open(this.panel.kind); this.save(); }, pen.tool === id);
    if (wide && !erase) {
      const colors = group("dl-colors"), most = Math.max(4, Math.floor((room - 520) / 38));
      const now = pen.color[pen.tool], list = pen.palette.slice(0, most);
      list.forEach((c, i) => { const b = this.swatch(colors, c, c === now); b.onclick = () => (c === now ? this.toggle("color", i) : this.pick(c)); this.hold(b, () => { this.pick(c); this.open("color", i); }); });
      const own = this.swatch(colors, list.includes(now) ? null : now, !list.includes(now)); own.setAttr("aria-label", "Colours"); own.onclick = () => this.toggle("color");
    } else if (!erase) { const b = this.swatch(group(), pen.color[pen.tool], this.panel?.kind === "color"); b.addClass("is-large"); b.setAttr("aria-label", "Colour"); b.onclick = () => this.toggle("color"); }
    const sizes = group("dl-sizes");
    if (wide) pen.widths[pen.tool].forEach((w, i) => { const b = button(sizes, null, `${w} pt`, () => (pen.width[pen.tool] === w ? this.toggle("size", i) : (pen.width[pen.tool] = w, this.save())), pen.width[pen.tool] === w); this.dot(b, w); this.hold(b, () => { pen.width[pen.tool] = w; this.open("size", i); }); });
    const size = button(sizes, wide ? "sliders-horizontal" : null, "Thickness", () => this.toggle("size"), this.panel?.kind === "size"); if (!wide) this.dot(size, pen.width[pen.tool]);
    const end = group(); this.undo = button(end, "undo-2", "Undo", () => this.actions.undo()); this.redo = button(end, "redo-2", "Redo", () => this.actions.redo()); button(end, "check", "Done", () => { this.close(); this.actions.done(); }).addClass("dl-done");
    this.undo.toggleAttribute("disabled", !this.can.undo); this.redo.toggleAttribute("disabled", !this.can.redo);
  }
  swatch(parent, color, on) { const b = parent.createEl("button", { cls: "dl-swatch", attr: { "aria-label": color ?? "Colours", "aria-pressed": String(!!on) } }); b.toggleClass("is-active", !!on); const d = b.createDiv(); if (color) d.style.background = color; else d.addClass("dl-any"); return b; }
  dot(b, w) { const [least, most] = WIDTHS[this.pen.tool], d = b.createDiv({ cls: "dl-dot" }), px = 4 + 16 * Math.sqrt((w - least) / (most - least)); d.style.width = d.style.height = `${px}px`; }
  // A long press or right-click edits what a tap uses.
  hold(el, act) { let t; el.addEventListener("pointerdown", () => { t = setTimeout(() => { el.onclick = null; act(); }, 450); }); for (const n of ["pointerup", "pointerleave", "pointercancel"]) el.addEventListener(n, () => clearTimeout(t)); el.addEventListener("contextmenu", (e) => { e.preventDefault(); clearTimeout(t); act(); }); }
  pick(c) { this.pen.color[this.pen.tool === "mark" ? "mark" : "pen"] = c; this.save(); }
  save() { this.draw(); this.changed(); }

  toggle(kind, slot) { if (this.panel?.kind === kind && (slot === undefined || slot === this.panel.slot)) this.close(); else this.open(kind, slot); }
  close() { if (!this.panel) return; this.panel.el.remove(); document.removeEventListener("pointerdown", this.panel.away, true); this.panel = null; this.draw(); }
  open(kind, slot) {
    if (this.panel) { this.panel.el.remove(); document.removeEventListener("pointerdown", this.panel.away, true); }
    const el = this.parent.createDiv({ cls: `dl-panel dl-panel-${kind}`, attr: { role: "dialog" } });
    for (const t of ["touchstart", "touchmove"]) el.addEventListener(t, (e) => e.stopPropagation(), { passive: true });
    const away = (e) => { if (!el.contains(e.target) && !this.bar.contains(e.target)) this.close(); }; document.addEventListener("pointerdown", away, true);
    this.panel = { kind, slot, el, away }; this.draw(); if (kind === "color") this.colors(el, slot); else this.sizes(el, slot);
  }

  /** A track or area to drag in; `move` gets 0..1 across and down. Arrow keys nudge. */
  drag(el, label, move, step) {
    el.tabIndex = 0; el.setAttrs({ role: "slider", "aria-label": label });
    const at = (e) => { const r = el.getBoundingClientRect(); move(Math.min(1, Math.max(0, (e.clientX - r.x) / r.width)), Math.min(1, Math.max(0, (e.clientY - r.y) / r.height))); };
    el.addEventListener("pointerdown", (e) => { if (e.button) return; e.preventDefault(); el.focus({ preventScroll: true }); el.setPointerCapture(e.pointerId); at(e); });
    el.addEventListener("pointermove", (e) => { if (el.hasPointerCapture(e.pointerId)) at(e); });
    el.addEventListener("pointerup", () => this.changed());
    el.addEventListener("keydown", (e) => { const d = { ArrowLeft: [-1, 0], ArrowRight: [1, 0], ArrowUp: [0, -1], ArrowDown: [0, 1] }[e.key]; if (!d) return; e.preventDefault(); e.stopPropagation(); step(d[0], d[1]); this.changed(); });
  }

  colors(el, slot) {
    const { pen } = this, tool = pen.tool === "mark" ? "mark" : "pen"; let hex = pen.color[tool]; slot ??= pen.palette.indexOf(hex);
    let hsv = rgbToHsv(fromHex(hex)), ok = rgbToOk(fromHex(hex)); const isOk = () => pen.space === "oklch";
    // OKLCH: across is the share of the most chroma the screen can show there, so all of the area is of use.
    const share = () => { const most = maxChroma(ok[0], ok[2]); return most > 0.001 ? Math.min(1, ok[1] / most) : part; }; let part = 0;
    const pins = el.createDiv({ cls: "dl-pins" });
    const area = el.createDiv({ cls: "dl-area" }), paint = area.createEl("canvas"), knob = area.createDiv({ cls: "dl-knob" });
    const hue = el.createDiv({ cls: "dl-track dl-hue" }), hueKnob = hue.createDiv({ cls: "dl-knob" });
    const row = el.createDiv({ cls: "dl-row" }), sample = row.createDiv({ cls: "dl-sample" });
    const input = row.createEl("input", { cls: "dl-hex", attr: { type: "text", spellcheck: "false", autocomplete: "off", autocapitalize: "off", "aria-label": "Hex colour" } });
    const seg = row.createDiv({ cls: "dl-seg", attr: { role: "radiogroup", "aria-label": "Colour space" } });
    const nums = el.createDiv({ cls: "dl-nums" }), foot = el.createDiv({ cls: "dl-foot" });
    const act = (label, icon, f) => { const b = foot.createEl("button", { attr: { "aria-label": label } }); setIcon(b.createSpan(), icon); b.createSpan({ text: label }); b.onclick = f; return b; };
    const update = act("Update", "replace", () => { pen.palette[slot] = hex; this.save(); show(); });
    const pin = act("Pin", "pin", () => { slot = pen.palette.push(hex) - 1; this.save(); show(); });
    const drop = act("Remove", "trash-2", () => { pen.palette.splice(pen.palette.indexOf(hex), 1); slot = -1; this.save(); show(); });

    const use = (c) => { hex = c; pen.color[tool] = c; if (pen.tool === "erase") pen.tool = "pen"; this.draw(); show(); };
    const from = (c) => { const h = hsv[0], o = ok[2]; hsv = rgbToHsv(fromHex(c)); ok = rgbToOk(fromHex(c)); if (hsv[1] === 0) hsv[0] = h; if (ok[1] < 0.002) ok[2] = o; use(c); };
    const mix = () => { if (isOk()) { ok[1] = Math.min(ok[1], maxChroma(ok[0], ok[2])); const h = hsv[0]; hsv = rgbToHsv(okToRgb(ok)); if (hsv[1] === 0) hsv[0] = h; use(toHex(okToRgb(ok))); } else { const o = ok[2]; ok = rgbToOk(hsvToRgb(hsv)); if (ok[1] < 0.002) ok[2] = o; use(toHex(hsvToRgb(hsv))); } };
    let painted;
    const show = () => {
      this.panel.slot = slot; pins.empty();
      const same = pen.palette.indexOf(hex), lit = same < 0 ? slot : same;
      pen.palette.forEach((c, i) => { const b = this.swatch(pins, c, i === lit); b.onclick = () => { slot = i; from(pen.palette[i]); this.changed(); }; });
      const [x, y] = isOk() ? [part = share(), 1 - ok[0]] : [hsv[1], 1 - hsv[2]]; knob.setCssStyles({ left: `${x * 100}%`, top: `${y * 100}%`, background: hex });
      hueKnob.setCssStyles({ left: `${(isOk() ? ok[2] : hsv[0]) / 3.6}%`, background: toHex(isOk() ? okToRgb([0.72, 0.13, ok[2]]) : hsvToRgb([hsv[0], 1, 1])) });
      sample.style.background = hex; if (document.activeElement !== input) input.value = hex; input.removeClass("is-wrong");
      const k = `${pen.space} ${round(isOk() ? ok[2] : hsv[0], 1)}`; if (k !== painted) { painted = k; fill(); }
      seg.querySelectorAll("button").forEach((b) => { const on = b.dataset.space === pen.space; b.toggleClass("is-active", on); b.setAttr("aria-checked", String(on)); });
      const v = isOk() ? [ok[0] * 100, ok[1], ok[2]] : [hsv[0], hsv[1] * 100, hsv[2] * 100]; nums.querySelectorAll("input").forEach((n, i) => { if (document.activeElement !== n) n.value = String(round(v[i], isOk() && i === 1 ? 3 : 0)); });
      const saved = pen.palette.includes(hex); update.toggle(slot >= 0 && !saved); pin.toggle(!saved); drop.toggle(saved && pen.palette.length > 1); foot.toggle(slot >= 0 || !saved);
    };
    const fill = () => {
      const w = (paint.width = 96), h = (paint.height = 64), g = paint.getContext("2d"), d = g.createImageData(w, h), tops = isOk() && Array.from({ length: h }, (_, y) => maxChroma(1 - y / (h - 1), ok[2]));
      for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
        const u = x / (w - 1), v = 1 - y / (h - 1), i = (y * w + x) * 4; let c; if (isOk()) c = okToRgb([v, u * tops[y], ok[2]]); else c = hsvToRgb([hsv[0], u, v]);
        for (let k = 0; k < 3; k++) d.data[i + k] = c[k] * 255; d.data[i + 3] = 255;
      }
      g.putImageData(d, 0, 0);
      hue.style.background = `linear-gradient(to right, ${Array.from({ length: 25 }, (_, i) => toHex(isOk() ? okToRgb([0.72, 0.13, i * 15]) : hsvToRgb([(i * 15) % 360, 1, 1]))).join(",")})`;
    };
    this.drag(area, "Shade", (x, y) => { if (isOk()) { ok[0] = 1 - y; part = x; ok[1] = x * maxChroma(ok[0], ok[2]); } else { hsv[1] = x; hsv[2] = 1 - y; } mix(); }, (x, y) => { if (isOk()) { ok[0] = Math.min(1, Math.max(0, ok[0] - y * 0.01)); ok[1] = Math.max(0, ok[1] + x * 0.004); } else { hsv[1] = Math.min(1, Math.max(0, hsv[1] + x * 0.01)); hsv[2] = Math.min(1, Math.max(0, hsv[2] - y * 0.01)); } mix(); });
    const turn = (h) => { if (isOk()) { const s = share(); ok[2] = h; ok[1] = s * maxChroma(ok[0], h); } else hsv[0] = h; mix(); };
    this.drag(hue, "Hue", (x) => turn(x * 359.9), (x, y) => turn(((isOk() ? ok[2] : hsv[0]) + (x - y) * 2 + 360) % 360));
    input.oninput = () => { const c = parse(input.value); input.toggleClass("is-wrong", !c); if (c) { from(c); this.changed(); } };
    input.onfocus = () => input.select(); input.onblur = () => show();
    const labels = () => { nums.empty(); (isOk() ? [["L", 100], ["C", 0.4], ["H", 360]] : [["H", 360], ["S", 100], ["V", 100]]).forEach(([name, most], i) => {
      const n = nums.createEl("label", { text: name }).createEl("input", { attr: { type: "text", inputmode: "decimal", "aria-label": name } });
      n.onfocus = () => n.select(); n.onblur = () => show(); n.oninput = () => { const v = parseFloat(n.value.replace(",", ".")); if (!Number.isFinite(v)) return; const c = Math.min(most, Math.max(0, v)); if (isOk()) ok[i] = i ? c : c / 100; else hsv[i] = i ? c / 100 : c; mix(); this.changed(); };
    }); };
    for (const [id, name] of [["hsv", "HSV"], ["oklch", "OKLCH"]]) { const b = seg.createEl("button", { text: name, attr: { role: "radio", "data-space": id } }); b.onclick = () => { pen.space = id; labels(); show(); this.changed(); }; }
    for (const i of el.querySelectorAll("input")) i.addEventListener("keydown", (e) => { e.stopPropagation(); if (e.key === "Enter") i.blur(); });
    labels(); show();
  }

  sizes(el, slot) {
    const { pen } = this, tool = pen.tool, [least, most] = WIDTHS[tool], list = pen.widths[tool]; slot ??= list.indexOf(pen.width[tool]);
    const pins = el.createDiv({ cls: "dl-pins" }), view = el.createEl("canvas", { cls: "dl-stroke" });
    // Fine steps where lines are thin: the track runs as the square root.
    const to = (w) => Math.sqrt((w - least) / (most - least)), of = (x) => { const w = least + x * x * (most - least); return round(w, w < 3 ? 1 : w < 10 ? 1 : 0); };
    const row = el.createDiv({ cls: "dl-row" }), track = row.createDiv({ cls: "dl-track dl-size" }), knob = track.createDiv({ cls: "dl-knob" }), box = row.createEl("label", { cls: "dl-pt" }), num = box.createEl("input", { attr: { type: "text", inputmode: "decimal", "aria-label": "Thickness in points" } }); box.createSpan({ text: "pt" });
    let press; if (tool === "pen") { const r = el.createDiv({ cls: "dl-row dl-press" }); r.createSpan({ text: "Pressure" }); press = r.createDiv({ cls: "dl-track dl-size" }); press.createDiv({ cls: "dl-knob" }); press.num = r.createSpan({ cls: "dl-percent" }); this.drag(press, "How much pressure changes the thickness", (x) => { pen.pressure = round(x, 2); show(); }, (x, y) => { pen.pressure = Math.min(1, Math.max(0, round(pen.pressure + (x - y) * 0.05, 2))); show(); }); }
    const foot = el.createDiv({ cls: "dl-foot" }), act = (label, icon, f) => { const b = foot.createEl("button"); setIcon(b.createSpan(), icon); b.createSpan({ text: label }); b.onclick = f; return b; };
    const sorted = () => { const w = pen.width[tool]; list.sort((a, b) => a - b); slot = list.indexOf(w); this.save(); show(); };
    const update = act("Update", "replace", () => { list[slot] = pen.width[tool]; sorted(); }), pin = act("Pin", "pin", () => { list.push(pen.width[tool]); sorted(); }), drop = act("Remove", "trash-2", () => { list.splice(list.indexOf(pen.width[tool]), 1); slot = -1; this.save(); show(); });
    const set = (w) => { pen.width[tool] = Math.min(most, Math.max(least, w)); this.draw(); show(); };
    const show = () => {
      const w = pen.width[tool]; this.panel.slot = slot; pins.empty(); const same = list.indexOf(w), lit = same < 0 ? slot : same; list.forEach((v, i) => { const b = pins.createEl("button", { cls: "dl-b", attr: { "aria-label": `${v} pt` } }); b.toggleClass("is-active", i === lit); this.dot(b, v); b.onclick = () => { slot = i; set(v); this.changed(); }; });
      knob.style.left = `${to(w) * 100}%`; if (document.activeElement !== num) num.value = String(w); if (press) { press.firstChild.style.left = `${pen.pressure * 100}%`; press.num.setText(`${Math.round(pen.pressure * 100)}%`); }
      const saved = list.includes(w); update.toggle(slot >= 0 && !saved); pin.toggle(!saved && list.length < 8); drop.toggle(saved && list.length > 1);
      line(w);
    };
    // The line as it will look at 100 %, lighter to firmer.
    const line = (w) => {
      const r = Math.min(3, devicePixelRatio), W = view.clientWidth || 280, h = 56, g = ((view.width = W * r), (view.height = h * r), view.getContext("2d")); g.scale(r, r); g.lineCap = g.lineJoin = "round";
      const c = tool === "erase" ? getComputedStyle(view).color : pen.color[tool]; g.strokeStyle = c; const at = (t) => [24 + t * (W - 48), h / 2 + Math.sin(t * Math.PI * 2) * 11], px = w * 96 / 72;
      if (tool === "erase") { g.globalAlpha = 0.35; g.fillStyle = c; g.beginPath(); g.arc(W / 2, h / 2, Math.min(26, px), 0, 7); g.fill(); return; }
      if (tool === "mark") { g.globalAlpha = 0.35; g.lineWidth = px; g.beginPath(); for (let t = 0; t <= 1.001; t += 0.02) g.lineTo(...at(t)); g.stroke(); return; }
      for (let t = 0; t < 1; t += 0.01) { const p = 0.35 + 0.65 * Math.sin(t * Math.PI); g.lineWidth = Math.max(0.4, px * (1 + (p - 1) * pen.pressure)); g.beginPath(); g.moveTo(...at(t)); g.lineTo(...at(t + 0.01)); g.stroke(); }
    };
    this.drag(track, "Thickness", (x) => set(of(x)), (x, y) => set(round(pen.width[tool] + (x - y) * (tool === "pen" ? 0.1 : 1), 1)));
    num.onfocus = () => num.select(); num.onblur = () => show(); num.oninput = () => { const v = parseFloat(num.value.replace(",", ".")); if (Number.isFinite(v)) { set(round(v, 2)); this.changed(); } }; num.addEventListener("keydown", (e) => { e.stopPropagation(); if (e.key === "Enter") num.blur(); });
    show();
  }
}
