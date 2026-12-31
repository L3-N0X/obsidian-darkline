// shapes.mjs: on a phone, a finger draws shapes with the pen's menu, and two fingers zoom without drawing.
import fs from "node:fs";
import { inflateSync } from "node:zlib";

const PORT = process.env.PORT ?? 9377;
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
setTimeout(() => {
  console.log("timeout");
  process.exit(2);
}, 90000);

const windows = await (await fetch(`http://127.0.0.1:${PORT}/json`)).json();
const socket = new WebSocket(windows.find((p) => p.url.startsWith("app://obsidian.md")).webSocketDebuggerUrl);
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
  for (const end = Date.now() + ms; Date.now() < end; await sleep(80))
    if ((await run(expression)) === true) return true;
  return false;
};
let bad = 0;
const is = (what, ok, info = "") => {
  if (!ok) bad++;
  console.log(ok ? "PASS" : "FAIL", what, info);
};
const shot = async (name) => {
  const { data } = await send("Page.captureScreenshot", { format: "png" });
  fs.writeFileSync(`${process.argv[2] ?? "."}/shapes-${name}.png`, Buffer.from(data, "base64"));
};
const VIEW = "app.workspace.activeLeaf.view";
const touch = (type, ...points) =>
  send("Input.dispatchTouchEvent", { type, touchPoints: points.map(([x, y], i) => ({ x, y, id: i })) });
/** Taps one of Darkline's own buttons. */
const tap = async (name) => {
  const where = () =>
    run(`(() => {
    const f = ${VIEW}.frame.getBoundingClientRect();
    const b = [...${VIEW}.frame.contentDocument.querySelectorAll("button,[role=button]")]
      .find((b) => (b.getAttribute("aria-label") || b.textContent) === ${JSON.stringify(name)})?.getBoundingClientRect();
    return b ? [f.x + b.x + b.width / 2, f.y + b.y + b.height / 2] : null;
  })()`);
  let at = await where();
  for (let i = 0; i < 50 && !Array.isArray(at); i++) {
    await sleep(100); // their elements follow a moment after what is painted
    at = await where();
  }
  if (!Array.isArray(at)) return is(`there is a button ${name}`, false);
  await touch("touchStart", at);
  await sleep(50);
  await touch("touchEnd");
};

await run("app.emulateMobile(true)");
await sleep(2500);
await send("Emulation.setDeviceMetricsOverride", {
  width: 393,
  height: 852,
  deviceScaleFactor: 2,
  mobile: true,
});
await send("Emulation.setTouchEmulationEnabled", { enabled: true, maxTouchPoints: 5 });
await until("app.workspace.layoutReady === true");
const open = async (name) => {
  await run(`(async () => {
    window.__dlLog = [];
    await app.workspace.getLeaf(false).openFile(app.vault.getAbstractFileByPath(${JSON.stringify(name)}));
    while (!${VIEW}.host) await new Promise((r) => setTimeout(r, 10)); // the first PDF waits for the engine
    const { host } = ${VIEW};
    const { told } = host;
    window.__told = [];
    host.told = (t) => { window.__told.push(t); told(t); };
  })()`);
  is(`${name} is drawn`, await until(`window.__dlLog.some((x) => x.ev === "warm")`, 20000));
};
await open("Pen.pdf");
/** The file with its compressed objects unpacked: that is where drawings are kept. */
const text = async () => {
  const base64 = await run(`(async () => {
    const bytes = new Uint8Array(await app.vault.readBinary(${VIEW}.file));
    return btoa(Array.from(bytes, (c) => String.fromCharCode(c)).join(""));
  })()`);
  const pdf = Buffer.from(base64, "base64");
  const parts = [pdf.toString("latin1")];
  for (let at = 0; (at = pdf.indexOf("stream", at)) >= 0; at += 6) {
    const from = pdf[at + 6] === 13 ? at + 8 : at + 7;
    try {
      parts.push(inflateSync(pdf.subarray(from), { finishFlush: 2 }).toString("latin1"));
    } catch {
      // not a compressed stream
    }
  }
  return parts.join("\n");
};
await tap("Draw");
await until(`${VIEW}.contentEl.querySelector(".dl-pen").isShown()`);
await sleep(400);
const bar = await run(
  `(() => { const b = ${VIEW}.contentEl.querySelector(".dl-pen"); return [b.scrollWidth, b.clientWidth]; })()`,
);
is("the pen's menu fits a phone", bar[0] <= bar[1], bar.join(" in "));
const press = (label) => run(`${VIEW}.contentEl.querySelector('.dl-pen [aria-label="${label}"]').click()`);
const drag = async (from, to) => {
  await touch("touchStart", from);
  for (let i = 1; i <= 8; i++)
    await touch("touchMove", [from[0] + ((to[0] - from[0]) * i) / 8, from[1] + ((to[1] - from[1]) * i) / 8]);
  await touch("touchEnd");
};
let y = 300;
for (const [name, kind] of [
  ["Line", "/Line"],
  ["Arrow", "/Line"],
  ["Rectangle", "/Square"],
  ["Ellipse", "/Circle"],
]) {
  const count = async () => (await text()).split(new RegExp(`/Subtype\\s*${kind}\\b`)).length;
  const before = await count();
  await press("Shapes");
  await sleep(100);
  if (name === "Line") await shot("shapes");
  await run(`[...document.querySelectorAll(".dl-shape")].find((b) => b.textContent === "${name}").click()`);
  await run("window.__dlLog = []");
  await drag([90, y], [260, y + 45]);
  y += 65;
  if (name === "Ellipse") await shot("drawn");
  await until(`window.__dlLog.some((x) => x.ev === "save")`);
  await sleep(300);
  is(`a finger draws: ${name}`, (await count()) === before + 1);
}
await shot("saved");
const zoom = await run(`${VIEW}.host.place()[0]`);
await run("window.__dlLog = []");
await touch("touchStart", [150, 500]);
await touch("touchMove", [152, 500]);
await touch("touchStart", [152, 500], [250, 500]);
for (let i = 1; i <= 8; i++) await touch("touchMove", [150 - i * 8, 500], [250 + i * 8, 500]);
await touch("touchEnd");
await sleep(3500);
is("two fingers zoom", (await run(`${VIEW}.host.place()[0]`)) > zoom * 1.3);
is("and draw nothing", !(await run(`window.__dlLog.some((x) => x.ev === "flush" || x.ev === "save")`)));
is("no errors", !(await run(`window.__dlLog.some((x) => /error|reject/.test(x.ev))`)));
console.log(bad ? `FAILED ${bad}` : "ALL PASS");
process.exit(bad ? 1 : 0);
