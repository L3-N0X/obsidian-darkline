// ocr.mjs: the text of a scanned page is recognised, and exported as text. Downloads Darkline's models.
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
/** Asks again until there is an answer. */
const until = async (expression, ms = 15000) => {
  for (const end = Date.now() + ms; Date.now() < end; await sleep(100)) {
    const answer = await run(expression);
    if (answer) return answer;
  }
};
const VIEW = "app.workspace.activeLeaf.view";
const press = async (name) => {
  const at = await until(`(() => {
    const f = ${VIEW}.frame, o = f.getBoundingClientRect();
    const b = [...f.contentDocument.querySelectorAll("button,[role=button],[role=menuitem]")]
      .find((b) => (b.getAttribute("aria-label") || b.textContent).startsWith(${JSON.stringify(name)}));
    if (!b) return null;
    const r = b.getBoundingClientRect();
    return { x: o.x + r.x + r.width / 2, y: o.y + r.y + r.height / 2 };
  })()`);
  if (!at) {
    console.log("FAIL no button", name);
    process.exit(1);
  }
  for (const type of ["mousePressed", "mouseReleased"])
    await send("Input.dispatchMouseEvent", { type, ...at, button: "left", clickCount: 1 });
  await sleep(400);
};

await run("app.emulateMobile(false)");
await sleep(2500);
await send("Emulation.setDeviceMetricsOverride", {
  width: 1280,
  height: 860,
  deviceScaleFactor: 1,
  mobile: false,
});
await run(`(async () => {
  window.__dlLog = [];
  await app.workspace.getLeaf(false).openFile(app.vault.getAbstractFileByPath("Scan.pdf"));
})()`);
const started = await until(`window.__dlLog.some((x) => x.ev === "worker")`);
console.log(started ? "PASS" : "FAIL", "recognition starts");
let text = "";
// Recognition goes on after it started: export again until its words are there.
for (let i = 0; i < 6 && !text.trim(); i++) {
  await sleep(2000);
  for (const name of ["More", "All tools", "Export as text", "Export…"]) await press(name);
  await sleep(1000);
  text = await run(`(async () => {
    const all = app.vault.getFiles().filter((f) => /^Scan.*[.]txt$/.test(f.path));
    return (await Promise.all(all.map((f) => app.vault.adapter.read(f.path)))).join("");
  })()`);
}
const ok = /Search finds any word once it has been recognised/.test(text);
console.log(ok ? "PASS" : "FAIL", "the scan's words are exported", JSON.stringify(text).slice(0, 90));
process.exit(started && ok ? 0 : 1);
