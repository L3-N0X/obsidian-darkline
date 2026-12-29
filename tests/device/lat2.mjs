// lat.mjs <file>: writes like a hand (short strokes, 60 Hz samples), measures main-thread stalls, event delay and a CPU profile
import fs from "node:fs";

const [file, out] = process.argv.slice(2);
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
console.log(
  await ev(
    `(async()=>{window.__dlLog=[];await app.workspace.getLeaf(false).openFile(app.vault.getAbstractFileByPath("${file}"));for(let i=0;i<150&&!window.__dlLog.some(x=>x.ev==='present');i++)await new Promise(r=>setTimeout(r,100));await new Promise(r=>setTimeout(r,2500));return document.visibilityState})()`,
  ),
);
const b = await ev(
  `(()=>{const f=document.querySelector('.workspace-leaf.mod-active iframe'),o=f.getBoundingClientRect();const b=[...f.contentWindow.document.querySelectorAll('button')].find(b=>/^(Draw|Zeichnen)$/.test(b.getAttribute('aria-label')||b.textContent));const r=b.getBoundingClientRect();return [o.x+r.x+r.width/2,o.y+r.y+r.height/2]})()`,
);
await send("Input.dispatchTouchEvent", { type: "touchStart", touchPoints: [{ x: b[0], y: b[1] }] });
await zz(50);
await send("Input.dispatchTouchEvent", { type: "touchEnd", touchPoints: [] });
await zz(1200);
await ev(
  `(()=>{const f=document.querySelector('.workspace-leaf.mod-active iframe').contentWindow;const L=window.__lat={frames:[],strokes:[],delay:[]};let p=f.performance.now(),run=window.__run=true;const s=()=>{const n=f.performance.now();L.frames.push(n-p);p=n;if(window.__run)f.requestAnimationFrame(s)};f.requestAnimationFrame(s)})()`,
);
if (out) {
  await send("Profiler.enable");
  await send("Profiler.setSamplingInterval", { interval: 500 });
  await send("Profiler.start");
}
// synthesise inside the page at true 60 Hz so a blocked thread shows as late samples
await ev(`(async()=>{const f=document.querySelector('.workspace-leaf.mod-active iframe').contentWindow,c=f.document.querySelector('canvas'),L=window.__lat;const ch=new f.MessageChannel();const e=(type,x,y,p,b)=>{if(type==='pointermove'&&'onpointerrawupdate' in f)e('pointerrawupdate',x,y,p,b);c.dispatchEvent(new f.PointerEvent(type,{bubbles:true,cancelable:true,composed:true,pointerId:77,pointerType:'pen',clientX:x,clientY:y,pressure:p,button:/move|raw/.test(type)?-1:0,buttons:b,isPrimary:true}))};
for(let k=0;k<8;k++){const x0=300+(k%7)*70,y0=300+Math.floor(k/7)*90;const start=f.performance.now();let worst=0;e('pointerdown',x0,y0,.4,1);for(let i=1;i<=16;i++){const due=start+i*16.7;await new Promise(r=>setTimeout(r,Math.max(0,due-f.performance.now())));worst=Math.max(worst,f.performance.now()-due);e('pointermove',x0+20*Math.sin(i/2.5),y0+i*2.5,.3+.3*Math.sin(i/5),1)}e('pointerup',x0,y0+42,0,0);L.strokes.push(Math.round(worst));await new Promise(r=>setTimeout(r,1000))}})()`);
await zz(300);
const r = await ev(
  `(()=>{window.__run=false;const L=window.__lat,a=L.frames.slice(2).sort((a,b)=>a-b),q=p=>Math.round(a[Math.floor(a.length*p)]);return {frames:a.length,p50:q(.5),p90:q(.9),max:q(.999),over50:a.filter(x=>x>50).length,worstLatePerStroke:L.strokes}})()`,
);
console.log(JSON.stringify(r));
if (out) {
  const p = (await send("Profiler.stop")).result.profile;
  fs.writeFileSync(out, JSON.stringify(p));
  const self = {},
    dt = p.timeDeltas;
  const n = new Map(p.nodes.map((n) => [n.id, n]));
  let tot = 0;
  p.samples.forEach((s, i) => {
    const c = n.get(s).callFrame,
      k = c.functionName || "(anon)";
    self[k] = (self[k] || 0) + dt[i] / 1000;
    tot += dt[i] / 1000;
  });
  console.log("total ms", Math.round(tot));
  console.log(
    Object.entries(self)
      .sort((a, b) => b[1] - a[1])
      .slice(0, 40)
      .map(([k, v]) => Math.round(v) + " " + k.slice(0, 150))
      .join("\n"),
  );
}
process.exit();
