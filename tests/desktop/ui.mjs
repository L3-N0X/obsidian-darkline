// ui.mjs <outdir>: photographs the pen menu and its panels in the desktop test vault (port 9377), at phone and tablet widths
import fs from "node:fs";

const O = process.argv[2];
const zz = (ms) => new Promise((r) => setTimeout(r, ms));
setTimeout(() => {
  console.log("timeout");
  process.exit(2);
}, 80000);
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
  const r = await send("Runtime.evaluate", {
    expression: e,
    awaitPromise: true,
    returnByValue: true,
    userGesture: true,
  });
  return r.result?.result?.value ?? r.result?.exceptionDetails?.exception?.description;
};
const shot = async (n) =>
  fs.writeFileSync(
    `${O}/ui-${n}.png`,
    Buffer.from((await send("Page.captureScreenshot", { format: "png" })).result.data, "base64"),
  );
const Q = (s) => `document.querySelector('.workspace-leaf.mod-active ${s}')`;
await ev(`app.emulateMobile(true)`);
await zz(2500);
for (const [name, width, height] of [
  ["phone", 393, 852],
  ["tablet", 1180, 760],
]) {
  await send("Emulation.setDeviceMetricsOverride", { width, height, deviceScaleFactor: 2, mobile: true });
  await send("Emulation.setTouchEmulationEnabled", { enabled: true, maxTouchPoints: 5 });
  await zz(800);
  await ev(
    `(async()=>{window.__dlLog=[];const l=app.workspace.getLeaf(false);await l.setViewState({type:"empty"});await l.openFile(app.vault.getAbstractFileByPath("Pen.pdf"));for(let i=0;i<120&&!window.__dlLog.some(x=>x.ev==="present");i++)await new Promise(r=>setTimeout(r,50))})()`,
  );
  await zz(1500);
  await ev(`app.workspace.activeLeaf.view.bar.state({on:true,undo:true,redo:false})`);
  await zz(200);
  await shot(name);
  await ev(`${Q(name === "phone" ? '[aria-label="Colour"]' : '[aria-label="Colours"]')}.click()`);
  await zz(300);
  await shot(name + "-hsv");
  await ev(`[...document.querySelectorAll('.dl-seg button')].at(-1).click()`);
  await zz(200);
  console.log(
    name,
    "paste",
    await ev(
      `(()=>{const i=${Q(".dl-hex")};const out=[];for(const v of ['  E64980 ','#0af','oklch(70% 0.15 200)','rgb(10, 20, 30)','tomato','nonsense','#12b886']){i.value=v;i.dispatchEvent(new Event('input'));out.push(v.trim()+' > '+app.workspace.activeLeaf.view.host.pen.color[app.workspace.activeLeaf.view.host.pen.tool]+(i.classList.contains('is-wrong')?' (wrong)':''))}return out.join(' | ')})()`,
    ),
  );
  await shot(name + "-oklch");
  // Little room above a keyboard: only what is typed in stays.
  await send("Emulation.setDeviceMetricsOverride", {
    width,
    height: 480,
    deviceScaleFactor: 2,
    mobile: true,
  });
  await zz(400);
  const typing = (what) =>
    ev(
      `(()=>{${Q(".dl-hex")}.${what}();return ['.dl-area','.dl-hex'].map(s=>document.querySelector(s).isShown())+''})()`,
    );
  const [focus, blur] = [await typing("focus"), await typing("blur")];
  const ok = focus === "false,true" && blur === "true,true";
  console.log(ok ? "PASS" : "FAIL", name, "with a keyboard", focus, blur);
  await send("Emulation.setDeviceMetricsOverride", { width, height, deviceScaleFactor: 2, mobile: true });
  await zz(400);
  await ev(`[...document.querySelectorAll('.dl-foot button')].find(b=>/Pin/.test(b.textContent)).click()`);
  console.log("pinned", await ev(`JSON.stringify(app.workspace.activeLeaf.view.host.pen.palette)`));
  await ev(`${Q('[aria-label="Thickness"]')}.click()`);
  await zz(300);
  await shot(name + "-size");
  await ev(`${Q('[aria-label="Highlighter"]')}.click()`);
  await zz(200);
  await shot(name + "-mark");
  await ev(
    `(()=>{const p=app.workspace.activeLeaf.view.host.pen;p.tool='pen';p.palette.splice(8);p.color.pen='#000000';app.workspace.activeLeaf.view.bar.close();app.workspace.activeLeaf.view.bar.draw()})()`,
  );
}
process.exit();
