// menu.mjs <file> <outdir>: works the pen menu and the colour panel with Android's own touches, then writes. Needs the device awake, adb forward 9401.
import { execFileSync as x } from "node:child_process";
import fs from "node:fs";

const [file, O] = process.argv.slice(2),
  ADB = process.env.DEV ? ["-s", process.env.DEV] : [];
const zz = (ms) => new Promise((r) => setTimeout(r, ms));
setTimeout(() => {
  console.log("timeout");
  process.exit(2);
}, 75000);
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
    `${O}/menu-${n}.png`,
    x("adb", [...ADB, "exec-out", "screencap", "-p"], { maxBuffer: 3e7 }),
  );
await ev(
  `(async()=>{window.__dlLog=[];const l=app.workspace.getLeaf(false);await l.setViewState({type:"empty"});await l.openFile(app.vault.getAbstractFileByPath("${file}"));for(let i=0;i<120&&!window.__dlLog.some(x=>x.ev==="present");i++)await new Promise(r=>setTimeout(r,50))})()`,
);
await zz(1500);
const [iw, ih, R] = await ev("[innerWidth,innerHeight,devicePixelRatio]");
const box = (q) =>
  ev(
    `(()=>{const b=[...document.querySelectorAll('.workspace-leaf.mod-active '+${JSON.stringify(q)})].filter(e=>e.offsetParent!==null)[0]?.getBoundingClientRect();return b?[b.x,b.y,b.width,b.height]:null})()`,
  );
const px = (v) => Math.round(v * R),
  tapAt = async (x, y) => {
    sh(`input tap ${px(x)} ${px(y)}`);
    await zz(350);
  },
  tap = async (q, fx = 0.5, fy = 0.5) => {
    const b = await box(q);
    if (!b) throw new Error("not there: " + q);
    await tapAt(b[0] + b[2] * fx, b[1] + b[3] * fy);
  };
const drag = async (q, a, b) => {
  const r = await box(q);
  sh(
    `input swipe ${[
      [a, 0],
      [b, 0],
    ]
      .flatMap(([p]) => [px(r[0] + r[2] * p[0]), px(r[1] + r[3] * p[1])])
      .join(" ")} 350`,
  );
  await zz(300);
};
const pen = () => ev(`JSON.parse(JSON.stringify(app.workspace.activeLeaf.view.host.pen))`),
  kept = await ev(`JSON.stringify(app.plugins.plugins["darkline-pdf"].settings.pen)`);
try {
  const d = await ev(
    `(()=>{const f=document.querySelector('.workspace-leaf.mod-active iframe'),o=f.getBoundingClientRect(),b=[...f.contentWindow.document.querySelectorAll('button,[role=button]')].find(b=>/^(Draw|Zeichnen)/.test(b.getAttribute('aria-label')||b.textContent))?.getBoundingClientRect();return b?[o.x+b.x+b.width/2,o.y+b.y+b.height/2]:null})()`,
  );
  await tapAt(...d);
  await zz(500);
  is("Draw opens the pen menu", !!(await box(".dl-pen")));
  shot("bar");
  const b = await box(".dl-pen");
  is(
    "the menu lies on the screen",
    b[0] >= 0 && b[0] + b[2] <= iw && b[1] + b[3] <= ih,
    b.map(Math.round).join(),
  );
  const c0 = await pen();
  await tap((await box('[aria-label="Colours"]')) ? '[aria-label="Colours"]' : '[aria-label="Colour"]');
  const p = await box(".dl-panel");
  is(
    "the colour panel lies on the screen",
    p && p[0] >= 0 && p[1] >= 0 && p[0] + p[2] <= iw && p[1] + p[3] <= ih,
    p?.map(Math.round).join(),
  );
  await tap('[data-space="hsv"]');
  await drag(".dl-area", [0.2, 0.2], [0.85, 0.15]);
  const c1 = await pen();
  is("a finger tweaks the colour", c1.color.pen !== c0.color.pen, c1.color.pen);
  await drag(".dl-hue", [0.1, 0.5], [0.6, 0.5]);
  const c2 = await pen();
  is("and the hue", c2.color.pen !== c1.color.pen, c2.color.pen);
  shot("hsv");
  await tap('[data-space="oklch"]');
  await drag(".dl-area", [0.3, 0.5], [0.7, 0.4]);
  const c3 = await pen();
  is("OKLCH too", c3.color.pen !== c2.color.pen, c3.color.pen);
  shot("oklch");
  await tap(".dl-hex");
  await zz(900);
  shot("keyboard");
  const h = await box(".dl-hex"),
    q = await box(".dl-panel");
  is(
    "the field stays in view over the keyboard",
    h && h[1] >= q[1] && h[1] + h[3] <= q[1] + q[3] && (await box(".dl-pen"))[1] < b[1] - 100,
    JSON.stringify([h, q].map((b) => b?.map(Math.round))),
  );
  await ev(`document.activeElement.select?.()`);
  sh("input text 0ca678");
  await zz(400);
  const c4 = await pen();
  is("a typed colour counts", c4.color.pen.toLowerCase() === "#0ca678", c4.color.pen);
  sh("input keyevent 66");
  await zz(700);
  if (!(await box(".dl-panel"))) await tap('[aria-label="Colours"]');
  const n = c4.palette.length;
  const pin = await ev(
    `(()=>{const b=[...document.querySelectorAll('.dl-foot button')].find(b=>/Pin/.test(b.textContent)).getBoundingClientRect();return [b.x+b.width/2,b.y+b.height/2]})()`,
  );
  await tapAt(...pin);
  const c5 = await pen();
  is("Pin adds it", c5.palette.length === n + 1, c5.palette.at(-1));
  await tap('[aria-label="Thickness"]');
  await zz(200);
  shot("size");
  const s0 = (await pen()).width.pen;
  await drag(".dl-size", [0.2, 0.5], [0.6, 0.5]);
  const s1 = (await pen()).width.pen;
  is("a finger sets the thickness", s1 !== s0, `${s0} > ${s1} pt`);
  const X = px(iw * 0.5),
    Y = px(ih * 0.45);
  sh(`input stylus swipe ${X} ${Y} ${X + px(150)} ${Y} 350`);
  await zz(400);
  is("writing closes the panel", !(await box(".dl-panel")));
  await zz(3500);
  shot("ink");
  is(
    "saved without errors",
    await ev(`window.__dlLog.some(x=>x.ev==="save")&&!window.__dlLog.some(x=>/error|reject/.test(x.ev))`),
  );
} catch (e) {
  is("ran to the end", false, e.message);
}
await ev(
  `(async()=>{const p=app.plugins.plugins["darkline-pdf"];Object.assign(p.settings.pen,${kept});await p.save()})()`,
);
console.log(bad ? "FAILED " + bad : "ALL PASS");
process.exit();
