// tab.mjs eval <js> | shot file | reload
import fs from "node:fs";

const [cmd, a] = process.argv.slice(2);
setTimeout(() => {
  console.log("timeout");
  process.exit(2);
}, 25000);
const l = await (await fetch("http://127.0.0.1:9401/json")).json();
const t = l.find((t) => t.url.startsWith("http://localhost"));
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
if (cmd === "eval") {
  const r = await send("Runtime.evaluate", {
    expression: a,
    awaitPromise: true,
    returnByValue: true,
    userGesture: true,
  });
  console.log(JSON.stringify(r.result?.result?.value ?? r.result));
}
if (cmd === "shot") {
  fs.writeFileSync(
    a,
    Buffer.from((await send("Page.captureScreenshot", { format: "png" })).result.data, "base64"),
  );
  console.log("ok");
}
if (cmd === "reload") {
  await send("Page.reload");
  console.log("ok");
}
process.exit();
