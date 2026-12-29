import js from "@eslint/js";
import prettier from "eslint-config-prettier";
import obsidianmd from "eslint-plugin-obsidianmd";
import { defineConfig, globalIgnores } from "eslint/config";
import globals from "globals";

export default defineConfig(
  globalIgnores(["dist", "build", "tools", "dev-vault", "darkline", "rune", "web-static"]),
  // What Obsidian's own review checks, and typescript-eslint with types.
  { files: ["src/**/*.ts"], extends: [obsidianmd.configs.recommended] },
  {
    files: ["src/**/*.ts"],
    languageOptions: { parserOptions: { projectService: true } },
    rules: {
      // Only for the settings' search in newer versions, and it can't describe the toolbar's rows.
      "obsidianmd/settings-tab/prefer-setting-definitions": "off",
    },
  },
  {
    // Runs in the PDF's frame: its own window and document, with no Obsidian in it.
    files: ["src/frame/**/*.ts"],
    rules: {
      "obsidianmd/no-global-this": "off",
      "obsidianmd/prefer-create-el": "off",
      "obsidianmd/no-forbidden-elements": "off",
      "obsidianmd/no-static-styles-assignment": "off",
      "obsidianmd/prefer-active-doc": "off",
      "obsidianmd/prefer-window-timers": "off",
    },
  },
  {
    files: ["**/*.mjs"],
    extends: [js.configs.recommended],
    languageOptions: { globals: { ...globals.node } },
  },
  prettier,
);
