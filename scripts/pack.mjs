// pack.mjs <fast|small|tiny> [brotli|gzip]: builds dist/{main.js,manifest.json,styles.css} from build/engine-<mode>.
import fs from "fs"; import path from "path"; import zlib from "zlib"; import crypto from "crypto"; import esbuild from "esbuild";
const root = path.resolve(import.meta.dirname, ".."), [mode = "small", codec = "brotli"] = process.argv.slice(2);
const eng = `${root}/build/engine-${mode}`, web = `${root}/build/web-${mode}`, cp = (a, b) => fs.cpSync(a, b, { recursive: true });
fs.rmSync(web, { recursive: true, force: true }); cp(`${root}/web-static`, web); cp(`${eng}/app.js`, `${web}/app.js`); cp(`${eng}/snippets`, `${web}/snippets`);
for (const d of fs.readdirSync(`${web}/snippets`).filter((d) => d.startsWith("reader-desktop-"))) for (const f of fs.readdirSync(`${web}/snippets/${d}`)) {
  const p = `${web}/snippets/${d}/${f}`; fs.writeFileSync(p, fs.readFileSync(p, "utf8").replaceAll("import(new URL('./ocr/ocr-bridge.js', document.baseURI).href)", "import('../../ocr/ocr-bridge.js')"));
}
const js = async (entry) => Buffer.from((await esbuild.build({ entryPoints: [`${web}/${entry}`], bundle: true, minify: true, format: "esm", define: { "import.meta.url": "__DL_BASE" }, write: false, logLevel: "error" })).outputFiles[0].contents);
const html = fs.readFileSync(`${web}/index.html`, "utf8").replace(/<script[^>]*src=[^>]*><\/script>/g, "").replace(/<link[^>]*>/g, "").replace("<head>", "").replace(/(name="wasm-path" content=")[^"]*/, "$1./app_bg.wasm").replace(/(name="wasm-bytes" content=")[^"]*/, `$1${fs.statSync(`${eng}/app_bg.wasm`).size}`);
const files = { "index.html": Buffer.from(html), "dl.js": await js("entry.js"), "ocr-worker.js": await js("ocr/ocr-worker.js"), "sign-worker.js": await js("sign/worker.js"), "app_bg.wasm": fs.readFileSync(`${eng}/app_bg.wasm`) };
for (const [name, from] of [["ocr/ocr_bg.wasm", web], ["sign/sign_bg.wasm", web], ...["assets", "locales"].flatMap((d) => fs.readdirSync(`${web}/${d}`).map((f) => [`${d}/${f}`, web]))]) if (fs.existsSync(`${from}/${name}`)) files[name] = fs.readFileSync(`${from}/${name}`);
const list = Buffer.from(JSON.stringify(Object.entries(files).map(([n, b]) => [n, b.length]))), head = Buffer.alloc(4); head.writeUInt32LE(list.length);
const raw = Buffer.concat([head, list, ...Object.values(files)]);
// Brotli at its best takes a minute or two: keep the result until the files change.
const cache = `${root}/build/pack-${crypto.createHash("sha256").update(raw).digest("hex").slice(0, 16)}.${codec}`;
if (!fs.existsSync(cache)) fs.writeFileSync(cache, codec === "gzip" ? zlib.gzipSync(raw, { level: 9 }) : zlib.brotliCompressSync(raw, { params: { [zlib.constants.BROTLI_PARAM_QUALITY]: 11, [zlib.constants.BROTLI_PARAM_LGWIN]: 24, [zlib.constants.BROTLI_PARAM_SIZE_HINT]: raw.length } }));
const packed = fs.readFileSync(cache);
const virtual = { name: "engine", setup(b) {
  b.onResolve({ filter: /^engine:/ }, (a) => ({ path: a.path, namespace: "engine" }));
  b.onLoad({ filter: /./, namespace: "engine" }, (a) => a.path === "engine:pack" ? { contents: packed.toString("base64"), loader: "text" } : { contents: fs.readFileSync(`${root}/plugin/src/codec-${codec}.js`, "utf8"), resolveDir: root, loader: "js" });
  b.onLoad({ filter: /src\/frame\/.*\.js$/ }, async (a) => ({ contents: (await esbuild.transform(fs.readFileSync(a.path, "utf8"), { minify: mode !== "fast" })).code, loader: "text" }));
} };
fs.mkdirSync(`${root}/dist`, { recursive: true });
await esbuild.build({ entryPoints: [`${root}/plugin/src/main.js`], bundle: true, format: "cjs", target: "es2022", external: ["obsidian"], loader: { ".wasm": "binary" }, define: { "import.meta.url": "\"\"" }, minify: mode !== "fast", plugins: [virtual], outfile: `${root}/dist/main.js`, logLevel: "error", legalComments: "none" });
for (const f of ["manifest.json", "styles.css"]) cp(`${root}/plugin/${f}`, `${root}/dist/${f}`);
const mb = (n) => (n / 1048576).toFixed(2) + " MB"; console.log(`unpacked ${mb(raw.length)}, ${codec} ${mb(packed.length)}, main.js ${mb(fs.statSync(`${root}/dist/main.js`).size)}`);
