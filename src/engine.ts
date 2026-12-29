// Darkline's web build, made into one pack by scripts/build.mjs.

import { load } from "engine:pack";
import type { Plugin } from "obsidian";

export type Files = Map<string, Uint8Array<ArrayBuffer>>;

let files: Promise<Files> | null = null;
/** The engine's files by name, unpacked on first use and kept for the next PDF. */
export function engine(plugin: Plugin): Promise<Files> {
  return (files ??= load(plugin)
    .then(unpack)
    .catch((e: unknown) => {
      files = null;
      throw e;
    }));
}

/** A JSON list of [name, size] behind its own length, then the files' bytes. */
export function unpack(all: Uint8Array<ArrayBuffer>): Files {
  const size = new DataView(all.buffer, all.byteOffset).getUint32(0, true);
  const list = JSON.parse(new TextDecoder().decode(all.subarray(4, 4 + size))) as [string, number][];
  const out: Files = new Map();
  let at = 4 + size;
  for (const [name, n] of list) {
    out.set(name, all.subarray(at, at + n));
    at += n;
  }
  return out;
}
