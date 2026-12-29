import fs from "fs";import {execFileSync as x} from "child_process";const S=process.argv[2];const zz=ms=>new Promise(r=>setTimeout(r,ms));setTimeout(()=>{console.log("timeout");process.exit(2)},100000);
const l=await (await fetch("http://127.0.0.1:9401/json")).json();const t0=l.find(t=>t.url.startsWith("http://localhost"));const ws=new WebSocket(t0.webSocketDebuggerUrl);await new Promise(r=>ws.onopen=r);let id=0;const w={};ws.onmessage=m=>{const d=JSON.parse(m.data);w[d.id]?.(d)};const send=(method,params={})=>new Promise(r=>{w[++id]=r;ws.send(JSON.stringify({id,method,params}))});
const ev=async e=>{const r=await send("Runtime.evaluate",{expression:e,awaitPromise:true,returnByValue:true,userGesture:true});return r.result?.result?.value??r.result?.exceptionDetails?.exception?.description};
const cap=n=>fs.writeFileSync(`${S}/f${n}.png`,x(S+"/t.sh",["exec-out","screencap","-p"],{maxBuffer:3e7}));
const open=f=>ev(`(async()=>{window.__spike=[];const l=app.workspace.getLeaf(false);await l.openFile(app.vault.getAbstractFileByPath("${f}"));for(let i=0;i<150&&!window.__spike.some(x=>x.ev==='present');i++)await new Promise(r=>setTimeout(r,100));await new Promise(r=>setTimeout(r,2500))})()`);
const ink=()=>ev(`(async()=>{const p=await __loadPdfJs();const d=await p.getDocument({data:await app.vault.adapter.readBinary('Undo.pdf')}).promise;return JSON.stringify((await (await d.getPage(1)).getAnnotations()).filter(a=>a.subtype==='Ink').map(a=>[a.color&&[...a.color].join(','),a.borderStyle?.width]))})()`);
const click=q=>ev(`document.querySelector('.workspace-leaf.mod-active .dl-pen [aria-label="${q}"]').click()`);
await open("Undo.pdf");
const b=await ev(`(()=>{const f=document.querySelector('.workspace-leaf.mod-active iframe'),o=f.getBoundingClientRect();const b=[...f.contentWindow.document.querySelectorAll('button')].find(b=>/^(Draw|Zeichnen)$/.test(b.getAttribute('aria-label')||b.textContent));const r=b.getBoundingClientRect();return [o.x+r.x+r.width/2,o.y+r.y+r.height/2]})()`);
await send("Input.dispatchTouchEvent",{type:"touchStart",touchPoints:[{x:b[0],y:b[1]}]});await zz(50);await send("Input.dispatchTouchEvent",{type:"touchEnd",touchPoints:[]});await zz(1200);
const stroke=(X,Y,dx,dy)=>ev(`(()=>{const f=document.querySelector('.workspace-leaf.mod-active iframe').contentWindow,c=f.document.querySelector('canvas');const e=(t,x,y,p,b)=>c.dispatchEvent(new f.PointerEvent(t,{bubbles:true,cancelable:true,composed:true,pointerId:77,pointerType:'pen',clientX:x,clientY:y,pressure:p,button:0,buttons:b,isPrimary:true}));e('pointerdown',${X},${Y},.5,1);for(let i=1;i<=12;i++){const t='onpointerrawupdate' in f?'pointerrawupdate':'pointermove';e(t,${X}+${dx}*i/12+6*Math.sin(i),${Y}+${dy}*i/12,.3+.05*i,1)}e('pointerup',${X}+${dx},${Y}+${dy},0,0)})()`);
// 6 strokes, 3 instant undos before they are handed over
for(let k=0;k<6;k++)await stroke(350+k*90,330,20,70);for(let k=0;k<3;k++)await click("Undo");await zz(5000);console.log("6 drawn, 3 undone at once:",await ink());
// undo storm on committed strokes, while saving
for(let k=0;k<4;k++)await stroke(350+k*90,450,20,70);await zz(3300);for(let k=0;k<4;k++){await click("Undo");await zz(60)}cap(1);await zz(5000);console.log("4 more, undone during redraw/save (want 3):",await ink());cap(2);
await click("Redo");await zz(2600);console.log("redo (want 4):",await ink());
await click("#e03131");await stroke(700,450,200,0);await click("Highlighter");await stroke(350,560,350,0);await zz(4600);console.log("red + marker (want 6):",await ink());cap(3);
await click("Eraser");await stroke(350,360,40,0);await zz(4600);console.log("erase first (want 5):",await ink());await click("Done");await zz(1500);cap(4);
await click("Pen").catch(()=>{});await open("arxiv.pdf");await open("Undo.pdf");console.log("reopened:",await ink());
console.log(await ev(`JSON.stringify(window.__spike.filter(x=>/error|reject|foreign|reload/.test(x.ev)))`));process.exit()
