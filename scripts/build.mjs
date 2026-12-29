// Builds the plugin into dist/, around the engine in build/engine-<mode> (`just engine`).
//
//   node scripts/build.mjs [fast|tiny]     what is released: everything inside main.js, compressed
//     --dev      readable, the engine as a file beside main.js; made in a moment
//     --watch    and again at every change; the plugin reloads itself
//     --check    only bundles the code, without an engine and without writing anything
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
function engineFolder() {
  const [asked] = args.filter((a) => !a.startsWith("--"));
  const built = (asked ? [asked] : dev ? ["fast", "tiny"] : ["tiny"])
    .map((mode) => `${root}/build/engine-${mode}`)
    .filter((folder) => fs.existsSync(`${folder}/app_bg.wasm`))
    .sort((a, b) => fs.statSync(`${b}/app_bg.wasm`).mtimeMs - fs.statSync(`${a}/app_bg.wasm`).mtimeMs);
  if (built.length) return built[0];
  console.error(`No engine to build around: run \`just engine ${asked ?? (dev ? "fast" : "tiny")}\` first.`);
  process.exit(1);
}

/** Darkline's web build and web-static/ as one block of bytes; src/engine.ts takes it apart again. */
async function pack() {
  const engine = engineFolder();
  const web = `${root}/build/web`;
  fs.rmSync(web, { recursive: true, force: true });
  fs.cpSync(`${root}/web-static`, web, { recursive: true });
  for (const name of ["app.js", "snippets"])
    fs.cpSync(`${engine}/${name}`, `${web}/${name}`, { recursive: true });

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
    .replace(/<script[^>]*src=[^>]*><\/script>/g, "")
    .replace(/<link[^>]*>/g, "")
    .replace("<head>", "")
    .replace(/(name="wasm-path" content=")[^"]*/, "$1./app_bg.wasm")
    .replace(/(name="wasm-bytes" content=")[^"]*/, `$1${wasm.length}`);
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
  const raw = await pack();
  fs.mkdirSync(dist, { recursive: true });
  for (const name of ["engine.pack", "dev-stamp"]) fs.rmSync(`${dist}/${name}`, { force: true });
  if (dev) fs.writeFileSync(`${dist}/engine.pack`, raw);
  else brotli = compress(raw);
  console.log(`engine ${mb(raw.length)}${dev ? "" : `, compressed ${mb(brotli.length)}`}`);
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
