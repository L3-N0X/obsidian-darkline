// A PDF that was just closed: its frame stays, out of sight, until its last edit is in the file. Nobody waits
// for that. While a view is busy, Obsidian ignores every click on another file.
import type { TFile } from "obsidian";
import type { Host } from "./types";

/** After a touch this recent there may be an edit Darkline hasn't noticed. */
const RECENT = 2000;
/** So many of its frames without anything to save, and there is nothing. Not a time: a slow device is slow here too. */
const QUIET = 8;
const LONGEST = 10000;

const leaving = new Map<TFile, Promise<unknown>>();

/** Done once no closed view has an edit left for this file. */
export async function settled(file: TFile): Promise<void> {
  await leaving.get(file);
}

/** Whether a frame can be taken out of its view without loading anew. */
export const canPark = () => "moveBefore" in Element.prototype;

/** Lets the PDF save what it has, then calls `gone`. */
export function leave(file: TFile, host: Host, frame: HTMLIFrameElement, gone: () => void): Promise<void> {
  host.flush?.();
  const recent = host.saved < host.touched && performance.now() - host.touched < RECENT;
  if (!recent && !unsaved(host)) {
    gone();
    return Promise.resolve();
  }
  const holder = park(frame);
  const done = finish(host, frame)
    .catch(() => {})
    .then(() => {
      gone();
      holder?.remove();
    });
  const all = Promise.all([leaving.get(file), done]).then(() => {
    if (leaving.get(file) === all) leaving.delete(file);
  });
  leaving.set(file, all);
  return done;
}

export const unsaved = (host: Host) => !!host.unsaved?.() || !!host.dirty?.();

async function finish(host: Host, frame: HTMLIFrameElement): Promise<void> {
  const end = performance.now() + LONGEST;
  for (let quiet = 0; quiet < QUIET && performance.now() < end; ) {
    host.wake?.(); // idle, it would neither take the last strokes nor notice that it has saved
    await next(frame);
    quiet = unsaved(host) ? 0 : quiet + 1;
  }
  await host.last;
}

/** The next time the frame is drawn; in a hidden window, where nothing is, a while later. */
function next(frame: HTMLIFrameElement): Promise<unknown> {
  return new Promise((r) => {
    window.setTimeout(r, 250);
    frame.contentWindow?.requestAnimationFrame(() => window.setTimeout(r, 30));
  });
}

/** Out of the view, which may go now, and out of sight; at its size, so that nothing in it moves. */
function park(frame: HTMLIFrameElement): HTMLElement | null {
  const { width, height } = frame.getBoundingClientRect();
  frame.blur();
  frame.inert = true;
  frame.setCssStyles({ position: "absolute", visibility: "hidden", zIndex: "-1" });
  if (width && height) frame.setCssStyles({ width: `${width}px`, height: `${height}px` });
  if (!canPark() || !frame.isConnected) return null;
  const holder = frame.ownerDocument.body.createDiv();
  holder.setCssStyles({
    position: "fixed",
    inset: "0",
    overflow: "hidden",
    zIndex: "-1",
    pointerEvents: "none",
  });
  holder.moveBefore(frame, null);
  return holder;
}
