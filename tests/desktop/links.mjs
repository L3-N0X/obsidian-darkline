// links.mjs [mobile]: from selected text to a link in a note and back, in the desktop test vault (port 9377)
const mobile = process.argv[2] === "mobile";
const zz = (ms) => new Promise((r) => setTimeout(r, ms));
setTimeout(() => {
  console.log("timeout");
  process.exit(2);
}, 70000);

import fs from "node:fs";

const O = process.argv[3] ?? "/tmp";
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
    `${O}/ln-${mobile ? "m" : "d"}-${n}.png`,
    Buffer.from((await send("Page.captureScreenshot", { format: "png" })).result.data, "base64"),
  );
let bad = 0;
const is = (what, ok, info = "") => {
  if (!ok) bad++;
  console.log(ok ? "PASS" : "FAIL", what, info);
};
await ev(`app.emulateMobile(${mobile})`);
await zz(2500);
const [W, H] = mobile ? [393, 852] : [1280, 860];
await send("Emulation.setDeviceMetricsOverride", {
  width: W,
  height: H,
  deviceScaleFactor: mobile ? 2 : 1,
  mobile,
});
await send("Emulation.setTouchEmulationEnabled", { enabled: mobile, maxTouchPoints: 5 });
await zz(600);
await ev(
  `(async()=>{for(const p of ["Link.pdf","Reading.md"]){const f=app.vault.getAbstractFileByPath(p);if(f)await app.vault.delete(f)}await app.vault.createBinary("Link.pdf",await app.vault.adapter.readBinary("Paper.pdf"));await app.vault.create("Reading.md","# Reading\\n\\nMy notes.\\n")})()`,
);
const open = (f) =>
  ev(
    `(async()=>{window.__dlLog=[];const l=app.workspace.getLeaf(false);await l.openFile(app.vault.getAbstractFileByPath("${f}"));if("${f}".endsWith(".pdf"))for(let i=0;i<120&&!window.__dlLog.some(x=>x.ev==="present");i++)await new Promise(r=>setTimeout(r,50))})()`,
  );
await open("Reading.md");
await zz(500);
await open("Link.pdf");
await zz(2000);
const o = await ev(
  `(()=>{const r=document.querySelector('.workspace-leaf.mod-active iframe').getBoundingClientRect();return [r.x,r.y,r.width,r.height]})()`,
);
const touch = async (x, y, hold = 60) => {
  await send("Input.dispatchTouchEvent", { type: "touchStart", touchPoints: [{ x, y }] });
  await zz(hold);
  await send("Input.dispatchTouchEvent", { type: "touchEnd", touchPoints: [] });
  await zz(500);
};
const mouse = (type, x, y, button = "left", clickCount = 1) =>
  send("Input.dispatchMouseEvent", {
    type,
    x,
    y,
    button,
    buttons: type === "mousePressed" ? (button === "right" ? 2 : 1) : 0,
    clickCount,
  });
const click = async (x, y, b = "left", n = 1) => {
  await mouse("mouseMoved", x, y, "none", 0);
  for (let i = 1; i <= n; i++) {
    await mouse("mousePressed", x, y, b, i);
    await zz(40);
    await mouse("mouseReleased", x, y, b, i);
    await zz(60);
  }
  await zz(900);
};
const button = (re) =>
  ev(
    `(()=>{const f=document.querySelector('.workspace-leaf.mod-active iframe'),o=f.getBoundingClientRect(),b=[...f.contentWindow.document.querySelectorAll('button,[role=button],[role=menuitem]')].find(b=>${re}.test(b.getAttribute('aria-label')||b.textContent));if(!b)return null;const r=b.getBoundingClientRect();return [o.x+r.x+r.width/2,o.y+r.y+r.height/2]})()`,
  );
const menu = () => ev(`[...document.querySelectorAll('.menu .menu-item-title')].map(e=>e.textContent)`),
  choose = async (re) => {
    await ev(`[...document.querySelectorAll('.menu .menu-item')].find(e=>${re}.test(e.textContent)).click()`);
    await zz(700);
  };
const [x, y] = mobile ? [W * 0.56, o[1] + 56 + W * 0.4] : [620, 440];
let at = [x, y]; // on the paper's title
for (const dy of [0, 6, -6, 12, -12]) {
  if (mobile) await touch(x, y + dy, 700);
  else {
    await click(x, y + dy, "left", 2);
    await click(x, y + dy, "right");
  }
  at = [x, y + dy];
  if (await button("/Link to note/")) break;
  if (!mobile) {
    await send("Input.dispatchKeyEvent", {
      type: "keyDown",
      key: "Escape",
      code: "Escape",
      windowsVirtualKeyCode: 27,
    });
    await zz(200);
  }
}
await shot("select");
const b = await button("/Link to note/");
is("selected text offers Link to note", !!b);
if (!b) process.exit(1);
if (mobile) await touch(...b);
else await click(...b);
await zz(700);
await shot("menu");
const m1 = await menu();
is("Obsidian's menu opens", m1?.includes("Add to Reading"), JSON.stringify(m1));
await choose("/^Add to Reading/");
await zz(2500);
const note = await ev(`app.vault.adapter.read("Reading.md")`);
is(
  "the note has quote and link",
  /> .+\n>\n> \[\[Link\.pdf#page=1&annotation=reader-[0-9a-f]+\|Link, p\. 1\]\]/.test(note),
  JSON.stringify(note),
);
if (mobile) {
  await touch(...at);
  await shot("tap");
  const m2 = await menu();
  is(
    "a tap on the highlight lists the note",
    m2?.includes("Open Reading") && m2.includes("Delete highlight"),
    JSON.stringify(m2),
  );
  await ev(`document.querySelectorAll('.menu').forEach(e=>e.remove())`);
}
const link = note.match(/\[\[([^|\]]+)/)?.[1];
await open("Reading.md");
await zz(400);
await ev(
  `(async()=>{window.__dlLog=[];await app.workspace.openLinkText(${JSON.stringify(link)},"Reading.md",false)})()`,
);
await zz(3200);
await shot("back");
is(
  "the link finds its highlight again",
  await ev(`window.__dlLog.some(x=>x.ev==="mark"&&x.m===2)`),
  await ev(`app.workspace.getActiveFile().path`),
);
if (mobile) {
  const p = await ev(`[...app.workspace.activeLeaf.view.host.place()]`);
  console.log(
    "page now at",
    p
      .slice(0, 4)
      .map((v) => Math.round(v * 10) / 10)
      .join(" "),
  );
}
console.log(
  "errors",
  await ev(`JSON.stringify(window.__dlLog.filter(x=>/error|reject/.test(x.ev)))`),
  bad ? "FAILED " + bad : "ALL PASS",
);
process.exit();
