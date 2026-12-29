// away.mjs <outdir>: menus over the PDF close at a tap beside them, and the colour space labels sit in the middle. Real touches; device awake, adb forward 9401.
import { execFileSync as x } from "node:child_process";
import fs from "node:fs";

const O = process.argv[2],
  ADB = process.env.DEV ? ["-s", process.env.DEV] : [];
const zz = (ms) => new Promise((r) => setTimeout(r, ms));
setTimeout(() => {
  console.log("timeout");
  process.exit(2);
}, 60000);
const sh = (c) => x("adb", [...ADB, "shell", c]).toString();
const l = await (await fetch("http://127.0.0.1:9401/json")).json();
const ws = new WebSocket(l.find((t) => t.url.startsWith("http://localhost")).webSocketDebuggerUrl);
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
let bad = 0;
const is = (what, ok, info = "") => {
  if (!ok) bad++;
  console.log(ok ? "PASS" : "FAIL", what, info);
};
const shot = (n) =>
  fs.writeFileSync(
    `${O}/away-${n}.png`,
    x("adb", [...ADB, "exec-out", "screencap", "-p"], { maxBuffer: 3e7 }),
  );
await ev(
  `(async()=>{let f=app.vault.getAbstractFileByPath("Away.pdf");if(f)await app.vault.delete(f);await app.vault.createBinary("Away.pdf",await app.vault.adapter.readBinary("arxiv.pdf"));window.__dlLog=[];const l=app.workspace.getLeaf(false);await l.setViewState({type:"empty"});await l.openFile(app.vault.getAbstractFileByPath("Away.pdf"));for(let i=0;i<120&&!window.__dlLog.some(x=>x.ev==="present");i++)await new Promise(r=>setTimeout(r,50))})()`,
);
await zz(1800);
const [iw, ih, R] = await ev("[innerWidth,innerHeight,devicePixelRatio]"),
  px = (v) => Math.round(v * R),
  tap = async (X, Y, ms) => {
    sh(
      ms
        ? `input touchscreen swipe ${px(X)} ${px(Y)} ${px(X)} ${px(Y)} ${ms}`
        : `input tap ${px(X)} ${px(Y)}`,
    );
    await zz(700);
  };
const place = () => ev("[...app.workspace.activeLeaf.view.host.place()]"),
  menus = () => ev(`document.querySelectorAll('.menu').length`);
const inside = (re) =>
  ev(
    `(()=>{const f=document.querySelector('.workspace-leaf.mod-active iframe'),o=f.getBoundingClientRect(),b=[...f.contentWindow.document.querySelectorAll('button')].find(b=>${re}.test(b.getAttribute('aria-label')||b.textContent))?.getBoundingClientRect();return b?[o.x+b.x+b.width/2,o.y+b.y+b.height/2]:null})()`,
  );
const p = await place(),
  o = await ev(
    `(()=>{const r=document.querySelector('.workspace-leaf.mod-active iframe').getBoundingClientRect();return [r.x,r.y]})()`,
  ),
  at = [o[0] + p[2] + 292 * p[0], o[1] + p[3] + 157 * p[0]]; // the title
await tap(...at, 800);
const b = await inside("/Link to note/");
is("a long press selects", !!b);
if (b) {
  await tap(...b);
  is("the link menu opens", (await menus()) === 1);
  shot("menu");
  await tap(iw * 0.12, ih * 0.6);
  is("a tap on the page closes it", (await menus()) === 0);
  is("and does nothing else", !!(await inside("/^(Draw|Zeichnen)$/")));
  await tap(...at);
  shot("again");
  is("a tap on the highlight opens it", (await menus()) === 1);
  sh(`input touchscreen swipe ${px(iw * 0.15)} ${px(ih * 0.7)} ${px(iw * 0.15)} ${px(ih * 0.55)} 300`);
  await zz(500);
  is("scrolling closes it", (await menus()) === 0);
}
await ev(
  `document.querySelector('.workspace-leaf.mod-active .view-actions [aria-label]:last-child').click()`,
);
await zz(500);
const own = await menus();
await tap(iw * 0.12, ih * 0.6);
is("Obsidian's own menu closes too", own === 1 && (await menus()) === 0, own);
await tap(...((await inside("/^(Draw|Zeichnen)$/")) ?? [0, 0]));
await zz(400);
await ev(`document.querySelector('.workspace-leaf.mod-active [aria-label="Colours"]').click()`);
await zz(400);
shot("labels");
console.log(
  await ev(
    `JSON.stringify([...document.querySelectorAll('.dl-seg button,.dl-foot button')].filter(b=>b.offsetParent).map(b=>{const r=document.createRange();r.selectNodeContents(b);const t=r.getBoundingClientRect(),q=b.getBoundingClientRect(),c=getComputedStyle(b);return [b.textContent,"text off centre by",+(t.y+t.height/2-q.y-q.height/2).toFixed(2),c.padding,c.height,c.lineHeight]}))`,
  ),
);
await ev(
  `(async()=>{app.workspace.activeLeaf.view.bar.close();await app.workspace.getLeaf(false).openFile(app.vault.getAbstractFileByPath("PenTest2.pdf"));await app.vault.delete(app.vault.getAbstractFileByPath("Away.pdf"))})()`,
);
console.log(bad ? "FAILED " + bad : "ALL PASS");
process.exit();
