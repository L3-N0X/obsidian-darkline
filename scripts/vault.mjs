// An Obsidian of its own for this project, apart from yours: its own settings, its own vault, and the plugin in
// it linked to dist/.
//
//   node scripts/vault.mjs open           dev-vault/ in a window (port 9376); --hidden without one
//   node scripts/vault.mjs test [names]   tests/desktop/* without a window, each in a vault of its own
import { spawn } from "node:child_process";
import crypto from "node:crypto";
import fs from "node:fs";
import net from "node:net";
import path from "node:path";

const root = path.resolve(import.meta.dirname, "..");
const { id } = JSON.parse(fs.readFileSync(`${root}/manifest.json`, "utf8"));
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const PAPER = {
  url: "https://arxiv.org/pdf/1706.03762v7",
  sha256: "bdfaa68d8984f0dc02beaca527b76f207d99b666d31d1da728ee0728182df697",
};

async function paper() {
  const kept = `${root}/build/paper.pdf`;
  if (!fs.existsSync(kept)) {
    const got = await fetch(PAPER.url);
    if (!got.ok) throw new Error(`${PAPER.url}: ${got.status}`);
    const bytes = Buffer.from(await got.arrayBuffer());
    if (crypto.createHash("sha256").update(bytes).digest("hex") !== PAPER.sha256)
      throw new Error(`${PAPER.url} is not the file it was`);
    fs.mkdirSync(path.dirname(kept), { recursive: true });
    fs.writeFileSync(`${kept}.part`, bytes);
    fs.renameSync(`${kept}.part`, kept);
  }
  return kept;
}

/** Makes what is missing; notes and PDFs already there stay as they are. */
async function prepare(vault, profile) {
  if (!fs.existsSync(vault)) {
    fs.cpSync(`${root}/tests/vault`, vault, { recursive: true });
    fs.copyFileSync(await paper(), `${vault}/Paper.pdf`);
  }
  // Links to the files, not to the folder: the plugin's settings (data.json) then stay in each vault.
  const plugin = `${vault}/.obsidian/plugins/${id}`;
  fs.mkdirSync(plugin, { recursive: true });
  for (const name of ["main.js", "manifest.json", "styles.css", "engine.pack", "dev-stamp"]) {
    const link = `${plugin}/${name}`;
    if (!fs.lstatSync(link, { throwIfNoEntry: false }))
      fs.symlinkSync(path.relative(plugin, `${root}/dist/${name}`), link);
  }
  const enabled = `${vault}/.obsidian/community-plugins.json`;
  if (!fs.existsSync(enabled)) fs.writeFileSync(enabled, JSON.stringify([id]));

  if (!fs.existsSync(`${profile}/obsidian.json`)) {
    fs.mkdirSync(profile, { recursive: true });
    const key = crypto.createHash("sha256").update(vault).digest("hex").slice(0, 16);
    const vaults = { [key]: { path: vault, ts: Date.now(), open: true } };
    fs.writeFileSync(`${profile}/obsidian.json`, JSON.stringify({ vaults }));
  }
}

function start(profile, port, more = []) {
  const program = process.env.OBSIDIAN ?? ["/opt/Obsidian/obsidian", "/usr/bin/obsidian"].find(fs.existsSync);
  if (!program) throw new Error("Obsidian not found: set OBSIDIAN to its program");
  const log = fs.openSync(`${profile}/obsidian.log`, "w");
  const options = [`--user-data-dir=${profile}`, `--remote-debugging-port=${port}`, ...more];
  return spawn(program, options, { detached: true, stdio: ["ignore", log, log] });
}

/** Runs code in the vault's window. */
async function evaluate(port, expression) {
  const pages = await (await fetch(`http://127.0.0.1:${port}/json`)).json();
  const page = pages.find((p) => p.url.startsWith("app://obsidian.md"));
  if (!page) throw new Error("no window yet");
  const socket = new WebSocket(page.webSocketDebuggerUrl);
  await new Promise((yes, no) => Object.assign(socket, { onopen: yes, onerror: no }));
  const params = { expression, awaitPromise: true, returnByValue: true };
  const answer = new Promise((yes) => (socket.onmessage = (m) => yes(JSON.parse(m.data))));
  socket.send(JSON.stringify({ id: 1, method: "Runtime.evaluate", params }));
  const { result } = await answer;
  socket.close();
  return result?.result?.value;
}

/** A new profile first asks whether to trust the vault's plugins. It is ours: turn them on. */
async function ready(port) {
  const trust = `(async () => {
    if (!window.app?.workspace?.layoutReady) return false;
    if (!app.plugins.isEnabled()) await app.plugins.setEnable(true);
    document.querySelector(".modal.mod-trust-folder .modal-close-button, .modal.mod-trust-folder button")?.click();
    return !!app.plugins.plugins[${JSON.stringify(id)}];
  })()`;
  for (let i = 0; i < 60; i++) {
    if (await evaluate(port, trust).catch(() => false)) return;
    await sleep(500);
  }
  throw new Error(`the plugin did not start; see the console at http://127.0.0.1:${port}`);
}

/** A port of its own for each test: other worktrees may be testing, too. */
const freePort = () =>
  new Promise((yes, no) => {
    const server = net.createServer().on("error", no);
    server.listen(0, "127.0.0.1", () => {
      const { port } = server.address();
      server.close(() => yes(port));
    });
  });

const answers = (port) => evaluate(port, "1").then(Boolean, () => false);

const HIDDEN = [
  "--ozone-platform=headless",
  "--use-gl=angle",
  "--use-angle=swiftshader",
  "--enable-unsafe-swiftshader",
];

async function open(hidden) {
  const port = 9376;
  if (await answers(port)) return console.log("the test vault is open already");
  const profile = `${root}/build/obsidian/dev`;
  await prepare(`${root}/dev-vault`, profile);
  start(profile, port, hidden ? HIDDEN : []).unref();
  await ready(port);
  console.log(`dev-vault/ is open; its console: http://127.0.0.1:${port}`);
}

async function test(names) {
  if (!fs.existsSync(`${root}/dist/main.js`))
    throw new Error("nothing to test: run `just build` or `just dev` first");
  const all = fs.readdirSync(`${root}/tests/desktop`).map((f) => f.replace(/\.mjs$/, ""));
  const runs = (names.length ? names : all).flatMap((name) => {
    if (!all.includes(name)) throw new Error(`no test ${name}; there are ${all.join(", ")}`);
    // These behave differently in the touch layout and on the desktop.
    return ["links", "open", "paper", "settings"].includes(name)
      ? [
          [name, "mobile"],
          [name, "desktop"],
        ]
      : [[name]];
  });
  const shots = `${root}/build/shots`;
  fs.mkdirSync(shots, { recursive: true });
  await paper();
  const results = await Promise.all(
    runs.map(async ([name, kind]) => {
      const port = await freePort();
      const home = `${root}/build/obsidian/test-${kind ? `${name}-${kind}` : name}`;
      fs.rmSync(home, { recursive: true, force: true });
      await prepare(`${home}/vault`, `${home}/profile`);
      const obsidian = start(`${home}/profile`, port, HIDDEN);
      let output = "";
      try {
        await ready(port);
        const run = spawn("node", [`tests/desktop/${name}.mjs`, ...(kind ? [kind] : []), shots], {
          cwd: root,
          env: { ...process.env, PORT: String(port) },
        });
        for (const stream of [run.stdout, run.stderr]) stream.on("data", (d) => (output += d));
        const code = await new Promise((r) => run.on("close", r));
        const ok = code === 0 && !/^(FAIL|timeout)/m.test(output);
        console.log(`── ${name} ${kind ?? ""} ${ok ? "ok" : "FAILED"}\n${output.trimEnd()}`);
        return ok;
      } catch (e) {
        console.log(`── ${name} ${kind ?? ""} FAILED\n${output}${e.message}`);
        return false;
      } finally {
        process.kill(-obsidian.pid);
      }
    }),
  );
  process.exit(results.every(Boolean) ? 0 : 1);
}

const [command, ...names] = process.argv.slice(2);
if (command === "open") await open(names.includes("--hidden"));
else if (command === "test") await test(names);
else console.error("vault.mjs open | test [names]");
