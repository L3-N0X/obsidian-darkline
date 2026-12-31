// bar.mjs <outdir>: the toolbar settings, live, and what Darkline keeps for the desktop (test vault, port 9377)
import fs from "node:fs";

const O = process.argv[2];
const zz = (ms) => new Promise((r) => setTimeout(r, ms));
setTimeout(() => {
  console.log("timeout");
  process.exit(2);
}, 70000);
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
    `${O}/bar-${n}.png`,
    Buffer.from((await send("Page.captureScreenshot", { format: "png" })).result.data, "base64"),
  );
/** Darkline brings its buttons' names up to date when it has time: asks again until it fits, or 5 s are over. */
const settled = async (ask, fits) => {
  for (const end = Date.now() + 5000; ; await zz(100)) {
    const got = await ask();
    if (fits(got) || Date.now() > end) return got;
  }
};
let bad = 0;
const is = (what, ok, info = "") => {
    if (!ok) bad++;
    console.log(ok ? "PASS" : "FAIL", what, info);
  },
  P = `app.plugins.plugins["darkline-pdf"]`;
const size = async (width, height, mobile) => {
  await ev(`app.emulateMobile(${mobile})`);
  await zz(2500);
  await send("Emulation.setDeviceMetricsOverride", {
    width,
    height,
    deviceScaleFactor: mobile ? 2 : 1,
    mobile,
  });
  await send("Emulation.setTouchEmulationEnabled", { enabled: mobile, maxTouchPoints: 5 });
  await zz(600);
};
const open = async () => {
  await ev(
    `(async()=>{window.__dlLog=[];const l=app.workspace.getLeaf(false);await l.setViewState({type:"empty"});await l.openFile(app.vault.getAbstractFileByPath("Pen.pdf"));for(let i=0;i<120&&!window.__dlLog.some(x=>x.ev==="present");i++)await new Promise(r=>setTimeout(r,50))})()`,
  );
  await zz(1200);
};
const names = () =>
  ev(
    `[...document.querySelector('.workspace-leaf.mod-active iframe').contentWindow.document.querySelectorAll('button')].map(b=>b.getAttribute('aria-label')||b.textContent).join("|")`,
  );
const press = async (re) => {
  await ev(
    `(()=>{const f=document.querySelector('.workspace-leaf.mod-active iframe').contentWindow,b=[...f.document.querySelectorAll('button')].find(b=>${re}.test(b.getAttribute('aria-label')||b.textContent));b.click()})()`,
  );
  await zz(700);
};
/** Clicks in Obsidian's settings, on the page of the buttons. */
const click = async (find) => {
  await ev(`(()=>{const d=${P}.tab.containerEl.ownerDocument;(${find}).click()})()`);
  await zz(300);
};
const item = (name) =>
  `[...d.querySelectorAll('.setting-item')].find(r=>r.querySelector('.setting-item-name')?.textContent===${JSON.stringify(name)})`;
const hide = (name) => click(`${item(name)}.querySelector('[aria-label="Delete"]')`);
if (process.argv[3] === "settings") {
  for (const [n, a] of [
    ["phone", [393, 852, true]],
    ["desk", [1280, 860, false]],
  ]) {
    await size(...a);
    await ev(`(()=>{app.setting.open();app.setting.openTabById("darkline-pdf")})()`);
    await zz(900);
    await shot("settings-" + n);
    await ev(`app.setting.close()`);
  }
  process.exit();
}
const kept = await ev(`JSON.stringify([${P}.settings.buttons,${P}.settings.darkline,${P}.settings.toolbar])`);
await ev(
  `(async()=>{Object.assign(${P}.settings,{buttons:["pages","highlight","draw","sign","add","read","undo","find"],darkline:"",toolbar:"bar"});await ${P}.save()})()`,
);
await size(900, 1100, true);
await open();
const a = await names();
is("the usual buttons", /Pages\|Highlight\|Draw\|Sign\|Add\|All tools\|Reading mode\|Find\|More/.test(a), a);
is("no way back to Darkline's own start page", !/(^|\|)Back(\||$)/.test(a), a);
await shot("tablet");
const top = () => ev(`app.workspace.activeLeaf.view.host.place()[3]`);
const before = await top();
for (const side of ["left", "right"]) {
  await ev(
    `(()=>{${P}.settings.toolbar=${JSON.stringify(side)};app.workspace.activeLeaf.view.showButtons()})()`,
  );
  await zz(700);
  const there = (r) => r.n === 10 && r[side[0]] < 30 && r[side[0]] >= 0;
  const where = () =>
    ev(
      `(()=>{const f=app.workspace.activeLeaf.view.frame,b=[...f.contentDocument.querySelectorAll('button')].filter(b=>/^(Pages|Highlight|Draw|Sign|Add|All tools|Reading mode|Undo|Find|More)$/.test(b.getAttribute('aria-label'))).map(b=>b.getBoundingClientRect());return JSON.stringify({n:b.length,l:Math.min(...b.map(r=>r.left)),r:f.clientWidth-Math.max(...b.map(r=>r.right))})})()`,
    ).then(JSON.parse);
  const r = await settled(where, there);
  is(`it floats on the ${side}`, there(r), JSON.stringify(r));
  await shot(`tablet-${side}`);
}
is("the page moves up into the bar's room", (await top()) < before - 40, `${before} > ${await top()}`);
await ev(`(()=>{${P}.settings.toolbar="bar";app.workspace.activeLeaf.view.showButtons()})()`);
await zz(500);
is("and back", (await top()) === before, String(await top()));
await ev(`(()=>{app.setting.open();app.setting.openTabById("darkline-pdf")})()`);
await zz(700);
await shot("settings");
await click(item("Toolbar on phones and tablets"));
await zz(400);
await hide("Sign");
await hide("Pages");
await click(
  `d.querySelector('[aria-label="Add button"]')??[...d.querySelectorAll('.setting-item,button')].findLast(e=>e.textContent.trim()==="Add button")`,
);
await click(`[...d.querySelectorAll('.menu-item')].find(e=>e.textContent==="Underline")`);
await hide("Find");
// Dragging is Obsidian's: what it calls then.
await ev(
  `${P}.tab.settingItems.flatMap(g=>g.items??[]).find(i=>i.type==="page").items.find(i=>i.type==="list").onReorder(6,5)`,
);
await zz(200);
await shot("settings-own");
await ev(`app.setting.close()`);
await zz(900);
const chosen = (b) =>
  /Highlight\|Draw\|Add\|All tools\|Reading mode\|Underline\|More/.test(b) && !/Sign|Pages\|/.test(b);
const b = await settled(names, chosen),
  l = await ev(`${P}.settings.buttons.join()`);
is("they change at once, in the order chosen", chosen(b), b + "  " + l);
await shot("tablet-own");
await press("/^More$/");
const once = (m) => ["Find", "Pages"].every((n) => m.split("|").filter((x) => x === n).length === 1);
const m = await settled(names, once);
is("what is hidden is under More, once", once(m), m);
await shot("more");
await size(393, 852, true);
await open();
await shot("phone-own");
await size(1280, 860, false);
await open();
const f = await names();
await ev(
  `(()=>{const v=app.workspace.activeLeaf.view;v.host.touched=performance.now();v.frame.contentWindow.localStorage.setItem("reader-app:/:settings:v1",'appearance = "dark"\\n\\n[toolbar]\\ntools = ["highlight", "draw"]\\n')})()`,
);
await zz(500);
is(
  "Darkline's own settings are kept in the vault",
  (await ev(`${P}.settings.darkline`)) === '\n[toolbar]\ntools = ["highlight", "draw"]\n',
  JSON.stringify(await ev(`${P}.settings.darkline`)),
);
await open();
const g = await names();
is("and used at the next PDF", g.length < f.length, g);
await shot("desktop-own");
await ev(
  `(async()=>{const [b,d,t]=${kept};Object.assign(${P}.settings,{buttons:b,darkline:d,toolbar:t});await ${P}.save()})()`,
);
console.log(
  "errors",
  await ev(`JSON.stringify(window.__dlLog.filter(x=>/error|reject/.test(x.ev)))`),
  bad ? "FAILED " + bad : "ALL PASS",
);
process.exit();
