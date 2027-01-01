// pen.mjs: a pen's strokes reach the PDF where they were drawn, and undo takes them out again. With made-up
// events in the touch layout; what only a real stylus shows is in tests/device.
import fs from "node:fs";
import { inflateSync } from "node:zlib";

const PORT = process.env.PORT ?? 9377;
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
setTimeout(() => {
  console.log("timeout");
  process.exit(2);
}, 60000);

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
/** Asks again until the answer is yes. */
const until = async (expression, ms = 10000) => {
  for (const end = Date.now() + ms; Date.now() < end; await sleep(100))
    if (await run(expression)) return true;
  return false;
};
let bad = 0;
const is = (what, ok, info = "") => {
  if (!ok) bad++;
  console.log(ok ? "PASS" : "FAIL", what, info);
};
const VIEW = "app.workspace.activeLeaf.view";

await run("app.emulateMobile(true)");
await sleep(2500);
await send("Emulation.setDeviceMetricsOverride", {
  width: 900,
  height: 1100,
  deviceScaleFactor: 2,
  mobile: true,
});
// Before the PDF opens: Darkline picks its layout then.
await send("Emulation.setTouchEmulationEnabled", { enabled: true, maxTouchPoints: 5 });
await until("app.workspace.layoutReady");
await run(`(async () => {
  window.__dlLog = [];
  await app.workspace.getLeaf(false).openFile(app.vault.getAbstractFileByPath("Pen.pdf"));
})()`);
is("the PDF is drawn", await until(`window.__dlLog.some((x) => x.ev === "warm")`, 20000));
const drawWhere = `(() => {
  const f = ${VIEW}.frame.getBoundingClientRect();
  const named = (b) => (b.getAttribute("aria-label") || b.textContent) === "Draw";
  const b = [...${VIEW}.frame.contentDocument.querySelectorAll("button")].find(named)?.getBoundingClientRect();
  return b ? [f.x + b.x + b.width / 2, f.y + b.y + b.height / 2] : null;
})()`;
await until(`!!${drawWhere}`);
await sleep(500);
const [x, y] = await run(drawWhere);
await send("Input.dispatchTouchEvent", { type: "touchStart", touchPoints: [{ x, y }] });
await sleep(50);
await send("Input.dispatchTouchEvent", { type: "touchEnd", touchPoints: [] });
is("Draw opens the pen's menu", await until(`${VIEW}.contentEl.querySelector(".dl-pen").isShown()`));
await sleep(500);
const { data } = await send("Page.captureScreenshot", { format: "png" });
fs.writeFileSync(`${process.argv[2] ?? "."}/pen.png`, Buffer.from(data, "base64"));

const read = async () => {
  const text = await run(`(async () => {
    const bytes = new Uint8Array(await app.vault.readBinary(${VIEW}.file));
    return btoa(Array.from(bytes, (c) => String.fromCharCode(c)).join(""));
  })()`);
  return Buffer.from(text, "base64");
};
/** Every /InkList in the file, also in compressed objects, as lists of numbers. */
const inks = (pdf) => {
  const parts = [pdf.toString("latin1")];
  for (let at = 0; (at = pdf.indexOf("stream", at)) >= 0; at += 6) {
    const from = pdf[at + 6] === 13 ? at + 8 : at + 7;
    try {
      parts.push(inflateSync(pdf.subarray(from), { finishFlush: 2 }).toString("latin1"));
    } catch {
      // not a compressed stream
    }
  }
  const lists = parts.join("\n").matchAll(/\/InkList\s*\[\s*\[([^\]]*)\]/g);
  return [...lists].map((m) => m[1].trim().split(/\s+/).map(Number));
};
const place = JSON.parse(
  await run(`(() => {
    const r = ${VIEW}.frame.getBoundingClientRect();
    return JSON.stringify({ x: r.x, y: r.y, p: [...${VIEW}.host.place()] });
  })()`),
);
const [zoom, , px, py, , high] = place.p;
const before = inks(await read()).map(String);

const pen = async (from, to) => {
  const at = (t) => ({ x: from[0] + (to[0] - from[0]) * t, y: from[1] + (to[1] - from[1]) * t });
  const event = (type, t, buttons) =>
    send("Input.dispatchMouseEvent", {
      type,
      ...at(t),
      button: "left",
      buttons,
      force: 0.6,
      pointerType: "pen",
      clickCount: 1,
    });
  await event("mousePressed", 0, 1);
  for (let i = 1; i <= 20; i++) await event("mouseMoved", i / 20, 1);
  await event("mouseReleased", 1, 0);
};
const from = [250, 500];
const to = [550, 500];
await pen(from, to);
is("the stroke is saved", await until(`window.__dlLog.some((x) => x.ev === "save")`));
await sleep(500);
const now = inks(await read());
is("as one line of ink", now.length === before.length + 1, `${before.length} > ${now.length}`);
const line = now.find((l) => !before.includes(String(l)));
if (line) {
  const xs = line.filter((_, i) => i % 2 === 0);
  const ys = line.filter((_, i) => i % 2 === 1);
  const want = [(from[0] - place.x - px) / zoom, (to[0] - place.x - px) / zoom];
  const down = (high - (from[1] - place.y - py)) / zoom; // a PDF counts from the bottom
  const off = Math.max(
    Math.abs(Math.min(...xs) - want[0]),
    Math.abs(Math.max(...xs) - want[1]),
    ...ys.map((v) => Math.abs(v - down)),
  );
  is("where the pen was", off < 1.5, `${off.toFixed(2)} pt off; ${line.slice(0, 4)} … for ${want}, ${down}`);
}
await run("window.__dlLog = []");
await run(`${VIEW}.contentEl.querySelector('.dl-pen [aria-label="Undo"]').click()`);
is("undo is saved too", await until(`window.__dlLog.some((x) => x.ev === "save")`));

// With the toolbar floating at the side, the pen writes where the bar was and still presses its buttons.
await run(`(() => {
  app.plugins.plugins["darkline-pdf"].settings.toolbar = "right";
  ${VIEW}.showButtons();
})()`);
await sleep(700);
await run("window.__dlLog = []");
const had = inks(await read()).length;
const frame = JSON.parse(await run(`JSON.stringify(${VIEW}.frame.getBoundingClientRect())`));
await pen([250, frame.y + 30], [550, frame.y + 30]);
is("the pen writes at the very top", await until(`window.__dlLog.some((x) => x.ev === "save")`));
await sleep(500);
const more = inks(await read()).length;
is("one line there", more === had + 1, `${had} > ${more}`);
const draw = JSON.parse(
  await run(`(() => {
    const named = (b) => b.getAttribute("aria-label") === "Draw";
    const b = [...${VIEW}.frame.contentDocument.querySelectorAll("button")].find(named);
    return JSON.stringify(b.getBoundingClientRect());
  })()`),
);
const spot = [frame.x + draw.x + 24, frame.y + draw.y + 24];
await pen(spot, spot);
is(
  "the pen presses the floating buttons",
  await until(`!${VIEW}.contentEl.querySelector(".dl-pen").isShown()`),
);
is("no errors", !(await run(`window.__dlLog.some((x) => /error|reject/.test(x.ev))`)));
console.log(bad ? `FAILED ${bad}` : "ALL PASS");
process.exit(bad ? 1 : 0);
