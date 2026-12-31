// Builds the plugin into dist/, around the engine in build/engine-<mode> (`just engine`).
//
//   node scripts/build.mjs [fast|tiny]     what is released: everything inside main.js, compressed
//     --dev      readable, the engine as a file beside main.js; made in a moment
//     --watch    and again at every change; the plugin reloads itself
//     --check    only bundles the code, without an engine and without writing anything
//
// Without an engine built here, a release build takes the one CI published with the same version, if it was made
// from the same patches. So the released main.js can be made again without Rust, as Obsidian's directory does.
import crypto from "node:crypto";
import fs from "node:fs";
import path from "node:path";
import zlib from "node:zlib";
import esbuild from "esbuild";

const root = path.resolve(import.meta.dirname, "..");
const args = process.argv.slice(2);
const flag = (name) => args.includes(`--${name}`);
const [check, watch] = [flag("check"), flag("watch")];
const dev = flag("dev") || watch;
const dist = `${root}/dist`;
const mb = (n) => `${(n / 1048576).toFixed(1)} MB`;

/** The engine asked for, or whichever was built last. */
function builtEngine() {
  const [asked] = args.filter((a) => !a.startsWith("--"));
  const built = (asked ? [asked] : dev ? ["fast", "tiny"] : ["tiny"])
    .map((mode) => `${root}/build/engine-${mode}`)
    .filter((folder) => fs.existsSync(`${folder}/app_bg.wasm`))
    .sort((a, b) => fs.statSync(`${b}/app_bg.wasm`).mtimeMs - fs.statSync(`${a}/app_bg.wasm`).mtimeMs);
  return built[0];
}

/** The compressed engine's file beside a release, named after all that it is made from. */
const packName = () => {
  const from = ["patches/darkline.patch", "patches/rune.patch"].concat(
    ["versions.sh", "engine.sh", "build.mjs"].map((f) => `scripts/${f}`),
  );
  const hash = crypto.createHash("sha256");
  for (const name of from) hash.update(fs.readFileSync(`${root}/${name}`));
  return `engine-${hash.digest("hex").slice(0, 16)}.br`;
};

/** The compressed engine from the release of this version. */
async function releasedEngine() {
  const { version } = JSON.parse(fs.readFileSync(`${root}/manifest.json`, "utf8"));
  const url = `https://github.com/L3-N0X/obsidian-darkline/releases/download/${version}/${packName()}`;
  const got = args.some((a) => !a.startsWith("--")) || dev ? null : await fetch(url).catch(() => null);
  if (!got?.ok) {
    console.error(`No engine to build around: run \`just engine ${dev ? "fast" : "tiny"}\` first.`);
    process.exit(1);
  }
  console.log(`no engine built here: taking the one released with ${version}`);
  return Buffer.from(await got.arrayBuffer());
}

/** Where the files of Darkline's web release say what its own build would fill in. */
const FILL = {
  "index.html": [
    [/<!--.*?-->\n?/gs, ""],
    [/<script[^>]*src=[^>]*><\/script>/g, ""],
    [/%MODULES%|<head>/g, ""],
    [/%NAME%/g, "Darkline"],
    [/%WASM_PATH%/g, "./app_bg.wasm"],
    [/%VERSION%|%GOOGLE_CLIENT_ID%/g, ""],
  ],
  // Known by name, app.js becomes part of the bundle.
  "boot.js": [[/import\((?:retry\.href|appUrl)\)/g, 'import("./app.js")']],
  "ocr/ocr-storage.js": [[/%OCR_MODEL_BASE%/g, "https://anoma.ly/release/darkline/files/"]],
};
const ENTRY = 'import "./pwa.js";\nimport "./boot.js";\n';

/** Darkline's web build as one block of bytes; src/engine.ts takes it apart again. */
async function pack(engine) {
  const web = `${root}/build/web`;
  fs.rmSync(web, { recursive: true, force: true });
  fs.cpSync(engine, web, { recursive: true, filter: (f) => !f.endsWith("app_bg.wasm") });
  fs.writeFileSync(`${web}/entry.js`, ENTRY);
  for (const [name, changes] of Object.entries(FILL)) {
    let text = fs.readFileSync(`${web}/${name}`, "utf8");
    for (const [from, to] of changes) {
      if (text.search(from) < 0) throw new Error(`Darkline's ${name} has changed: no ${from} in it`);
      text = text.replace(from, to);
    }
    fs.writeFileSync(`${web}/${name}`, text);
  }

  // The snippets load the text recognition by a URL; here it has to be part of the bundle.
  const byUrl = "import(new URL('./ocr/ocr-bridge.js', document.baseURI).href)";
  for (const file of fs.globSync(`${web}/snippets/reader-desktop-*/*`)) {
    const code = fs.readFileSync(file, "utf8");
    fs.writeFileSync(file, code.replaceAll(byUrl, "import('../../ocr/ocr-bridge.js')"));
  }
  const bundle = async (entry) => {
    const out = await esbuild.build({
      entryPoints: [`${web}/${entry}`],
      bundle: true,
      minify: true,
      format: "esm",
      define: { "import.meta.url": "__DL_BASE" },
      write: false,
      logLevel: "error",
    });
    return Buffer.from(out.outputFiles[0].contents);
  };

  const wasm = fs.readFileSync(`${engine}/app_bg.wasm`);
  const html = fs
    .readFileSync(`${web}/index.html`, "utf8")
    .replace("%WASM_BYTES%", String(wasm.length))
    .replace("%ICON%", `data:image/png;base64,${fs.readFileSync(`${web}/icon.png`, "base64")}`);
  const files = {
    "index.html": Buffer.from(html),
    "dl.js": await bundle("entry.js"),
    "ocr-worker.js": await bundle("ocr/ocr-worker.js"),
    "sign-worker.js": await bundle("sign/worker.js"),
    "app_bg.wasm": wasm,
  };
  const more = ["assets", "locales"].flatMap((d) => fs.readdirSync(`${web}/${d}`).map((f) => `${d}/${f}`));
  for (const name of ["ocr/ocr_bg.wasm", "sign/sign_bg.wasm", ...more])
    files[name] = fs.readFileSync(`${web}/${name}`);

  const list = Buffer.from(JSON.stringify(Object.entries(files).map(([name, b]) => [name, b.length])));
  const size = Buffer.alloc(4);
  size.writeUInt32LE(list.length);
  return Buffer.concat([size, list, ...Object.values(files)]);
}

/** Brotli at its best takes a minute or two: the result is kept until the bytes change. */
function compress(raw) {
  const hash = crypto.createHash("sha256").update(raw).digest("hex").slice(0, 16);
  const kept = `${root}/build/packs/${hash}.br`;
  if (!fs.existsSync(kept)) {
    console.log("compressing the engine, a minute or two …");
    const c = zlib.constants;
    const params = {
      [c.BROTLI_PARAM_QUALITY]: 11,
      [c.BROTLI_PARAM_LGWIN]: 24,
      [c.BROTLI_PARAM_SIZE_HINT]: raw.length,
    };
    const small = zlib.brotliCompressSync(raw, { params });
    fs.mkdirSync(path.dirname(kept), { recursive: true });
    fs.writeFileSync(`${kept}.part`, small);
    fs.renameSync(`${kept}.part`, kept); // never half a file
  }
  return fs.readFileSync(kept);
}

/** What src/ imports as `engine:…` (src/virtual.d.ts). */
const virtual = (brotli) => ({
  name: "engine",
  setup(build) {
    build.onResolve({ filter: /^engine:pack$/ }, () => ({
      path: `${root}/src/pack-${dev ? "dev" : "release"}.ts`,
    }));
    build.onResolve({ filter: /^engine:/ }, (a) => ({ path: a.path, namespace: "engine" }));
    build.onLoad({ filter: /brotli/, namespace: "engine" }, () => ({
      contents: brotli.toString("base64"),
      loader: "text",
    }));
    build.onLoad({ filter: /frame/, namespace: "engine" }, async () => {
      const out = await esbuild.build({
        entryPoints: [`${root}/src/frame/index.ts`],
        bundle: true,
        minify: !dev,
        format: "iife",
        target: "es2022",
        write: false,
        metafile: true,
        logLevel: "error",
        absWorkingDir: root,
      });
      return {
        contents: out.outputFiles[0].text,
        loader: "text",
        watchFiles: Object.keys(out.metafile.inputs).map((f) => path.resolve(root, f)),
      };
    });
  },
});

/** The files beside main.js. The stamp comes last: it tells a running dev build to reload. */
const finish = {
  name: "finish",
  setup(build) {
    build.onStart(() => void (build.started = performance.now()));
    build.onLoad({ filter: /src\/main\.ts$/ }, (a) => ({
      contents: fs.readFileSync(a.path, "utf8"),
      loader: "ts",
      watchFiles: [a.path, `${root}/src/styles.css`, `${root}/manifest.json`],
    }));
    build.onEnd((result) => {
      if (result.errors.length) return;
      fs.copyFileSync(`${root}/manifest.json`, `${dist}/manifest.json`);
      fs.copyFileSync(`${root}/src/styles.css`, `${dist}/styles.css`);
      if (dev) fs.writeFileSync(`${dist}/dev-stamp`, String(Date.now()));
      const took = Math.round(performance.now() - build.started);
      console.log(`dist/main.js ${mb(fs.statSync(`${dist}/main.js`).size)}, ${took} ms`);
    });
  },
};

let brotli = Buffer.alloc(0);
if (!check) {
  const engine = builtEngine();
  const raw = engine && (await pack(engine));
  if (!raw) brotli = await releasedEngine();
  else if (!dev) brotli = compress(raw);
  fs.mkdirSync(dist, { recursive: true });
  for (const name of fs.readdirSync(dist))
    if (/^(engine.*|dev-stamp)$/.test(name)) fs.rmSync(`${dist}/${name}`);
  if (dev) fs.writeFileSync(`${dist}/engine.pack`, raw);
  else fs.writeFileSync(`${dist}/${packName()}`, brotli);
  console.log(
    `engine ${mb((raw ?? brotli).length)}${dev || !raw ? "" : `, compressed ${mb(brotli.length)}`}`,
  );
}

const options = {
  entryPoints: [`${root}/src/main.ts`],
  bundle: true,
  format: "cjs",
  target: "es2022",
  external: ["obsidian"],
  loader: { ".wasm": "binary" },
  define: { __DEV__: String(dev), "import.meta.url": '""' },
  minify: !dev,
  sourcemap: dev ? "inline" : false,
  legalComments: "none",
  plugins: [virtual(brotli), ...(check ? [] : [finish])],
  outfile: `${dist}/main.js`,
  write: !check,
  logLevel: "warning",
};
if (watch) {
  const context = await esbuild.context(options);
  await context.watch();
  console.log("watching src/ …");
} else {
  await esbuild.build(options);
  if (check) console.log("bundles");
}
