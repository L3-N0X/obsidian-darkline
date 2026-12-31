// paper.mjs mobile|desktop: a new note on paper made by the plugin or from a template, pages like the one that is
// read, and what was written is still there and can be erased after opening it again.
import fs from "node:fs";

const mobile = process.argv[2] === "mobile";
const O = process.argv[3] ?? "/tmp";
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
setTimeout(() => {
  console.log("timeout");
  process.exit(2);
}, 90000);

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
const command = (name) => run(`app.commands.executeCommandById("darkline-pdf:${name}")`);
const shot = async (name) =>
  fs.writeFileSync(
    `${O}/paper-${mobile ? "mobile" : "desktop"}-${name}.png`,
    Buffer.from((await send("Page.captureScreenshot", { format: "png" })).data, "base64"),
  );
const drawn = () => yes(`window.__dlLog.some((x) => x.ev === "warm")`, 20000);
const saved = async (act) => {
  await run("window.__dlLog = []");
  await act();
  const ok = await yes(`window.__dlLog.some((x) => x.ev === "save")`);
  await sleep(300);
  return ok;
};
/** Presses at a place, with a finger where there is one. */
const press = async ([x, y]) => {
  if (mobile) {
    await send("Input.dispatchTouchEvent", { type: "touchStart", touchPoints: [{ x, y }] });
    await sleep(50);
    return send("Input.dispatchTouchEvent", { type: "touchEnd", touchPoints: [] });
  }
  const mouse = (type, more) => send("Input.dispatchMouseEvent", { type, x, y, ...more });
  await mouse("mouseMoved");
  await mouse("mousePressed", { button: "left", buttons: 1, clickCount: 1 });
  await mouse("mouseReleased", { button: "left", clickCount: 1 });
};
const pen = async (y) => {
  const [left, top, width] = await run(`(() => {
    const r = ${VIEW}.frame.getBoundingClientRect();
    return [r.x, r.y, r.width];
  })()`);
  const event = (type, t, buttons) =>
    send("Input.dispatchMouseEvent", {
      type,
      x: left + width * (0.35 + 0.3 * t),
      y: top + y,
      button: "left",
      buttons,
      force: 0.6,
      pointerType: "pen",
      clickCount: 1,
    });
  await event("mousePressed", 0, 1);
  for (let i = 1; i <= 15; i++) await event("mouseMoved", i / 15, 1);
  await event("mouseReleased", 1, 0);
};
/** Darkline's own Draw, which brings the pen's menu. */
const draw = async () => {
  const where = `(() => {
    const f = ${VIEW}.frame.getBoundingClientRect();
    const named = (b) => /^Draw/.test(b.getAttribute("aria-label") || b.textContent);
    const r = [...${VIEW}.frame.contentDocument.querySelectorAll("button")].find(named)?.getBoundingClientRect();
    return r ? [f.x + r.x + r.width / 2, f.y + r.y + r.height / 2] : null;
  })()`;
  await yes(`!!${where}`);
  await sleep(500);
  await press(await run(where));
  const out = await yes(`${VIEW}.contentEl.querySelector(".dl-pen").isShown()`);
  await sleep(500);
  return out;
};
const menu = (label) => run(`${VIEW}.contentEl.querySelector('.dl-pen [aria-label="${label}"]').click()`);
/** Answers the dialog: what to put into its fields, by their names, then Create. */
const create = async (answers = {}, name = "") => {
  await yes(`!!document.querySelector(".dl-new")`);
  await run(`(() => {
    for (const [name, value] of Object.entries(${JSON.stringify(answers)})) {
      const row = [...document.querySelectorAll(".dl-new .setting-item")]
        .find((s) => s.querySelector(".setting-item-name").textContent.startsWith(name));
      const field = row.querySelector("select,input[type=text]");
      field.value = value;
      field.dispatchEvent(new Event(field.matches("select") ? "change" : "input"));
    }
  })()`);
  await sleep(300);
  if (name) await shot(name);
  await run(`window.__dlLog = []; document.querySelector(".dl-new .mod-cta").click()`);
  await yes(`!document.querySelector(".dl-new") && !!${VIEW}.host`);
};
const path = `${VIEW}.file?.path`;
/** How many drawings each page has, and how many lines are printed on it, as Obsidian's viewer reads them. */
const pagesOf = async (file) =>
  JSON.parse(
    await run(`(async () => {
      const data = await app.vault.readBinary(app.vault.getFileByPath(${JSON.stringify(file)}));
      const pdf = await pdfjsLib.getDocument({ data }).promise;
      const out = [];
      for (let i = 1; i <= pdf.numPages; i++) {
        const page = await pdf.getPage(i);
        const marks = await page.getAnnotations();
        const { fnArray } = await page.getOperatorList({ annotationMode: 0 });
        out.push([marks.length, fnArray.filter((f) => f === pdfjsLib.OPS.constructPath).length > 0]);
      }
      return JSON.stringify(out);
    })()`),
  );

await run(`app.emulateMobile(${mobile})`);
await sleep(2500);
const [width, height] = mobile ? [393, 852] : [1280, 860];
await send("Emulation.setDeviceMetricsOverride", { width, height, deviceScaleFactor: 1, mobile });
await send("Emulation.setTouchEmulationEnabled", { enabled: mobile, maxTouchPoints: 5 });
await yes("app.workspace.layoutReady === true");

await run(`window.__failed = []; {
  const { error } = console;
  console.error = (...a) => { window.__failed.push(a.join(" ")); error(...a); };
}`);
await command("new-note");
await create({ Name: "Maths", Paper: "dots", "Space between": "7" }, "dialog");
is("a new note is made and opened", await yes(`${path} === "Maths.pdf"`), await run(path));
is("and drawn", await drawn());
is(
  "its paper is remembered",
  await yes(`${PLUGIN}.settings.paper.style === "dots" && ${PLUGIN}.settings.paper.gap === 7`),
);
is("Draw opens the pen's menu", await draw());
is("and nothing in it is pressed yet", !(await run(`!!${VIEW}.contentEl.querySelector(".dl-panel")`)));
is("a stroke is saved", await saved(() => pen(300)));
is("a page is added from the pen's menu", await saved(() => menu("New page like this one")));
is("it is shown", await yes(`${VIEW}.page() === 1`), await run(`${VIEW}.page()`));
is("the pen is still out", await run(`${VIEW}.contentEl.querySelector(".dl-pen").isShown()`));
await sleep(600);
is(
  "and writes there",
  await saved(async () => {
    await pen(300);
    await pen(360);
  }),
);
await shot("second");
is("the command adds one, too", await saved(() => command("new-page")));

// Closed and opened again, what was written can be erased.
await run(`${VIEW}.leaf.setViewState({ type: "empty" })`);
await sleep(1500);
await command("new-note");
await create({ Name: "Maths" });
is(
  "a second one never takes the place of the first",
  await yes(`${path} === "Maths 1.pdf"`),
  await run(path),
);
await drawn();
await run(`window.__dlLog = []; app.workspace.getLeaf(false).openFile(app.vault.getFileByPath("Maths.pdf"))`);
await drawn();
await run(`${VIEW}.setEphemeralState({ subpath: "#page=2" })`);
await yes(`${VIEW}.page() === 1`);
await draw();
await menu("Eraser");
is(
  "an old stroke can be erased",
  await saved(async () => {
    for (const y of [280, 300, 320]) await pen(y);
  }),
);

// A template: a PDF of one's own.
await run(`(async () => {
  await app.vault.createFolder("Paper");
  await app.vault.copy(app.vault.getFileByPath("Sample.pdf"), "Paper/Planner.pdf");
})()`);
await run(`${PLUGIN}.tab.setControlValue("templates", "Paper")`);
await command("new-note");
await create({ Name: "Week: 1/2", Paper: "/Paper/Planner.pdf" }, "template");
is(
  "a template is copied, under a name that is allowed",
  await yes(`${path} === "Week- 1-2.pdf"`),
  await run(path),
);
is(
  "as it is",
  await run(`(async () => {
    const [a, b] = await Promise.all(["Paper/Planner.pdf", "Week- 1-2.pdf"].map((p) => app.vault.readBinary(app.vault.getFileByPath(p))));
    return a.byteLength > 0 && a.byteLength === b.byteLength;
  })()`),
);
await drawn();
is("pages like its own can be added", await saved(() => command("new-page")));

await command("open-in-obsidian");
await yes("!!window.pdfjsLib");
const maths = await pagesOf("Maths.pdf");
is(
  "three pages of the same paper",
  maths.length === 3 && maths.every(([, lines]) => lines),
  JSON.stringify(maths),
);
is("with what is left on each", String(maths.map(([n]) => n)) === "1,1,0", JSON.stringify(maths));
const [planner, week] = [await pagesOf("Paper/Planner.pdf"), await pagesOf("Week- 1-2.pdf")];
is("the template stays as it was", week.length === planner.length + 1, `${planner.length} > ${week.length}`);
is("no dialog failed", !(await run("window.__failed.length")), await run("window.__failed.join()"));
is("no errors", !(await run(`window.__dlLog.some((x) => /error|reject/.test(x.ev))`)));
console.log(bad ? `FAILED ${bad}` : "ALL PASS");
process.exit(bad ? 1 : 0);
