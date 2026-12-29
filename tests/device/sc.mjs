import { execFile, execFileSync } from "node:child_process";
import fs from "node:fs";

const [S, file, quality] = process.argv.slice(2);
setTimeout(() => {
  console.log("timeout");
  process.exit(2);
}, 40000);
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
  const r = await send("Runtime.evaluate", { expression: e, awaitPromise: true, returnByValue: true });
  return r.result?.result?.value ?? r.result?.exceptionDetails?.exception?.description;
};
await ev(
  `(async()=>{{const p=app.plugins.plugins["darkline-pdf"];p.settings.quality="${quality}";await p.save()}window.__dlLog=[];const l=app.workspace.getLeaf(false);await l.setViewState({type:'empty'});await l.openFile(app.vault.getAbstractFileByPath('${file}'));for(let i=0;i<150&&!window.__dlLog.some(x=>x.ev==='present');i++)await new Promise(r=>setTimeout(r,100));await new Promise(r=>setTimeout(r,2500))})()`,
);
if (!process.argv[5])
  fs.writeFileSync(
    `${S}/q${quality}.png`,
    execFileSync(
      "adb",
      [...(process.env.DEV ? ["-s", process.env.DEV] : []), "exec-out", "screencap", "-p"],
      { maxBuffer: 3e7 },
    ),
  );
for (const round of [1, 2]) {
  await ev(
    `(()=>{const a=window.__a=[];let p=performance.now();window.__run=true;const s=()=>{const n=performance.now();a.push(n-p);p=n;if(window.__run)requestAnimationFrame(s)};requestAnimationFrame(s)})()`,
  );
  await new Promise((r) =>
    execFile(
      "adb",
      [
        ...(process.env.DEV ? ["-s", process.env.DEV] : []),
        "shell",
        `for i in 1 2 3 4 5; do input swipe 1400 ${round === 1 ? "1500 1400 600" : "600 1400 1500"} 220; sleep 0.35; done`,
      ],
      r,
    ),
  );
  console.log(
    `${quality} round ${round}`,
    await ev(
      `(()=>{window.__run=false;const a=window.__a.slice(2).sort((x,y)=>x-y),q=p=>Math.round(a[Math.floor(a.length*p)]);return JSON.stringify({n:a.length,p50:q(.5),p90:q(.9),max:q(.999),over40:a.filter(x=>x>40).length})})()`,
    ),
  );
}
process.exit();
