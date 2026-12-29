// Made by scripts/build.mjs.
declare module "engine:pack" {
  import type { Plugin } from "obsidian";
  /** The unpacked engine: a JSON list of [name, size], then the files' bytes. */
  export function load(plugin: Plugin): Promise<Uint8Array<ArrayBuffer>>;
}
declare module "engine:brotli" {
  const base64: string;
  export default base64;
}
declare module "engine:frame" {
  /** src/frame, bundled: runs in the PDF's frame before Darkline. */
  const script: string;
  export default script;
}
declare module "brotli-dec-wasm/web/bg.wasm" {
  const bytes: Uint8Array;
  export default bytes;
}
