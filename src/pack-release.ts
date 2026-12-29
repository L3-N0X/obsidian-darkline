// The engine as it is released: compressed inside main.js.

import PACK from "engine:brotli";
import init, { brotli_dec } from "brotli-dec-wasm/web";
import DECODER from "brotli-dec-wasm/web/bg.wasm";

export async function load(): Promise<Uint8Array> {
  // Not the network: the quickest way to decode the text below.
  const packed = await (await window.fetch("data:application/octet-stream;base64," + PACK)).arrayBuffer();
  await init({ module_or_path: DECODER });
  return brotli_dec(new Uint8Array(packed));
}
