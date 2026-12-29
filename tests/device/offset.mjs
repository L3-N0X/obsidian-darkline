// offset.mjs <file>: writes with Android's own stylus events after scrolling and zooming, and checks
// that the ink in the saved PDF is where the pen was. Needs the tablet awake, adb forward 9401.
import { execFileSync as x } from "node:child_process";

const file = process.argv[2],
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
const F = "document.querySelector('.workspace-leaf.mod-active iframe')";
console.log(
  "open",
  await ev(
    `(async()=>{window.__dlLog=[];const t=performance.now();const l=app.workspace.getLeaf(false);await l.setViewState({type:"empty"});await l.openFile(app.vault.getAbstractFileByPath("${file}"));for(let i=0;i<100&&!window.__dlLog.some(x=>x.ev==='present');i++)await new Promise(r=>setTimeout(r,100));return JSON.stringify(window.__dlLog.filter(x=>/engine|present|error|reject/.test(x.ev)))})()`,
  ),
);
await zz(2500);
const b = await ev(
  `(()=>{const f=${F},o=f.getBoundingClientRect();const b=[...f.contentWindow.document.querySelectorAll('button')].find(b=>/^(Draw|Zeichnen)$/.test(b.getAttribute('aria-label')||b.textContent));const r=b.getBoundingClientRect();return [o.x+r.x+r.width/2,o.y+r.y+r.height/2,o.x,o.y,devicePixelRatio,innerWidth,innerHeight]})()`,
);
const [bx, by, ox, oy, R, W, H] = b;
await send("Input.dispatchTouchEvent", { type: "touchStart", touchPoints: [{ x: bx, y: by }] });
await zz(50);
await send("Input.dispatchTouchEvent", { type: "touchEnd", touchPoints: [] });
await zz(1200);
console.log("frame at", ox, oy);
await ev(`document.querySelector('.workspace-leaf.mod-active .dl-pen [aria-label="Pen"]').click()`);
const want = [];
await ev(
  `(()=>{const h=app.workspace.activeLeaf.view.host,f=h.halt;window.__down=[];h.halt=()=>{f();const p=[...h.place()];__down.push({at:p[2+0]+p[1]*0,p,later:null});const d=__down.at(-1);setTimeout(()=>{d.later=[...h.place()]},200)}})()`,
);
// a stylus swipe from a to b in window points
async function pen(a, z) {
  sh(
    `input stylus swipe ${a
      .concat(z)
      .map((v) => Math.round(v * R))
      .join(" ")} 250`,
  );
  const { p, later } = await ev(`__down.at(-1)`);
  let k = 0;
  for (let i = 1; i < p.length; i += 5) if (a[1] - oy >= p[i + 2] && a[1] - oy < p[i + 2] + p[i + 4]) k = i;
  const to = (q) => [(q[0] - ox - p[k + 1]) / p[0], (q[1] - oy - p[k + 2]) / p[0]];
  const j = later?.findIndex((v, i) => i % 5 === 1 && v === p[k]);
  console.log("page moved under the pen:", later ? (later[j + 2] - p[k + 2]).toFixed(1) : "?");
  want.push({ page: p[k], zoom: +p[0].toFixed(2), from: to(a), to: to(z) });
}
const finger = (a, z, ms) =>
  sh(
    `input touchscreen swipe ${a
      .concat(z)
      .map((v) => Math.round(v * R))
      .join(" ")} ${ms}`,
  );
const cx = W / 2;
await pen([cx - 150, 250], [cx - 150, 400]);
await zz(700); // untouched page
finger([cx + 200, 550], [cx + 200, 350], 400);
await zz(500);
await pen([cx - 100, 250], [cx - 100, 400]); // scrolled, ink still pending
finger([cx + 200, 600], [cx + 200, 250], 80);
await zz(120);
await pen([cx - 50, 250], [cx - 50, 400]); // coasting
const zoom = async (s) => {
  const y = H / 2;
  for (const [type, i] of [
    ["touchStart", 0],
    ...Array.from({ length: 12 }, (_, i) => ["touchMove", i + 1]),
    ["touchEnd", 12],
  ]) {
    const d = 80 * (1 + ((s - 1) * i) / 12);
    await send("Input.dispatchTouchEvent", {
      type,
      touchPoints:
        type === "touchEnd"
          ? []
          : [
              { x: cx - d, y, id: 0 },
              { x: cx + d, y, id: 1 },
            ],
    });
    await zz(16);
  }
  await zz(900);
};
await zz(700);
await zoom(1.8);
await pen([cx, 300], [cx, 420]);
await zz(700);
await zoom(0.45);
await pen([cx + 60, 300], [cx + 60, 420]);
await zz(6000);
(await import("node:fs")).writeFileSync("/tmp/dl-want.json", JSON.stringify(want));
console.log(
  JSON.stringify(
    await ev(`window.__dlLog.filter(x=>/error|reject|flush|save|foreign/.test(x.ev)).map(x=>x.ev)`),
  ),
);
process.exit();
