import path from "node:path";
import { defineConfig } from "vitest/config";

export default defineConfig({
  test: { include: ["tests/unit/**/*.test.ts"] },
  resolve: {
    alias: {
      obsidian: path.resolve(import.meta.dirname, "tests/unit/obsidian.ts"),
      "engine:pack": path.resolve(import.meta.dirname, "tests/unit/pack.ts"),
    },
  },
});
