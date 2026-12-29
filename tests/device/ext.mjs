import { execFileSync as x } from "node:child_process";
import fs from "node:fs";

const S = process.argv[2];
const zz = (ms) => new Promise((r) => setTimeout(r, ms));
setTimeout(() => {
  console.log("timeout");
  process.exit(2);
}, 70000);
const l = await (await fetch("http://127.0.0.1:9401/json")).json();
const t0 = l.find((t) => t.url.startsWith("http://localhost"));
const ws = new WebSocket(t0.webSocketDebuggerUrl);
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
const open = (f) =>
  ev(
    `(async()=>{window.__dlLog=[];await app.workspace.getLeaf(false).openFile(app.vault.getAbstractFileByPath("${f}"));for(let i=0;i<150&&!window.__dlLog.some(x=>x.ev==='present');i++)await new Promise(r=>setTimeout(r,100));await new Promise(r=>setTimeout(r,2500))})()`,
  );
const log = () =>
  ev(
    `JSON.stringify(window.__dlLog.filter(x=>/reload|foreign|save|error|reject|present/.test(x.ev)).map(x=>x.ev))`,
  );
const push = (a, b) =>
  x("adb", [
    ...(process.env.DEV ? ["-s", process.env.DEV] : []),
    "push",
    `${S}/phonevault/DarklineTest/${a}`,
    `/sdcard/Documents/DarklineTest/${b}`,
  ]);
await open("ExtA.pdf");
// pinch out
const c = [690, 520];
const t = (type, d) =>
  send("Input.dispatchTouchEvent", {
    type,
    touchPoints:
      d === null
        ? []
        : [
            { x: c[0] - d, y: c[1], id: 1 },
            { x: c[0] + d, y: c[1], id: 2 },
          ],
  });
await t("touchStart", 400);
for (let d = 390; d >= 130; d -= 13) {
  await t("touchMove", d);
  await zz(16);
}
await t("touchEnd", null);
await zz(2500);
fs.writeFileSync(
  S + "/zoom.png",
  x("adb", [...(process.env.DEV ? ["-s", process.env.DEV] : []), "exec-out", "screencap", "-p"], {
    maxBuffer: 3e7,
  }),
);
push("Sample.pdf", "ExtA.pdf");
await zz(5000);
console.log(
  "clean, changed outside:",
  await log(),
  "pages:",
  await ev(
    `[...document.querySelector('.workspace-leaf.mod-active iframe').contentWindow.document.querySelectorAll('button')].map(b=>b.getAttribute('aria-label')).find(b=>/von|of/.test(b))`,
  ),
);
await open("ExtB.pdf");
const b = await ev(
  `(()=>{const f=document.querySelector('.workspace-leaf.mod-active iframe'),o=f.getBoundingClientRect();const b=[...f.contentWindow.document.querySelectorAll('button')].find(b=>/^Zeichnen$/.test(b.getAttribute('aria-label')||b.textContent));const r=b.getBoundingClientRect();return [o.x+r.x+r.width/2,o.y+r.y+r.height/2]})()`,
);
await send("Input.dispatchTouchEvent", { type: "touchStart", touchPoints: [{ x: b[0], y: b[1] }] });
await zz(50);
await send("Input.dispatchTouchEvent", { type: "touchEnd", touchPoints: [] });
await zz(1000);
await ev(
  `(()=>{const f=document.querySelector('.workspace-leaf.mod-active iframe').contentWindow,c=f.document.querySelector('canvas');const e=(t,x,y,p,b)=>c.dispatchEvent(new f.PointerEvent(t,{bubbles:true,cancelable:true,composed:true,pointerId:77,pointerType:'pen',clientX:x,clientY:y,pressure:p,button:0,buttons:b,isPrimary:true}));e('pointerdown',400,400,.5,1);for(let i=1;i<=12;i++)e('onpointerrawupdate' in f?'pointerrawupdate':'pointermove',400+i*10,400+i*3,.6,1);e('pointerup',520,436,0,0)})()`,
);
push("Sample.pdf", "ExtB.pdf");
await zz(7000);
console.log("unsaved ink, changed outside:", await log());
console.log(
  await ev(
    `JSON.stringify([app.vault.getFiles().filter(f=>/^Ext/.test(f.path)).map(f=>[f.path,f.stat.size]),[...document.querySelectorAll('.notice')].map(n=>n.textContent)])`,
  ),
);
process.exit();
