import type { Host } from "./types";

declare global {
  /** Set by scripts/build.mjs: true for `just dev`, false in what is released. */
  const __DEV__: boolean;
  interface Window {
    /** What happened when, for tests/. */
    __dlLog?: { ev: string; m?: unknown; ms: number }[];
  }
  interface HTMLIFrameElement {
    /** Read by the page in it as it loads: each frame has its own, however many open at once. */
    __dlHost?: Host;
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
  interface View {
    /** Called to take the view off the page; `onClose` comes after that. */
    close(): Promise<void>;
  }
  interface App {
    isMobile: boolean;
    viewRegistry: {
      registerExtensions(extensions: string[], type: string): void;
      unregisterExtensions(extensions: string[]): void;
    };
    plugins: { disablePlugin(id: string): Promise<void>; enablePlugin(id: string): Promise<void> };
  }
}
