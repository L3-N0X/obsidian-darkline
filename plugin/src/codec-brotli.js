import init, { brotli_dec } from "brotli-dec-wasm/web";
import DECODER from "brotli-dec-wasm/web/bg.wasm";
export async function decode(bytes) { await init({ module_or_path: DECODER }); return brotli_dec(bytes); }
