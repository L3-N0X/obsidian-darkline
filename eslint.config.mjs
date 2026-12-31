// The rules of Obsidian's review, so that `just check` says what it would after a release. Everything else, and the
// formatting, is Biome's (biome.jsonc). The review's own list differs a little: "Review branch" in the developer
// dashboard has the last word.
// Exceptions go here, not beside the code: the review doesn't allow comments that turn its rules off.
import { defineConfig, globalIgnores } from "eslint/config";
import obsidianmd from "eslint-plugin-obsidianmd";

export default defineConfig([
  // Only what is released, and the files the rules know by name.
  globalIgnores(["*", "!src", "!manifest.json", "!package.json", "!LICENSE"]),
  ...obsidianmd.configs.recommended,
  { languageOptions: { parserOptions: { projectService: true } } },
  {
    // Runs in the PDF's frame, a page of its own: no Obsidian there, and `document` is always the frame's.
    files: ["src/frame/**"],
    rules: { "obsidianmd/prefer-create-el": "off", "obsidianmd/prefer-active-doc": "off" },
  },
  {
    // This is `instanceOf` itself. Deprecated since Obsidian 1.16, but the versions from `minAppVersion` on call it.
    files: ["src/frame/obsidian.ts"],
    rules: { "obsidianmd/prefer-instanceof": "off", "@typescript-eslint/no-deprecated": "off" },
  },
]);
