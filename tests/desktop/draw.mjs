// draw.mjs: the pen's menu on the desktop. The mouse draws in the menu's colour and thickness, the
// eraser and the shapes work, and the keyboard stays with the PDF.
import fs from "node:fs";
import { inflateSync } from "node:zlib";

const PORT = process.env.PORT ?? 9377;
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
setTimeout(() => {
  console.log("timeout");
  process.exit(2);
}, 70000);

const pages = await (await fetch(`http://127.0.0.1:${PORT}/json`)).json();
const socket = new WebSocket(pages.find((p) => p.url.startsWith("app://obsidian.md")).webSocketDebuggerUrl);
await new Promise((r) => (socket.onopen = r));
const waiting = new Map();
let id = 0;
socket.onmessage = (m) => {
  const answer = JSON.parse(m.data);
  waiting.get(answer.id)?.(answer.result);
};
const send = (method, params = {}) =>
  new Promise((r) => {
    waiting.set(++id, r);
    socket.send(JSON.stringify({ id, method, params }));
  });
const run = async (expression) => {
  const r = await send("Runtime.evaluate", { expression, awaitPromise: true, returnByValue: true });
  return r.result?.value ?? r.exceptionDetails?.exception?.description;
};
const until = async (expression, ms = 10000) => {
  for (const end = Date.now() + ms; Date.now() < end; await sleep(100))
    if (await run(expression)) return true;
  return false;
};
let bad = 0;
const is = (what, ok, info = "") => {
  if (!ok) bad++;
  console.log(ok ? "PASS" : "FAIL", what, ok ? "" : info);
};
const VIEW = "app.workspace.activeLeaf.view";
const PEN = 'app.plugins.plugins["darkline-pdf"].settings.pen';
const shot = async (name) => {
  const { data } = await send("Page.captureScreenshot", { format: "png" });
  fs.writeFileSync(`${process.argv[2] ?? "."}/draw-${name}.png`, Buffer.from(data, "base64"));
};
const mouse = (type, x, y, more = {}) =>
  send("Input.dispatchMouseEvent", { type, x, y, button: "left", clickCount: 1, ...more });
const click = async ([x, y]) => {
  await mouse("mouseMoved", x, y, { button: "none" });
  await mouse("mousePressed", x, y, { buttons: 1 });
  await mouse("mouseReleased", x, y);
  await sleep(300);
};
const drag = async (from, to, more = {}) => {
  const at = (t) => [from[0] + (to[0] - from[0]) * t, from[1] + (to[1] - from[1]) * t];
  await mouse("mouseMoved", ...from, { button: "none" });
  await mouse("mousePressed", ...from, { buttons: 1, ...more });
  for (let i = 1; i <= 12; i++) await mouse("mouseMoved", ...at(i / 12), { buttons: 1, ...more });
  await mouse("mouseReleased", ...to, more);
};
/** The middle of a button of the menu, or of its panel. */
const spot = (selector) =>
  run(`(() => {
    const r = ${VIEW}.contentEl.querySelector(${JSON.stringify(selector)})?.getBoundingClientRect();
    return r && [r.x + r.width / 2, r.y + r.height / 2];
  })()`);
const press = async (label) => {
  const at = await spot(`.dl-pen [aria-label="${label}"]`);
  if (!at) throw new Error(`no ${label} in the menu`);
  await click(at);
};
const key = async (k, code, modifiers = 0) => {
  const params = { key: k, code, modifiers, windowsVirtualKeyCode: k.toUpperCase().charCodeAt(0) };
  if (k === "Escape") params.windowsVirtualKeyCode = 27;
  await send("Input.dispatchKeyEvent", { type: "rawKeyDown", ...params });
  await send("Input.dispatchKeyEvent", { type: "keyUp", ...params });
};
/** Does something and waits until the PDF it led to is written; the drawings now in it. */
const saved = async (act) => {
  await run("window.__dlLog = []");
  await act();
  if (!(await until(`window.__dlLog.some((x) => x.ev === "save")`))) return [];
  await sleep(300);
  return drawings(await read());
};
const read = async () => {
  const text = await run(`(async () => {
    const bytes = new Uint8Array(await app.vault.readBinary(${VIEW}.file));
    return btoa(Array.from(bytes, (c) => String.fromCharCode(c)).join(""));
  })()`);
  return Buffer.from(text, "base64");
};
/** The page's drawings, by what its /Annots names in the newest version of each object. */
const drawings = (pdf) => {
  const text = pdf.toString("latin1");
  const objects = new Map();
  for (const m of text.matchAll(/(\d+) \d+ obj\b([\s\S]*?)endobj/g)) {
    objects.set(m[1], m[2]);
    if (!/\/Type\s*\/ObjStm/.test(m[2])) continue;
    const from = m.index + m[0].indexOf("stream") + 6;
    const body = pdf.subarray(from + (pdf[from] === 13 ? 2 : 1));
    const plain = (/\/FlateDecode/.test(m[2]) ? inflateSync(body, { finishFlush: 2 }) : body).toString(
      "latin1",
    );
    const first = Number(/\/First\s+(\d+)/.exec(m[2])[1]);
    const index = plain.slice(0, first).trim().split(/\s+/).map(Number);
    for (let i = 0; i < index.length; i += 2)
      objects.set(String(index[i]), plain.slice(first + index[i + 1], first + (index[i + 3] ?? 1e9)));
  }
  const numbers = (name, o) =>
    new RegExp(`/${name}\\s*\\[\\s*([^\\]]*)`).exec(o)?.[1].trim().split(/\s+/).map(Number);
  const page = [...objects.values()].findLast((o) => /\/Type\s*\/Page\b/.test(o));
  let list = /\/Annots\s*\[([^\]]*)\]/.exec(page)?.[1];
  list ??= objects.get(/\/Annots\s+(\d+)/.exec(page)?.[1]) ?? "";
  return [...list.matchAll(/(\d+) \d+ R/g)]
    .map((m) => objects.get(m[1]) ?? "")
    .map((o) => ({
      kind: /\/Subtype\s*\/(\w+)/.exec(o)?.[1],
      color: numbers("C", o)?.map((v) => Math.round(v * 255)),
      width: Number(/\/W\s+([\d.]+)/.exec(o)?.[1]),
      opacity: Number(/\/CA\s+([\d.]+)/.exec(o)?.[1] ?? 1),
    }))
    .filter((d) => /^(Ink|Square|Circle|Line)$/.test(d.kind));
};
const like = (d, kind, color, width) =>
  d?.kind === kind && String(d.color) === String(color) && Math.abs(d.width - width) < 0.01;

await send("Emulation.setDeviceMetricsOverride", {
  width: 1600,
  height: 900,
  deviceScaleFactor: 1,
  mobile: false,
});
await until("app.workspace.layoutReady");
await run(`(async () => {
  window.__dlLog = [];
  app.workspace.leftSplit.collapse();
  await app.workspace.getLeaf(false).openFile(app.vault.getAbstractFileByPath("Pen.pdf"));
})()`);
is("the PDF is drawn", await until(`window.__dlLog.some((x) => x.ev === "warm")`, 20000));
await sleep(500);
const shown = `${VIEW}.contentEl.querySelector(".dl-pen").isShown()`;
is("no menu before drawing", !(await run(shown)));
const frame = await run(`(() => {
  const f = ${VIEW}.frame.getBoundingClientRect();
  return [f.x, f.y, f.width, f.height];
})()`);
const on = (x, y) => [frame[0] + frame[2] / 2 + x, frame[1] + frame[3] / 2 + y];
const middle = await run(`(() => {
  const named = (b) => /^Draw/.test(b.getAttribute("aria-label") || b.textContent);
  const r = [...${VIEW}.frame.contentDocument.querySelectorAll("button")].find(named)?.getBoundingClientRect();
  return r && [${frame[0]} + r.x + r.width / 2, ${frame[1]} + r.y + r.height / 2];
})()`);
await click(middle);
is("Draw opens the pen's menu", await until(shown));

const before = drawings(await read()).length;
await press("#e03131");
await press("3 pt");
let now = await saved(() => drag(on(-150, -200), on(150, -200)));
is("the mouse draws", now.length === before + 1, JSON.stringify(now));
is("in the menu's colour and thickness", like(now.at(-1), "Ink", [224, 49, 49], 3), JSON.stringify(now));
await shot("pen");

// A colour of one's own, typed into the picker.
await press("Colours");
is("the picker opens", await until(`!!${VIEW}.contentEl.querySelector(".dl-panel .dl-hex")`));
await shot("picker");
await click(await spot(".dl-panel .dl-hex"));
await send("Input.insertText", { text: "#12ab9f" });
is("and takes a colour", await until(`${PEN}.color.pen === "#12ab9f"`), await run(`${PEN}.color.pen`));
now = await saved(async () => {
  await drag(on(-150, -150), on(150, -150));
  await drag(on(-150, -140), on(150, -140));
});
is("that is drawn with too", like(now.at(-1), "Ink", [18, 171, 159], 3), JSON.stringify(now));
is("the picker closed", await run(`!${VIEW}.contentEl.querySelector(".dl-panel")`));

now = await saved(() => drag(on(-150, -120), on(150, -120), { pointerType: "pen", force: 0.6 }));
is("a stylus has the same colour", like(now.at(-1), "Ink", [18, 171, 159], 3), JSON.stringify(now));

await press("Highlighter");
now = await saved(() => drag(on(-150, -100), on(150, -100)));
is(
  "the highlighter is wide and see-through",
  like(now.at(-1), "Ink", [255, 212, 59], 12) && now.at(-1).opacity < 0.5,
  JSON.stringify(now),
);

for (const [i, [label, kind]] of [
  ["Rectangle", "Square"],
  ["Ellipse", "Circle"],
  ["Arrow", "Line"],
  ["Line", "Line"],
].entries()) {
  await press(label);
  now = await saved(() => drag(on(-180 + 95 * i, -40), on(-110 + 95 * i, 30)));
  is(`${label} has the pen's colour`, like(now.at(-1), kind, [18, 171, 159], 3), JSON.stringify(now));
}
await shot("shapes");

const all = now.length;
await press("Eraser");
is("the eraser leaves the shapes", await until(`${PEN}.tool === "erase"`));
now = await saved(() => drag(on(0, -230), on(0, -170)));
is("and takes the line it crosses", now.length === all - 1, `${all} > ${now.length}`);
now = await saved(() => press("Undo"));
is("Undo brings it back", now.length === all, `${all} > ${now.length}`);
now = await saved(() => key("y", "KeyY", 2));
is("the keyboard is still the PDF's", now.length === all - 1, `${all} > ${now.length}`);

await press("Pen");
await send("Emulation.setDeviceMetricsOverride", {
  width: 640,
  height: 900,
  deviceScaleFactor: 1,
  mobile: false,
});
await sleep(800);
is("a narrow pane has one button for the shapes", !!(await spot('.dl-pen [aria-label="Shapes"]')));
is(
  "and the menu fits it",
  await run(`(() => {
    const bar = ${VIEW}.contentEl.querySelector(".dl-pen");
    return bar.scrollWidth <= bar.clientWidth;
  })()`),
);
await press("Shapes");
await shot("narrow");
await run(
  `[...document.querySelectorAll(".menu .menu-item")].find((e) => /Arrow/.test(e.textContent)).click()`,
);
is(
  "its list picks one",
  await until(`!!${VIEW}.contentEl.querySelector('.dl-pen [aria-label="Arrow"].is-active')`),
);
await key("Escape", "Escape");
is("Escape leaves drawing", await until(`!${shown}`));
// Chromium says so when the window changes its size; nothing is lost.
const errors = await run(
  `JSON.stringify(window.__dlLog.filter((x) => /error|reject/.test(x.ev) && !/^ResizeObserver loop/.test(x.m)))`,
);
is("no errors", errors === "[]", errors);
console.log(bad ? `FAILED ${bad}` : "ALL PASS");
process.exit(bad ? 1 : 0);
