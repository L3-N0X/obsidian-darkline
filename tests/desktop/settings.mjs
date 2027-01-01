// settings.mjs mobile|desktop: what is chosen in Obsidian's settings reaches the open PDF, what is chosen in
// Darkline reaches Obsidian's settings, and PDFs open in the viewer that was asked for.
import fs from "node:fs";

const mobile = process.argv[2] === "mobile";
const O = process.argv[3] ?? "/tmp";
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
setTimeout(() => {
  console.log("timeout");
  process.exit(2);
}, 75000);

const pages = await (await fetch(`http://127.0.0.1:${process.env.PORT ?? 9377}/json`)).json();
const socket = new WebSocket(pages.find((p) => p.url.startsWith("app://obsidian.md")).webSocketDebuggerUrl);
await new Promise((r) => (socket.onopen = r));
const waiting = new Map();
let id = 0;
socket.onmessage = (m) => {
  const answer = JSON.parse(m.data);
  waiting.get(answer.id)?.(answer.result);
};
const send = (method, params = {}) =>
  new Promise((r) => {
    waiting.set(++id, r);
    socket.send(JSON.stringify({ id, method, params }));
  });
const run = async (expression) => {
  const r = await send("Runtime.evaluate", { expression, awaitPromise: true, returnByValue: true });
  return r.result?.value ?? r.exceptionDetails?.exception?.description;
};
const until = async (test, ms = 10000) => {
  for (const end = Date.now() + ms; Date.now() < end; await sleep(100))
    if ((await test()) === true) return true;
  return false;
};
const yes = (expression, ms) => until(() => run(expression), ms);
let bad = 0;
const is = (what, ok, info = "") => {
  if (!ok) bad++;
  console.log(ok ? "PASS" : "FAIL", what, info);
};
const PLUGIN = `app.plugins.plugins["darkline-pdf"]`;
const VIEW = "app.workspace.getMostRecentLeaf().view";
const set = (key, value) =>
  run(`${PLUGIN}.tab.setControlValue(${JSON.stringify(key)}, ${JSON.stringify(value)})`);
/** While a view loads, Obsidian lets no other take its place. */
const type = (name) =>
  yes(
    `!app.workspace.getMostRecentLeaf().working && ${VIEW}.getViewType() === "${name}" && ${VIEW}.file?.path === "Paper.pdf"`,
  );
/** How light the middle of the PDF is, 0 to 255, or the bar above it. */
const light = async (bar = false) => {
  const shot = (await send("Page.captureScreenshot", { format: "png" })).data;
  return run(`(async () => {
    const image = new Image();
    image.src = "data:image/png;base64,${shot}";
    await image.decode();
    const r = ${VIEW}.contentEl.getBoundingClientRect(), k = image.width / innerWidth;
    const g = Object.assign(document.createElement("canvas"), { width: 100, height: 100 }).getContext("2d");
    g.drawImage(image, (r.x + r.width * 0.4) * k, (r.y + (${bar} ? 2 : r.height * 0.4)) * k, r.width * 0.2 * k, (${bar} ? 4 : r.height * 0.2) * k, 0, 0, 100, 100);
    const d = g.getImageData(0, 0, 100, 100).data;
    return Math.round(d.reduce((sum, v, i) => (i % 4 === 3 ? sum : sum + v), 0) / 30000);
  })()`);
};
const turns = async (dark, bar) => {
  const ok = await until(async () => (await light(bar)) < 110 === dark);
  return [ok, await light(bar)];
};
const shot = async (name) =>
  fs.writeFileSync(
    `${O}/settings-${mobile ? "mobile" : "desktop"}-${name}.png`,
    Buffer.from((await send("Page.captureScreenshot", { format: "png" })).data, "base64"),
  );

await run(`app.emulateMobile(${mobile})`);
await sleep(2500);
const [width, height] = mobile ? [393, 852] : [1280, 860];
await send("Emulation.setDeviceMetricsOverride", { width, height, deviceScaleFactor: 1, mobile });
await send("Emulation.setTouchEmulationEnabled", { enabled: mobile, maxTouchPoints: 5 });
await yes("app.workspace.layoutReady === true");
await run(`app.changeTheme("moonstone")`);
await run(`window.__dlLog = []; app.workspace.getLeaf(false).openFile(app.vault.getFileByPath("Paper.pdf"))`);
is(
  "a PDF opens in Darkline",
  (await type("darkline")) && (await yes(`window.__dlLog.some((x) => x.ev === "warm")`, 20000)),
);
is("its pages are light at first", ...(await turns(false)));

// The same page as before, also where Darkline has to start again.
const page = `${VIEW}.page()`;
await run(`${VIEW}.setEphemeralState({ subpath: "#page=5" })`);
is("a link leads to page 5", await yes(`${page} === 4`), await run(page));
await run(`window.__frame = ${VIEW}.frame`);
await set("darkline.page-theme", "dark");
is("dark pages show at once", ...(await turns(true)));
is("on the same page", await yes(`${page} === 4`), await run(page));
if (!mobile) is("without loading again", await run(`window.__frame === ${VIEW}.frame`));
await shot("dark");

await set("darkline.page-theme", "follow-app");
is("pages follow Obsidian: light", ...(await turns(false)));
await run(`app.changeTheme("obsidian")`);
is("and dark", ...(await turns(true)));
is("with the bar above them", ...(await turns(true, true)));
is("still on the same page", await yes(`${page} === 4`), await run(page));
await shot("theme");
await run(`app.changeTheme("moonstone")`);
// An edit that Darkline does not save by itself must not go with the old colours.
await run(`window.__frame = ${VIEW}.frame; ${VIEW}.host.dirty = () => true; app.changeTheme("moonstone")`);
await sleep(2000);
is("an unsaved edit is waited for", await run(`window.__frame === ${VIEW}.frame`));
await run(`${VIEW}.host.dirty = () => false`);
is("and light again", ...(await turns(false)));
is("with the bar", ...(await turns(false, true)));

const kept = `${PLUGIN}.app.vault.adapter.read(".obsidian/plugins/darkline-pdf/data.json").then(JSON.parse)`;
is("the choice is kept in the vault", await yes(`${kept}.then((d) => d.darkline.includes("follow-app"))`));

// As Darkline does it, right after a touch.
const [key, value] = mobile
  ? ["reader-app:/:dark-pages:v1", `"sepia"`]
  : [
      "reader-app:/:settings:v1",
      `localStorage.getItem("reader-app:/:settings:v1").replace("follow-app", "sepia")`,
    ];
await run(`${VIEW}.host.touched = performance.now();
  ${VIEW}.frame.contentWindow.localStorage.setItem("${key}", ${value})`);
is(
  "what is chosen in Darkline is in the settings",
  await yes(`${PLUGIN}.tab.getControlValue("darkline.page-theme") === "sepia"`),
  await run(`${PLUGIN}.settings.darkline`),
);

// Written past Obsidian, as sync does: it notices, and tells the plugin.
await run(`${kept}.then((d) => require("fs").writeFileSync(
  app.vault.adapter.getFullPath(".obsidian/plugins/darkline-pdf/data.json"),
  JSON.stringify({ ...d, buttons: ["draw"], darkline: "" })))`);
is(
  "settings from another device apply",
  await yes(
    `${VIEW}.host?.buttons === "draw" && ${PLUGIN}.tab.getControlValue("darkline.page-theme") === "original"`,
  ),
);

// The list of buttons, by what Obsidian calls for a click.
const list = `${PLUGIN}.tab.settingItems.flatMap((g) => g.items ?? []).find((i) => i.type === "page").items.find((i) => i.type === "list")`;
await run(`${PLUGIN}.settings.buttons = ["pages", "draw", "find"]; ${PLUGIN}.tab.update(); ${PLUGIN}.save()`);
await run(`${list}.onReorder(0, 2)`);
is("buttons can be sorted", await yes(`${VIEW}.host?.buttons === "draw,find,pages"`));
await run(`${list}.onDelete(1)`);
is("and hidden", await yes(`${VIEW}.host?.buttons === "draw,pages" && ${list}.items.length === 2`));

const command = (name) => run(`app.commands.executeCommandById("darkline-pdf:${name}")`);
await command("open-in-obsidian");
is("a command opens Obsidian's viewer", await type("pdf"));
await command("open-in-darkline");
is("and another one Darkline again", await type("darkline"));

const click = () =>
  run(
    `(async () => { await app.workspace.getLeaf("tab").openFile(app.vault.getFileByPath("Paper.pdf")); })()`,
  );
const menu = () =>
  run(`(async () => {
    const titles = [];
    const item = new Proxy({}, { get: (_, k) => (v) => (k === "setTitle" && titles.push(v), item) });
    app.workspace.trigger("file-menu", { addItem: (f) => f(item), addSeparator() {} }, app.vault.getFileByPath("Paper.pdf"), "test");
    return titles.filter((t) => /Darkline|PDF viewer/.test(t)).join();
  })()`);
is("the file menu offers the other viewer", (await menu()) === "Open in Obsidian's PDF viewer", await menu());
await set("open", false);
await click();
is("switched off, PDFs open in Obsidian's viewer", await type("pdf"));
is("and the menu offers Darkline", (await menu()) === "Open in Darkline", await menu());
await set("open", true);
await click();
is("switched on, in Darkline", await type("darkline"));
await run(`app.plugins.disablePlugin("darkline-pdf")`);
await click();
is("without the plugin, Obsidian's viewer is back", await type("pdf"));
process.exit(bad ? 1 : 0);
