// open.mjs mobile|desktop: the PDF clicked last is the one shown, whatever was open before and however fast it
// was, and an edit made just before leaving is in the file.
const KIND = process.argv[2] ?? "desktop";
const PORT = process.env.PORT ?? 9377;
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
setTimeout(() => {
  console.log("timeout");
  process.exit(2);
}, 75000);

const pages = await (await fetch(`http://127.0.0.1:${PORT}/json`)).json();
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
/** Asks again until the answer is yes. */
const until = async (expression, ms = 8000) => {
  for (const end = Date.now() + ms; Date.now() < end; await sleep(50))
    if ((await run(expression)) === true) return true;
  return false;
};
let bad = 0;
const is = (what, ok, info = "") => {
  if (!ok) bad++;
  console.log(ok ? "PASS" : "FAIL", what, info);
};
const VIEW = "app.workspace.activeLeaf.view";
/** The tab switched to this PDF and started building its frame, without waiting for the old one to leave. */
const started = (path, ms = 1500) =>
  until(`${VIEW}.file?.path === "${path}" && ${VIEW}.host?.name === "${path}"`, ms);
const shows = (path, ms = 12000) =>
  until(`${VIEW}.file?.path === "${path}" && shown(${VIEW}) === "${path}"`, ms);
const drawn = () => until(`window.__dlLog.some((x) => x.ev === "warm")`, 20000);
const open = async (path) => {
  await run(`window.__dlLog = []; go("${path}")`);
  if (!(await shows(path)) || !(await drawn())) console.log("FAIL", path, "does not open");
};
const middle = () =>
  run(`(() => {
    const r = ${VIEW}.frame.getBoundingClientRect();
    return { x: r.x + r.width / 2, y: r.y + r.height / 2 };
  })()`);
const mouse = (type, at, more = {}) =>
  send("Input.dispatchMouseEvent", { type, ...at, button: "left", clickCount: 1, ...more });
const press = async (clickCount = 1) => {
  const at = await middle();
  for (const type of ["mousePressed", "mouseReleased"]) await mouse(type, at, { clickCount });
};
const button = (name) =>
  run(`(() => {
    const f = ${VIEW}.frame, o = f.getBoundingClientRect();
    const named = (b) => (b.getAttribute("aria-label") || b.textContent) === "${name}";
    const r = [...f.contentDocument.querySelectorAll("button")].find(named).getBoundingClientRect();
    return { x: o.x + r.x + r.width / 2, y: o.y + r.y + r.height / 2 };
  })()`);

/** A stroke in the touch layout; on the desktop, a word highlighted. */
const edit = async () => {
  if (KIND === "mobile") {
    await send("Input.dispatchTouchEvent", { type: "touchStart", touchPoints: [await button("Draw")] });
    await send("Input.dispatchTouchEvent", { type: "touchEnd", touchPoints: [] });
    await until(`${VIEW}.contentEl.querySelector(".dl-pen").isShown()`);
    await sleep(400);
    const pen = { pointerType: "pen", force: 0.6 };
    const { x, y } = await middle();
    await mouse("mousePressed", { x: x - 100, y }, { ...pen, buttons: 1 });
    for (let i = -9; i <= 10; i++) await mouse("mouseMoved", { x: x + i * 10, y }, { ...pen, buttons: 1 });
    await mouse("mouseReleased", { x: x + 100, y }, pen);
    if (!(await until(`${VIEW}.host.unsaved()`, 1500))) is("the stroke is drawn", false);
    return;
  }
  // Drag across text instead of double-clicking: double-click has a 500 ms window that stalls under load.
  const { x, y } = await middle();
  await mouse("mouseMoved", { x: x - 60, y: y - 10 }, { button: "none", clickCount: 0 });
  await mouse("mousePressed", { x: x - 60, y: y - 10 }, { buttons: 1 });
  for (let i = 1; i <= 6; i++)
    await mouse("mouseMoved", { x: x - 60 + i * 20, y: y - 10 + i * 3 }, { buttons: 1, clickCount: 0 });
  await mouse("mouseReleased", { x: x + 60, y: y + 8 });
  await sleep(300);
  for (const type of ["keyDown", "keyUp"])
    await send("Input.dispatchKeyEvent", {
      type,
      key: "H",
      code: "KeyH",
      windowsVirtualKeyCode: 72,
      modifiers: 10,
    });
};
const size = (path) => run(`app.vault.adapter.stat("${path}").then((s) => s.size)`);

/** A new Edit.pdf, and a new tab for it. */
const fresh = () =>
  run(`(async () => {
    const old = fileAt("Edit.pdf");
    if (old) await app.vault.delete(old);
    await app.vault.createBinary("Edit.pdf", await app.vault.adapter.readBinary("Paper.pdf"));
    await app.workspace.getLeaf("tab").openFile(fileAt("Welcome.md"));
  })()`);

const touch = KIND === "mobile";
await run(`app.emulateMobile(${touch})`);
await sleep(2500);
await send("Emulation.setDeviceMetricsOverride", {
  width: touch ? 900 : 1280,
  height: touch ? 1100 : 860,
  deviceScaleFactor: 1,
  mobile: touch,
});
// Before a PDF opens: Darkline picks its layout then.
await send("Emulation.setTouchEmulationEnabled", { enabled: touch, maxTouchPoints: touch ? 5 : 1 });
await until("app.workspace.layoutReady");
await run(`(() => {
  window.fileAt = (path) => app.vault.getAbstractFileByPath(path);
  // As a click in the file list does it. Not waited for: nor does a user.
  window.go = (path) => void app.workspace.getLeaf(false).openFile(fileAt(path));
  // The PDF whose bytes the frame works with, not what the tab says.
  window.shown = (view) => {
    const frames = [...(view.contentEl?.querySelectorAll("iframe") ?? [])];
    const inside = frames.length === 1 ? frames[0].contentWindow : null;
    return (inside?.document.querySelector("canvas") && inside.__DL_HOST?.name) || "";
  };
})()`);

// The very first one waits for the engine, and is overtaken by another.
await run(`go("Sample.pdf")`);
await sleep(20);
await run(`go("Paper.pdf")`);
is("the engine still loading, the later click counts", await shows("Paper.pdf", 20000));

await open("Paper.pdf");
await press();
await run(`window.__dlLog = []; go("Sample.pdf")`);
is(
  "after a press in the page, another opens at once",
  (await started("Sample.pdf", 1500)) && (await shows("Sample.pdf")),
);
await drawn();
await press();
await run(`go("Pen.pdf")`);
await sleep(300);
await run(`go("How Tides Work.pdf")`);
is(
  "and one more, clicked meanwhile",
  (await started("How Tides Work.pdf", 1500)) && (await shows("How Tides Work.pdf")),
);
for (const path of ["Sample.pdf", "Welcome.md", "Pen.pdf", "Paper.pdf", "Scan.pdf"]) {
  await run(`go("${path}")`);
  await sleep(60);
}
is("of five in a row, the last", await shows("Scan.pdf"));
await run("window.__dlLog = []");
await run(`go("Sample.pdf")`);
await drawn();
await run(`window.__dlLog = []; go("Scan.pdf")`);
is("a scan opens", await shows("Scan.pdf"));
is("and is being recognised", await until(`window.__dlLog.some((x) => x.ev === "worker")`));
await run(`go("Paper.pdf")`);
is("which holds up nothing", (await started("Paper.pdf", 1500)) && (await shows("Paper.pdf")));

await run("window.__dlLog = []");
const beside = JSON.parse(
  await run(`(async () => {
    const a = app.workspace.getLeaf(false), b = app.workspace.createLeafBySplit(a, "vertical");
    await a.openFile(fileAt("Welcome.md"));
    await Promise.all([a.openFile(fileAt("Pen.pdf")), b.openFile(fileAt("Paper.pdf"))]);
    for (let i = 0; i < 200 && !(shown(a.view) && shown(b.view)); i++) await new Promise((r) => setTimeout(r, 50));
    const got = [shown(a.view), shown(b.view)];
    // Their frames share the log: a late "warm" of these would pass for the next PDF's.
    for (let i = 0; i < 200 && __dlLog.filter((x) => x.ev === "warm").length < 2; i++)
      await new Promise((r) => setTimeout(r, 50));
    app.workspace.setActiveLeaf(a);
    b.detach();
    return JSON.stringify(got);
  })()`),
);
is("two at once, each its own", String(beside) === "Pen.pdf,Paper.pdf", beside);

for (const [how, leave] of [
  ["another PDF", `go("Sample.pdf")`],
  ["a note", `go("Welcome.md")`],
  ["nothing, its tab closed", `app.workspace.activeLeaf.detach()`],
]) {
  await fresh();
  await open("Edit.pdf");
  const before = await size("Edit.pdf");
  await edit();
  await run(leave);
  const saved = await until(`app.vault.adapter.stat("Edit.pdf").then((s) => s.size !== ${before})`, 8000);
  is(`an edit is kept, leaving for ${how}`, saved);
  is(
    "and nothing stays behind",
    await until(`!document.querySelector("body > div > iframe, iframe[inert]")`, 3000),
  );
}

// Back before the edit is saved: it has to be waited for, not read without it and then in conflict.
await fresh();
await open("Edit.pdf");
const [before, writes] = [await size("Edit.pdf"), `window.__dlLog.filter((x) => x.ev === "save").length`];
await edit();
await run(`window.__dlLog = []; go("Sample.pdf")`);
await sleep(100);
await run(`go("Edit.pdf")`);
is("back at once, it opens", await shows("Edit.pdf"));
await sleep(2500);
const after = await size("Edit.pdf");
const read = await run(`${VIEW}.host.mtime === fileAt("Edit.pdf").stat.mtime`);
is("with the edit", after !== before && read === true && (await run(writes)) === 1, `${before} > ${after}`);
is("and no conflict", (await run(`!!fileAt("Edit (my changes).pdf")`)) === false);
is(
  "no errors",
  await run(`!window.__dlLog.some((x) => /error|reject/.test(x.ev))`),
  await run(`JSON.stringify(window.__dlLog.filter((x) => /error|reject/.test(x.ev)))`),
);
process.exit(bad ? 1 : 0);
