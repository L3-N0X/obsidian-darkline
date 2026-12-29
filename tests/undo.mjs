// undo.mjs <file>: undo and redo of ink already in the page and not yet, across a scroll. Needs the tablet awake, adb forward 9401.
import {execFileSync as x} from "child_process"; const file=process.argv[2], ADB=process.env.DEV?["-s",process.env.DEV]:[];
const zz=ms=>new Promise(r=>setTimeout(r,ms)); setTimeout(()=>{console.log("timeout");process.exit(2)},75000);
const sh=c=>x("adb",[...ADB,"shell",c]).toString();
const l=await (await fetch("http://127.0.0.1:9401/json")).json();const ws=new WebSocket(l.find(t=>t.url.startsWith("http://localhost")).webSocketDebuggerUrl);await new Promise(r=>ws.onopen=r);let id=0;const w={};ws.onmessage=m=>{const d=JSON.parse(m.data);w[d.id]?.(d)};const send=(method,params={})=>new Promise(r=>{w[++id]=r;ws.send(JSON.stringify({id,method,params}))});
const ev=async e=>{const r=await send("Runtime.evaluate",{expression:e,awaitPromise:true,returnByValue:true,userGesture:true});return r.result?.result?.value??r.result?.exceptionDetails?.exception?.description};
const F="document.querySelector('.workspace-leaf.mod-active iframe')";
console.log("open",await ev(`(async()=>{window.__spike=[];const t=performance.now();const l=app.workspace.getLeaf(false);await l.setViewState({type:"empty"});await l.openFile(app.vault.getAbstractFileByPath("${file}"));for(let i=0;i<100&&!window.__spike.some(x=>x.ev==='present');i++)await new Promise(r=>setTimeout(r,100));return JSON.stringify(window.__spike.filter(x=>/engine|present|error|reject/.test(x.ev)))})()`));await zz(2500);
const b=await ev(`(()=>{const f=${F},o=f.getBoundingClientRect();const b=[...f.contentWindow.document.querySelectorAll('button')].find(b=>/^(Draw|Zeichnen)$/.test(b.getAttribute('aria-label')||b.textContent));const r=b.getBoundingClientRect();return [o.x+r.x+r.width/2,o.y+r.y+r.height/2,o.x,o.y,devicePixelRatio,innerWidth,innerHeight]})()`);
const [bx,by,ox,oy,R,W,H]=b; await send("Input.dispatchTouchEvent",{type:"touchStart",touchPoints:[{x:bx,y:by}]});await zz(50);await send("Input.dispatchTouchEvent",{type:"touchEnd",touchPoints:[]});await zz(1200); console.log("frame at",ox,oy);await ev(`document.querySelector('.workspace-leaf.mod-active .dl-pen [aria-label="Pen"]').click()`);
const place=()=>ev(`app.workspace.activeLeaf.view.host.place()&&Array.from(app.workspace.activeLeaf.view.host.place())`);
const want=[];
await ev(`(()=>{const h=app.workspace.activeLeaf.view.host,f=h.halt;window.__down=[];h.halt=()=>{f();const p=[...h.place()];__down.push({at:p[2+0]+p[1]*0,p,later:null});const d=__down.at(-1);setTimeout(()=>{d.later=[...h.place()]},200)}})()`);
// a stylus swipe from a to b in window points
async function pen(a,z){ sh(`input stylus swipe ${a.concat(z).map(v=>Math.round(v*R)).join(" ")} 250`);
  const {p,later}=await ev(`__down.at(-1)`); let k=0; for(let i=1;i<p.length;i+=5) if(a[1]-oy>=p[i+2]&&a[1]-oy<p[i+2]+p[i+4])k=i; const to=q=>[(q[0]-ox-p[k+1])/p[0],(q[1]-oy-p[k+2])/p[0]];
  const j=later?.findIndex((v,i)=>i%5===1&&v===p[k]); console.log("page moved under the pen:",later?(later[j+2]-p[k+2]).toFixed(1):"?");
  want.push({page:p[k],zoom:+p[0].toFixed(2),from:to(a),to:to(z)}); }
const finger=(a,z,ms)=>sh(`input touchscreen swipe ${a.concat(z).map(v=>Math.round(v*R)).join(" ")} ${ms}`);
const cx=W/2, stay=ms=>zz(ms);
const click=q=>ev(`document.querySelector('.workspace-leaf.mod-active .dl-pen [aria-label="${q}"]').click()`);
// ink now in the file
const count=()=>{x("adb",[...ADB,"pull",`/sdcard/Documents/DarklineTest/${file}`,"/tmp/dl-undo.pdf"]);let s;try{s=x("qpdf",["--qdf","--object-streams=disable","/tmp/dl-undo.pdf","-"],{maxBuffer:3e8})}catch(e){s=e.stdout}return s.toString("latin1").split("/Subtype /Ink").length-1};
// how long after a click the screen last changed: raw screenshots of the page area
const cap=()=>{const b=x("adb",[...ADB,"exec-out","screencap"],{maxBuffer:5e7});return b.subarray(16+2944*4*500,16+2944*4*1500)};
const timed=async(q)=>{const c0=cap(),t=Date.now();await click(q);const s=[];for(let i=0;i<9;i++){const a=Date.now()-t;s.push([a,cap()])}const last=s.at(-1)[1],k=s.findIndex(([,b])=>b.equals(last));return {changed:!c0.equals(last),finalSeenAtMs:s[k][0]}};
const had=count();let bad=0;const is=async(what,want)=>{const n=count()-had;if(n!==want)bad++;console.log(n===want?"PASS":"FAIL",what,n,"want",want)};
const line=(x,y)=>sh(`input stylus swipe ${[x,y,x,y+90].map(v=>Math.round(v*R)).join(" ")} 150`);
for(const d of [-150,-100,-50]) line(cx+d,300);
await zz(4500); await is("three written",3);
finger([cx+200,550],[cx+200,400],400); await zz(900);
for(const d of [0,50]) line(cx+d,300);
await click("Undo"); await click("Undo");           // both not in the page yet
console.log("undo of saved ink, first and last redraw ms:",JSON.stringify(await timed("Undo")));
await zz(2500); await is("two fresh + one saved undone",2);
await click("Undo");await zz(80);await click("Undo"); await zz(2500); await is("two more, quickly",0);
await click("Redo"); await zz(200); await click("Redo"); await zz(4500); await is("two redone",2);
console.log(bad?"FAILED "+bad:"ALL PASS", JSON.stringify(await ev(`__spike.filter(x=>/error|reject|foreign|reload/.test(x.ev))`)));process.exit();
