// save.mjs: in the desktop layout, a highlight is saved by itself, and exports never touch the open PDF (test vault, port 9377)
const zz = (ms) => new Promise((r) => setTimeout(r, ms));
setTimeout(() => {
  console.log("timeout");
  process.exit(2);
}, 60000);
const t = (await (await fetch(`http://127.0.0.1:${process.env.PORT ?? 9377}/json`)).json()).find((t) =>
  t.url.startsWith("app://obsidian.md"),
);
const ws = new WebSocket(t.webSocketDebuggerUrl);
await new Promise((r) => (ws.onopen = r));
let id = 0;
const w = {};
ws.onmessage = (m) => {
  const d = JSON.parse(m.data);
  w[d.id]?.(d);
};
const send = (method, params = {}) =>
  new Promise((r) => {
    w[++id] = r;
    ws.send(JSON.stringify({ id, method, params }));
  });
const ev = async (e) => {
  const r = await send("Runtime.evaluate", { expression: e, awaitPromise: true, returnByValue: true });
  return r.result?.result?.value ?? JSON.stringify(r.result);
};
const m = (type, x, y, button, c, buttons = type === "mousePressed" ? 1 : 0) =>
  send("Input.dispatchMouseEvent", {
    type,
    x,
    y,
    button,
    buttons,
    clickCount: c,
  });
const key = async (k, code, mod) => {
  for (const type of ["keyDown", "keyUp"])
    await send("Input.dispatchKeyEvent", {
      type,
      key: k,
      code: "Key" + k.toUpperCase(),
      windowsVirtualKeyCode: code,
      modifiers: mod,
    });
};
await ev("app.emulateMobile(false)");
await zz(2500);
await send("Emulation.setTouchEmulationEnabled", { enabled: false });
await send("Emulation.setDeviceMetricsOverride", {
  width: 1280,
  height: 860,
  deviceScaleFactor: 1,
  mobile: false,
});
await zz(500);
await ev(
  `(async()=>{const f=app.vault.getAbstractFileByPath("Link.pdf");if(f)await app.vault.delete(f);await app.vault.createBinary("Link.pdf",await app.vault.adapter.readBinary("Paper.pdf"));window.__dlLog=[];await app.workspace.getLeaf(false).openFile(app.vault.getAbstractFileByPath("Link.pdf"))})()`,
);
const logged = async (name, ms) => {
  for (const end = Date.now() + ms; Date.now() < end; await zz(100))
    if ((await ev(`window.__dlLog.some((x) => x.ev === "${name}")`)) === true) return true;
  return false;
};
await logged("warm", 20000);
await zz(500);
// Drag across text instead of double-clicking: double-click has a 500 ms window that stalls under load.
await m("mouseMoved", 560, 435, "none", 0, 0);
await m("mousePressed", 560, 435, "left", 1, 1);
for (let i = 1; i <= 6; i++) await m("mouseMoved", 560 + i * 20, 435 + i * 2, "left", 0, 1);
await m("mouseReleased", 680, 447, "left", 1, 0);
await zz(300);
await key("H", 72, 10);
await logged("save", 10000);
await zz(2000); // a second one would come now
let bad = 0;
const is = (what, ok, info = "") => {
    if (!ok) bad++;
    console.log(ok ? "PASS" : "FAIL", what, info);
  },
  file = (p) => ev(`(async()=>{const s=await app.vault.adapter.stat("${p}");return s?s.size:0})()`);
const spikes = JSON.parse(await ev("JSON.stringify(window.__dlLog)"));
is("a highlight is saved by itself, once", spikes.filter((x) => x.ev === "save").length === 1);
const size = await file("Link.pdf");
is("the file changed", size !== (await file("Paper.pdf")), size);
is("no errors", !spikes.some((x) => /error|reject/.test(x.ev)));
await ev(
  `(async()=>{for(const p of ["Link copy.pdf","Link copy 1.pdf"]){const f=app.vault.getAbstractFileByPath(p);if(f)await app.vault.delete(f)}const w=document.querySelector('.workspace-leaf.mod-active iframe').contentWindow;for(const s of ["one","three"]){const h=await w.showSaveFilePicker({suggestedName:"Link copy.pdf"}),c=await h.createWritable();await c.write(new w.Blob([s]));await c.close();if(s==="one"){const d=await h.createWritable();await d.write(new w.Blob(["four"]));await d.close()}}})()`,
);
is("an export is a new file", (await file("Link copy.pdf")) === 4 && (await file("Link copy 1.pdf")) === 5);
is("the open PDF is as it was", (await file("Link.pdf")) === size);
await key("s", 83, 2);
await zz(1500);
is("Ctrl+S with nothing new writes nothing odd", Math.abs((await file("Link.pdf")) - size) < 5000);
is(
  "closing the window is not held up",
  await ev(
    `(()=>{const w=document.querySelector('.workspace-leaf.mod-active iframe').contentWindow,e=new w.Event("beforeunload",{cancelable:true});w.dispatchEvent(e);return !e.defaultPrevented})()`,
  ),
);
await ev(
  `(async()=>{for(const p of ["Link copy.pdf","Link copy 1.pdf"]){const f=app.vault.getAbstractFileByPath(p);if(f)await app.vault.delete(f)}})()`,
);
console.log(bad ? "FAILED " + bad : "ALL PASS");
process.exit(bad ? 1 : 0);
