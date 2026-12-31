import type { Paper } from "./paper";
import type { PenSettings, Shape } from "./pen-settings";

/** Across the top, or a pill floating at a side of the page. */
export type Toolbar = "bar" | "left" | "right";

/** Everything the plugin keeps in its data.json. */
export interface DarklineSettings {
  /** Whether a click on a PDF opens it in Darkline. */
  open: boolean;
  quality: string;
  /** What is added to a note for a highlight; empty is links.ts's QUOTE. */
  quote: string;
  /** Darkline's own settings, as TOML; darkline.ts reads and changes them. */
  darkline: string;
  /** The touch layout's buttons, in order. */
  buttons: string[];
  /** Where tablets have them; phones always have bars. */
  toolbar: Toolbar;
  pen: PenSettings;
  /** The folder with PDFs to start a new one from; empty is none. */
  templates: string;
  /** What the last new note was made of: one of those, or else this paper. */
  template: string;
  paper: Paper;
}

/** A place in a PDF. Pages count from 0. */
export interface Place {
  page: number;
  /** A highlight's name in the PDF (`/NM`); may be empty. */
  id: string;
  /** x0, y0, x1, y1 in the page's points. */
  rect?: Iterable<number> | null;
}

/** Why Darkline speaks of a highlight: a link to it is wanted, it was tapped, or a link led to it. */
export const Why = { link: 0, tap: 1, shown: 2 } as const;

export interface Mark extends Place {
  rect: Iterable<number>;
  text: string;
  color: string;
  why: number;
}

export interface PenState {
  on: boolean;
  undo: boolean;
  redo: boolean;
}

/** The open PDF, for the toolbox's dialogs. */
export interface Facts {
  /** From 0. */
  page: number;
  pages: number;
  /** Width and height of the page shown, in points. */
  size: [number, number];
  bookmarks: number;
  title: string | null;
  author: string | null;
  subject: string | null;
  keywords: string | null;
}
/** What Darkline says of tools: one of these at a time. */
export interface Told {
  tools?: Facts;
  /** A shape, or `shape` for the one used last. */
  pen?: Shape | "shape";
  done?: string;
  failed?: string;
}
export interface JobFile {
  name: string;
  bytes: Uint8Array;
}

export interface SaveOptions {
  suggestedName?: string;
  /** Set once written: where the file went. */
  file?: string;
}

/**
 * What the plugin and the PDF's frame share: `__DL_HOST` in the frame. Darkline reaches it too, by these
 * names (`embed.rs` in patches/darkline.patch), so a change here may need one there.
 */
export interface Host {
  // The plugin's side, set before the frame loads.
  readonly name: string;
  readonly base: string;
  readonly theme: Record<string, string>;
  /** Pixels to keep free at the bottom for Obsidian's own bar. */
  readonly bottom: number;
  /** Pixels drawn per frame at most; 0 is no limit. */
  readonly pixels: number;
  readonly pen: PenSettings;
  /** Ids of the touch layout's buttons, joined by commas. */
  buttons: string;
  /** Where they are. */
  toolbar: Toolbar;
  /** What Darkline is asked to do next: verb, page, id and rect, joined by tabs. */
  asks: string[];
  /** Work for the touch layout's toolbox (`Job` in host_tools.rs), as JSON, with the files it needs. */
  jobs: { job: string; files: JobFile[] }[];
  log(event: string, detail?: unknown): void;
  read(path: string): Promise<Uint8Array<ArrayBuffer>>;
  pdf(): Promise<ArrayBuffer>;
  worker(path: string): string;
  save(bytes: ArrayBuffer): Promise<void>;
  saveAs(options: SaveOptions, bytes: ArrayBuffer): Promise<void>;
  /** A press in the frame. True when it closed one of Obsidian's menus and is used up by that. */
  press(): boolean;
  penState(state: PenState): void;
  /**
   * A tool of the desktop layout's own menus: 0 the pen, from 2 on the shapes as in pen-settings.ts. Its
   * palettes set a colour and a width, too.
   */
  penPick(tool: number, color?: string, width?: number): void;
  mark(mark: Mark): void;
  told(told: Told): void;

  // The plugin's own book-keeping. Times are the main window's performance.now().
  last?: Promise<void>;
  lastPress?: { x: number; y: number };
  mtime: number;
  touched: number;
  saved: number;
  writing?: boolean;
  /** Its file was read: from here on, a change to it matters. */
  opened?: boolean;
  /** The file was changed elsewhere while it had unsaved edits here. */
  foreign?: boolean;
  warned?: boolean;

  // The frame's side (src/frame), there once it has loaded.
  fullScale?: number;
  penDown?: boolean;
  stat?: number[];
  flash?(mark: Mark): void;
  flush?(): void;
  /** The pen has strokes Darkline was not given yet. */
  unsaved?(): boolean;
  /** Darkline has edits that are not in the file yet. */
  dirty?(): boolean;
  penUndo?(): void;
  penRedo?(): void;
  penDone?(): void;
  inkTake?(): Float64Array;
  inkView?(view: ArrayLike<number>): void;

  // Darkline's side, there once it runs.
  wake?(): void;
  halt?(): void;
  /** The zoom, then five numbers for each page on screen: its index, x, y, width and height. */
  place?(): ArrayLike<number> & { join(): string };
}
