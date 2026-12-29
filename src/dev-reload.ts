import { Notice, type Plugin } from "obsidian";

/** Turns the plugin off and on when a new build arrives. Only in `just dev` builds. */
export function reloadOnBuild(plugin: Plugin): void {
  const { app, manifest } = plugin;
  const stamp = `${manifest.dir}/dev-stamp`; // written last by scripts/build.mjs
  const read = () => app.vault.adapter.read(stamp).catch(() => "");
  let first: string | null = null;
  const timer = window.setInterval(() => {
    void read().then(async (now) => {
      if (first === null) first = now;
      if (!now || now === first) return;
      window.clearInterval(timer);
      first = now;
      await app.plugins.disablePlugin(manifest.id);
      await app.plugins.enablePlugin(manifest.id);
      new Notice("Darkline reloaded", 1500);
    });
  }, 400);
  plugin.register(() => window.clearInterval(timer));
}
