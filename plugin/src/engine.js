// Darkline's web build, packed into this plugin's one file (scripts/pack.mjs): a JSON list of
// [name, size], then the files' bytes, all compressed together.
import { decode } from "engine:codec";
import PACK from "engine:pack";

let files = null;
/** The engine's files by name, unpacked on first use and kept for the next PDF. */
export function engine() { return (files ??= unpack().catch((e) => { files = null; throw e; })); }

async function unpack() {
  const packed = new Uint8Array(await (await fetch("data:application/octet-stream;base64," + PACK)).arrayBuffer());
  const all = await decode(packed), size = new DataView(all.buffer, all.byteOffset).getUint32(0, true);
  const list = JSON.parse(new TextDecoder().decode(all.subarray(4, 4 + size))), out = new Map(); let at = 4 + size;
  for (const [name, n] of list) { out.set(name, all.subarray(at, at + n)); at += n; }
  return out;
}
