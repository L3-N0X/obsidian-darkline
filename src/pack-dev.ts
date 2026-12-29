// The engine for `just dev`: a file beside main.js, so a rebuild need not pack it again.
import type { Plugin } from "obsidian";

export async function load(plugin: Plugin): Promise<Uint8Array> {
  return new Uint8Array(await plugin.app.vault.adapter.readBinary(`${plugin.manifest.dir}/engine.pack`));
}
