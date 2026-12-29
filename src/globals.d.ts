import type { Host } from "./types";

declare global {
  /** Set by scripts/build.mjs: true for `just dev`, false in what is released. */
  const __DEV__: boolean;
  interface Window {
    /** Read by the frame as it loads. */
    __dlHost?: Host;
    /** What happened when, for tests/. */
    __dlLog?: { ev: string; m?: unknown; ms: number }[];
  }
  // In the PDF's frame.
  var __DL_HOST: Host;
  var __DL_BASE: string;
  interface PointerEvent {
    /** Sent by us. */
    __dl?: boolean;
  }
}

// Parts of Obsidian that work but are not in its public types.
declare module "obsidian" {
  interface App {
    isMobile: boolean;
    viewRegistry: {
      registerExtensions(extensions: string[], type: string): void;
      unregisterExtensions(extensions: string[]): void;
    };
    plugins: { disablePlugin(id: string): Promise<void>; enablePlugin(id: string): Promise<void> };
  }
}
