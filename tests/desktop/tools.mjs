// tools.mjs: on a phone, the toolbox opens and every tool in it works with the answers it suggests.
import fs from "node:fs";

const PORT = process.env.PORT ?? 9377;
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
setTimeout(() => {
  console.log("timeout");
  process.exit(2);
}, 90000);

const windows = await (await fetch(`http://127.0.0.1:${PORT}/json`)).json();
const socket = new WebSocket(windows.find((p) => p.url.startsWith("app://obsidian.md")).webSocketDebuggerUrl);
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
const until = async (expression, ms = 10000) => {
  for (const end = Date.now() + ms; Date.now() < end; await sleep(80))
    if ((await run(expression)) === true) return true;
  return false;
};
let bad = 0;
const is = (what, ok, info = "") => {
  if (!ok) bad++;
  console.log(ok ? "PASS" : "FAIL", what, info);
};
const shot = async (name) => {
  const { data } = await send("Page.captureScreenshot", { format: "png" });
  fs.writeFileSync(`${process.argv[2] ?? "."}/tools-${name}.png`, Buffer.from(data, "base64"));
};
const VIEW = "app.workspace.activeLeaf.view";
const touch = (type, ...points) =>
  send("Input.dispatchTouchEvent", { type, touchPoints: points.map(([x, y], i) => ({ x, y, id: i })) });
/** Taps one of Darkline's own buttons. */
const tap = async (name) => {
  const where = () =>
    run(`(() => {
    const f = ${VIEW}.frame.getBoundingClientRect();
    const b = [...${VIEW}.frame.contentDocument.querySelectorAll("button,[role=button]")]
      .find((b) => (b.getAttribute("aria-label") || b.textContent) === ${JSON.stringify(name)})?.getBoundingClientRect();
    return b ? [f.x + b.x + b.width / 2, f.y + b.y + b.height / 2] : null;
  })()`);
  let at = await where();
  for (let i = 0; i < 50 && !Array.isArray(at); i++) {
    await sleep(100); // their elements follow a moment after what is painted
    at = await where();
  }
  if (!Array.isArray(at)) return is(`there is a button ${name}`, false);
  await touch("touchStart", at);
  await sleep(50);
  await touch("touchEnd");
};

await run("app.emulateMobile(true)");
await sleep(2500);
await send("Emulation.setDeviceMetricsOverride", {
  width: 393,
  height: 852,
  deviceScaleFactor: 2,
  mobile: true,
});
await send("Emulation.setTouchEmulationEnabled", { enabled: true, maxTouchPoints: 5 });
await until("app.workspace.layoutReady === true");
const open = async (name) => {
  await run(`(async () => {
    window.__dlLog = [];
    await app.workspace.getLeaf(false).openFile(app.vault.getAbstractFileByPath(${JSON.stringify(name)}));
    while (!${VIEW}.host) await new Promise((r) => setTimeout(r, 10)); // the first PDF waits for the engine
    const { host } = ${VIEW};
    const { told } = host;
    window.__told = [];
    host.told = (t) => { window.__told.push(t); told(t); };
  })()`);
  is(`${name} is drawn`, await until(`window.__dlLog.some((x) => x.ev === "warm")`, 20000));
};
/** Clicks a button in the dialog on top. */
const click = (text) =>
  run(`(() => {
    const b = [...document.querySelectorAll(".modal")].at(-1)?.querySelectorAll("button") ?? [];
    [...b].filter((b) => b.textContent.trim() === ${JSON.stringify(text)}).at(-1)?.click();
  })()`);
const settled = () => until(`!document.querySelector(".modal")`, 2000); // they fade
/** Chooses a tool, and waits for its dialog if it has one. */
const choose = async (name, asks = true) => {
  await click(name);
  await until(`!document.querySelector(".dl-tools") && ${asks} === !!document.querySelector(".modal")`, 2000);
};
const answer = async (ms = 6000) => {
  await until(`window.__told.some((t) => t.done !== undefined || t.failed !== undefined)`, ms);
  return JSON.parse(
    await run(
      `JSON.stringify(window.__told.splice(0).find((t) => t.done !== undefined || t.failed !== undefined) ?? {})`,
    ),
  );
};
const wrong = () =>
  run(
    `[...document.querySelectorAll(".dl-wrong,.notice")].map((e) => e.textContent).filter(Boolean).join(" | ")`,
  );
const facts = async () => {
  await settled();
  await run(
    `window.__told = []; ${VIEW}.host.jobs.push({ job: '{"do":"tools"}', files: [] }); ${VIEW}.host.wake();`,
  );
  await until(`!!document.querySelector(".dl-tools")`);
  return JSON.parse(await run(`JSON.stringify(window.__told.splice(0)[0].tools)`));
};
const close = async () => {
  await run(`document.querySelector(".modal-header-button")?.click()`);
  await settled();
};

await run(`app.vault.copy(app.vault.getAbstractFileByPath("Sample.pdf"), "Tools.pdf").then(() => 0)`);
await open("Tools.pdf");
await tap("All tools");
is("the toolbox opens", await until(`!!document.querySelector(".dl-tools")`));
await sleep(300);
await shot("all");
const names = await run(`[...document.querySelectorAll(".dl-tools-grid button")].map((b) => b.textContent)`);
await close();
const had = (await facts()).pages;

await choose("Merge files");
await click("From vault");
await until(`!!document.querySelector(".suggestion-item")`);
await run(`(() => {
  const i = [...document.querySelectorAll(".suggestion-item")].find((s) => s.textContent.includes("Pen.pdf"));
  i.click();
})()`);
await sleep(300);
await shot("merge");
await click("Merge files");
const merged = await answer();
is("merges a file from the vault", /^Added/.test(merged.done), `${JSON.stringify(merged)} ${await wrong()}`);
is("and has its pages", (await facts()).pages > had);
await close();

const special = {
  "Merge files": null,
  "Header and footer": ["Header", "Top {page}"],
  Protect: ["Password", "secret"],
  "Remove watermarks": null, // after Watermark, below
};
for (const name of [...names.filter((n) => special[n] !== null), "Remove watermarks"]) {
  await facts();
  const asks = !/^(Arrange|Export|Recognise)/.test(name);
  await choose(name, asks);
  const fill = special[name];
  if (fill)
    await run(`for (const s of document.querySelectorAll(".modal .setting-item")) {
      if (!s.querySelector(".setting-item-name").textContent.startsWith(${JSON.stringify(fill[0])})) continue;
      const i = s.querySelector("input[type=text],input[type=password]");
      if (i) { i.value = ${JSON.stringify(fill[1])}; i.dispatchEvent(new Event("input")); }
    }`);
  if (name === "Protect") await shot("protect");
  if (asks) await click(name); // the dialog's own button
  if (/^(Arrange|Export|Recognise)/.test(name)) {
    await sleep(400);
    is(
      `${name} opens its sheet`,
      await until(`!!${VIEW}.frame.contentDocument.querySelector("[role=dialog]")`),
    );
    if (name.startsWith("Arrange")) await shot("arrange");
    continue;
  }
  const said = await answer();
  // The sample has nothing around its text to trim once it is cropped.
  is(name, said.done !== undefined, `${JSON.stringify(said)} ${await wrong()}`);
}
await sleep(1800);
await shot("after");
const files = await run(
  `app.vault.getFiles().map((f) => f.name).filter((n) => /^Tools /.test(n)).sort().join(", ")`,
);
is(
  "copies are new files",
  ["(pages)", "(protected)", "(PDF-A)", " - 01", " - 02"].every((s) => files.includes(s)),
  files,
);

is("no errors", !(await run(`window.__dlLog.some((x) => /error|reject/.test(x.ev))`)));
console.log(bad ? `FAILED ${bad}` : "ALL PASS");
process.exit(bad ? 1 : 0);
