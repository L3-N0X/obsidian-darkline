// The toolbox of the touch layout: what Darkline's desktop layout has in its own panels, asked for in
// Obsidian's dialogs. Darkline does the work (host_tools.rs in patches/darkline.patch).
import { type App, FuzzySuggestModal, Modal, Setting, setIcon, type TFile } from "obsidian";
import { parsePages } from "./pages";
import type { Facts, JobFile } from "./types";

/** `Job` in host_tools.rs; `op` is one of Darkline's own edits (`Op` in crates/ops/src/edit/ops.rs). */
export type Job = { do: string } & Record<string, unknown>;

type Value = string | boolean;
interface Field {
  name: string;
  desc?: string;
  value?: Value;
  /** What to choose from; a text field without it, or a switch where `value` is true or false. */
  options?: Record<string, string>;
  hint?: string;
  kind?: "number" | "password";
  /** Shown only while this holds. */
  when?: (form: Form) => boolean;
}
export interface Tool {
  name: string;
  icon: string;
  desc?: string;
  /** Asks for files, too. */
  files?: boolean;
  fields?: (facts: Facts) => Record<string, Field>;
  /** The job; an error says what is wrong with the answers. */
  job: (form: Form, facts: Facts) => Job;
}

/** What was answered. */
export class Form {
  constructor(
    private values: Record<string, Value>,
    private facts: Facts,
  ) {}
  text(id: string): string {
    return String(this.values[id] ?? "").trim();
  }
  on(id: string): boolean {
    return this.values[id] === true;
  }
  number(id: string, least = 0, most = 10000): number {
    const v = parseFloat(this.text(id).replace(",", "."));
    if (!(v >= least && v <= most)) throw new Error(`Enter a number from ${least} to ${most}.`);
    return v;
  }
  pages(id = "pages"): number[] {
    const pages = parsePages(this.text(id), this.facts.pages);
    if (!pages) throw new Error(`Enter pages between 1 and ${this.facts.pages}, such as 1-3, 5.`);
    return pages;
  }
}

const MM = 72 / 25.4;
const PAPER: Record<string, [name: string, width: number, height: number]> = {
  a4: ["A4", 595.28, 841.89],
  a3: ["A3", 841.89, 1190.55],
  a5: ["A5", 419.53, 595.28],
  letter: ["Letter", 612, 792],
  legal: ["Legal", 612, 1008],
  tabloid: ["Tabloid", 792, 1224],
};
const papers = Object.fromEntries(Object.entries(PAPER).map(([id, [name]]) => [id, name]));
const paper = (id: string, wide: boolean) => {
  const [, w, h] = PAPER[id];
  return wide ? [h, w] : [w, h];
};
const WHERE = {
  BottomLeft: "Bottom left",
  Bottom: "Bottom middle",
  BottomRight: "Bottom right",
  TopLeft: "Top left",
  Top: "Top middle",
  TopRight: "Top right",
};

const pages = (value = ""): Field => ({
  name: "Pages",
  desc: "Such as 1-3, 5. Empty means all of them.",
  value,
  hint: "All",
});
const some = (facts: Facts): Field => ({ ...pages(String(facts.page + 1)), hint: "1-3, 5" });
const mm = (name: string, value: string): Field => ({ name: `${name} (mm)`, value, kind: "number" });
const apply = (op: unknown): Job => ({ do: "apply", op });
const stamp = (over: object) => ({
  font: "Helvetica",
  size: 10,
  color: [0, 0, 0],
  opacity: 1,
  rotate: 0,
  anchor: "Bottom",
  margin: 24,
  offset: [0, 0],
  under: false,
  ...over,
});
const running = (slots: object[], form: Form) =>
  apply({
    HeaderFooter: {
      spec: {
        slots,
        spec: stamp({ size: form.number("size", 4, 72) }),
        date: new Date().toLocaleDateString(),
        skip_first: form.on("skip"),
      },
    },
  });
const words = (form: Form, id: string) => {
  const text = form.text(id);
  if (!text) throw new Error("Enter some text.");
  return text;
};

export const GROUPS: [string, Tool[]][] = [
  [
    "Organise",
    [
      {
        name: "Merge files",
        icon: "combine",
        desc: "Adds the pages of other PDFs, and images as pages of their own.",
        files: true,
        fields: (f) => ({
          at: {
            name: "Where",
            value: "end",
            options: {
              end: "After the last page",
              here: `After page ${f.page + 1}`,
              start: "Before the first page",
            },
          },
        }),
        job: (form, f) => ({
          do: "merge",
          at: { start: 0, here: f.page + 1 }[form.text("at")] ?? f.pages,
        }),
      },
      {
        name: "Split",
        icon: "scissors",
        desc: "Makes several new PDFs beside this one.",
        fields: (f) => ({
          by: {
            name: "A new file",
            value: "every",
            options: { every: "Every few pages", marks: "At each bookmark" },
          },
          every: {
            name: "Pages in each file",
            value: String(Math.max(1, Math.ceil(f.pages / 2))),
            kind: "number",
            when: (form) => form.text("by") === "every",
          },
        }),
        job: (form, f) => ({
          do: "split",
          every: form.text("by") === "every" ? Math.round(form.number("every", 1, f.pages)) : null,
        }),
      },
      {
        name: "Extract pages",
        icon: "file-output",
        desc: "Makes a new PDF of some pages. This one stays as it is.",
        fields: (f) => ({ pages: some(f) }),
        job: (form) => ({ do: "extract", pages: form.pages() }),
      },
      {
        name: "Delete pages",
        icon: "file-minus",
        fields: (f) => ({ pages: { ...some(f), desc: "Such as 1-3, 5." } }),
        job: (form, f) => {
          if (!form.text("pages")) throw new Error("Enter which pages to delete.");
          const gone = new Set(form.pages());
          return { do: "pages", pages: parsePages("", f.pages)!.filter((p) => !gone.has(p)) };
        },
      },
      {
        name: "Rotate pages",
        icon: "rotate-cw",
        fields: (f) => ({
          by: { name: "Turn", value: "90", options: { 90: "Right", 270: "Left", 180: "Upside down" } },
          pages: some(f),
        }),
        job: (form) =>
          apply({ Rotate: { pages: form.pages(), degrees: form.number("by"), absolute: false } }),
      },
      {
        name: "Reverse order",
        icon: "arrow-down-up",
        desc: "The last page comes first.",
        job: (_, f) => ({ do: "pages", pages: parsePages("", f.pages)!.reverse() }),
      },
      { name: "Arrange pages", icon: "layout-grid", job: () => ({ do: "show", sheet: "arrange" }) },
      {
        name: "Page numbers",
        icon: "hash",
        fields: () => ({
          text: {
            name: "Style",
            value: "{page}",
            options: {
              "{page}": "1",
              "{page} / {pages}": "1 / 12",
              "Page {page} of {pages}": "Page 1 of 12",
            },
          },
          anchor: { name: "Where", value: "Bottom", options: WHERE },
          size: { name: "Text size (pt)", value: "10", kind: "number" },
          skip: { name: "Not on the first page", value: false },
        }),
        job: (form) => running([{ anchor: form.text("anchor"), text: form.text("text") }], form),
      },
      {
        name: "Header and footer",
        icon: "panel-top",
        desc: "{page}, {pages} and {date} are filled in.",
        fields: () => ({
          top: { name: "Header" },
          bottom: { name: "Footer" },
          side: { name: "Side", value: "", options: { Left: "Left", "": "Middle", Right: "Right" } },
          size: { name: "Text size (pt)", value: "10", kind: "number" },
          skip: { name: "Not on the first page", value: false },
        }),
        job: (form) => {
          const slots = (["Top", "Bottom"] as const)
            .map((edge) => ({ anchor: edge + form.text("side"), text: form.text(edge.toLowerCase()) }))
            .filter((slot) => slot.text);
          if (!slots.length) throw new Error("Enter a header or a footer.");
          return running(slots, form);
        },
      },
    ],
  ],
  [
    "Page size",
    [
      {
        name: "Crop",
        icon: "crop",
        desc: "Hides the edges. What is under them stays in the file.",
        fields: () => ({
          top: mm("Top", "10"),
          right: mm("Right", "10"),
          bottom: mm("Bottom", "10"),
          left: mm("Left", "10"),
          pages: pages(),
        }),
        job: (form) => ({
          do: "crop",
          pages: form.pages(),
          cut: ["top", "right", "bottom", "left"].map((id) => form.number(id) * MM),
        }),
      },
      {
        name: "Trim margins",
        icon: "shrink",
        desc: "Crops each page to what is on it.",
        fields: () => ({ margin: mm("Leave around it", "5"), pages: pages() }),
        job: (form) => ({ do: "trim", pages: form.pages(), margin: form.number("margin") * MM }),
      },
      {
        name: "Undo cropping",
        icon: "maximize",
        desc: "Shows whole pages again, however long ago they were cropped.",
        fields: () => ({ pages: pages() }),
        job: (form) => apply({ Uncrop: { pages: form.pages() } }),
      },
      {
        name: "Add margins",
        icon: "expand",
        desc: "Room for notes around the page.",
        fields: () => ({
          top: mm("Top", "0"),
          right: mm("Right", "40"),
          bottom: mm("Bottom", "0"),
          left: mm("Left", "0"),
          pages: pages(),
        }),
        job: (form) =>
          apply({
            ExpandPages: {
              pages: form.pages(),
              add: ["top", "right", "bottom", "left"].map((id) => form.number(id, 0, 1000) * MM),
              centre: false,
            },
          }),
      },
      {
        name: "Paper size",
        icon: "ruler",
        fields: () => ({
          paper: { name: "Paper", value: "a4", options: papers },
          fit: {
            name: "Content",
            value: "Scale",
            options: { Scale: "Scaled to fit", Centre: "Keeps its size" },
          },
          pages: pages(),
        }),
        job: (form) =>
          apply({
            Resize: { pages: form.pages(), size: paper(form.text("paper"), false), fit: form.text("fit") },
          }),
      },
      {
        name: "Pages per sheet",
        icon: "grid",
        desc: "Puts several pages on each sheet, to save paper.",
        fields: () => ({
          count: {
            name: "Pages per sheet",
            value: "2",
            options: { 2: "2", 4: "4", 6: "6", 9: "9", 16: "16" },
          },
          paper: { name: "Paper", value: "a4", options: papers },
        }),
        job: (form, f) => {
          const count = form.number("count");
          // Two or six upright pages lie side by side on a sheet turned on its side.
          const wide = f.size[0] > f.size[1] !== (count === 2 || count === 6);
          return apply({
            Impose: {
              spec: {
                layout: { NUp: { per_sheet: count, order: "RowLtr", auto_rotate: true } },
                sheet: paper(form.text("paper"), wide),
                gutter: 9,
                margin: 18,
              },
            },
          });
        },
      },
      {
        name: "Booklet",
        icon: "book-open",
        desc: "Orders the pages so that the sheets, printed on both sides, fold into a booklet.",
        fields: () => ({
          paper: { name: "Paper", value: "a4", options: papers },
          right: { name: "Bound on the right", value: false },
        }),
        job: (form) =>
          apply({
            Impose: {
              spec: {
                layout: { Booklet: { rtl_binding: form.on("right") } },
                sheet: paper(form.text("paper"), true),
              },
            },
          }),
      },
    ],
  ],
  [
    "Mark and protect",
    [
      {
        name: "Watermark",
        icon: "droplets",
        fields: () => ({
          text: { name: "Text", value: "DRAFT" },
          opacity: { name: "Strength (%)", value: "20", kind: "number" },
          slant: { name: "Diagonal", value: true },
          under: { name: "Behind the text", value: false },
          pages: pages(),
        }),
        job: (form, f) => {
          const text = words(form, "text"),
            [w, h] = f.size,
            slant = form.on("slant");
          const room = (slant ? Math.hypot(w, h) : w) * 0.7;
          return apply({
            Stamp: {
              items: form.pages().map((p) => [p, text]),
              spec: stamp({
                font: "HelveticaBold",
                size: Math.round(Math.min(160, Math.max(8, room / (0.66 * text.length)))),
                color: [0.5, 0.5, 0.5],
                opacity: form.number("opacity", 1, 100) / 100,
                rotate: slant ? (Math.atan2(h, w) * 180) / Math.PI : 0,
                anchor: "Center",
                margin: 0,
                under: form.on("under"),
                artifact_subtype: "Watermark",
              }),
            },
          });
        },
      },
      {
        name: "Remove watermarks",
        icon: "droplet-off",
        desc: "Finds watermarks that are text or images of their own, and takes them out.",
        job: () => ({ do: "unmark" }),
      },
      {
        name: "Protect",
        icon: "lock",
        desc: "Saves an encrypted copy (AES-256) beside this PDF. Without the password it can't be opened again.",
        fields: () => ({
          open: { name: "Password", kind: "password" },
          again: { name: "Password again", kind: "password" },
          print: { name: "Allow printing", value: true },
          copy: { name: "Allow copying text", value: true },
          change: { name: "Allow changes", value: true },
          owner: {
            name: "Password to lift these limits",
            kind: "password",
            when: (form) => !(form.on("print") && form.on("copy") && form.on("change")),
          },
        }),
        job: (form) => {
          const [open, print, copy, change] = [
            form.text("open"),
            form.on("print"),
            form.on("copy"),
            form.on("change"),
          ];
          if (open !== form.text("again")) throw new Error("The passwords are not the same.");
          const limited = !(print && copy && change);
          const owner = limited ? form.text("owner") : "";
          if (!open && !owner) throw new Error("Enter a password.");
          if (limited && (!owner || owner === open))
            throw new Error("Lifting the limits needs a password of its own.");
          return { do: "protect", open, owner, print, copy, change };
        },
      },
      {
        name: "Remove hidden details",
        icon: "eraser",
        desc: "Title, author, the program it was made with, and the like.",
        job: () => apply({ SetMetadata: { changes: [], clear: true, strip_xmp: true } }),
      },
      {
        name: "Flatten",
        icon: "layers",
        desc: "Makes drawings, notes and filled-in forms a fixed part of the page. They can't be changed after that.",
        fields: () => ({
          annotations: { name: "Drawings and marks", value: true },
          forms: { name: "Forms", value: true },
        }),
        job: (form) => {
          const [annotations, forms] = [form.on("annotations"), form.on("forms")];
          if (!annotations && !forms) throw new Error("Choose what to flatten.");
          return apply({ Flatten: { forms, annotations, pages: null } });
        },
      },
    ],
  ],
  [
    "Convert",
    [
      { name: "Export or reduce size", icon: "share", job: () => ({ do: "show", sheet: "export" }) },
      { name: "Recognise text", icon: "scan-text", job: () => ({ do: "show", sheet: "ocr" }) },
      {
        name: "Greyscale",
        icon: "contrast",
        fields: () => ({ marks: { name: "Drawings and marks, too", value: true } }),
        job: (form) => apply({ Greyscale: { pages: null, include_markup: form.on("marks") } }),
      },
      {
        name: "PDF/A copy",
        icon: "archive",
        desc: "A copy for long-term archives.",
        job: () => ({ do: "archive" }),
      },
      {
        name: "Properties",
        icon: "info",
        fields: (f) => ({
          Title: { name: "Title", value: f.title ?? "" },
          Author: { name: "Author", value: f.author ?? "" },
          Subject: { name: "Subject", value: f.subject ?? "" },
          Keywords: { name: "Keywords", value: f.keywords ?? "" },
        }),
        job: (form) =>
          apply({
            SetMetadata: {
              changes: ["Title", "Author", "Subject", "Keywords"].map((id) => [id, form.text(id) || null]),
              clear: false,
              strip_xmp: false,
            },
          }),
      },
    ],
  ],
];

type Run = (job: Job, files: JobFile[]) => void;

export class ToolsModal extends Modal {
  constructor(
    app: App,
    private file: TFile,
    private facts: Facts,
    private run: Run,
  ) {
    super(app);
  }
  onOpen() {
    this.setTitle("All tools");
    this.contentEl.addClass("dl-tools");
    for (const [group, tools] of GROUPS) {
      this.contentEl.createEl("h4", { text: group });
      const grid = this.contentEl.createDiv({ cls: "dl-tools-grid" });
      for (const tool of tools) {
        const b = grid.createEl("button");
        setIcon(b, tool.icon);
        b.createSpan({ text: tool.name });
        b.onclick = () => {
          this.close();
          // Nothing to ask and nothing to explain.
          if (!tool.fields && !tool.desc) this.run(tool.job(new Form({}, this.facts), this.facts), []);
          else new ToolModal(this.app, this.file, tool, this.facts, this.run).open();
        };
      }
    }
  }
  onClose() {
    this.contentEl.empty();
  }
}

/** One tool's questions. */
class ToolModal extends Modal {
  private files: { name: string; read(): Promise<ArrayBuffer> }[] = [];

  constructor(
    app: App,
    private file: TFile,
    private tool: Tool,
    private facts: Facts,
    private run: Run,
  ) {
    super(app);
  }
  onOpen() {
    const { contentEl: el, tool, facts } = this;
    this.setTitle(tool.name);
    if (tool.desc) el.createEl("p", { text: tool.desc, cls: "setting-item-description" });
    if (tool.files) this.pick(el.createDiv({ cls: "dl-files" }));
    const fields = tool.fields?.(facts) ?? {};
    const values: Record<string, Value> = {};
    for (const [id, f] of Object.entries(fields)) values[id] = f.value ?? "";
    const form = new Form(values, facts);
    const shown: (() => void)[] = [];
    const wrong = createDiv({ cls: "dl-wrong", attr: { role: "alert" } });
    const go = async () => {
      try {
        if (tool.files && !this.files.length) throw new Error("Choose at least one file.");
        const job = tool.job(form, facts);
        const files = [];
        for (const f of this.files) files.push({ name: f.name, bytes: new Uint8Array(await f.read()) });
        this.close();
        this.run(job, files);
      } catch (e) {
        wrong.setText((e as Error).message);
      }
    };
    for (const [id, f] of Object.entries(fields)) {
      const set = (v: Value) => {
        values[id] = v;
        wrong.empty();
        for (const show of shown) show();
      };
      const row = new Setting(el).setName(f.name);
      if (f.desc) row.setDesc(f.desc);
      const { value, options } = f;
      if (typeof value === "boolean") row.addToggle((t) => t.setValue(value).onChange(set));
      else if (options)
        row.addDropdown((d) => {
          for (const [key, label] of Object.entries(options)) d.addOption(key, label);
          d.setValue(value ?? "").onChange(set);
        });
      else
        row.addText((t) => {
          t.setPlaceholder(f.hint ?? "")
            .setValue(value ?? "")
            .onChange(set);
          if (f.kind === "password") t.inputEl.type = "password";
          if (f.kind === "number") t.inputEl.inputMode = "decimal";
          t.inputEl.addEventListener("keydown", (e) => {
            if (e.key === "Enter" && !e.isComposing) void go();
          });
        });
      if (f.when) shown.push(() => row.settingEl.toggle(f.when!(form)));
    }
    for (const show of shown) show();
    el.append(wrong);
    new Setting(el)
      .addButton((b) => b.setButtonText("Cancel").onClick(() => this.close()))
      .addButton((b) => b.setButtonText(tool.name).setCta().onClick(go));
  }
  onClose() {
    this.contentEl.empty();
  }

  /** The files to add, in order: from the vault, or from the device. */
  private pick(el: HTMLElement) {
    const { files } = this;
    const draw = () => {
      el.empty();
      for (const [i, f] of files.entries()) {
        const row = new Setting(el).setName(f.name);
        if (i)
          row.addExtraButton((b) =>
            b
              .setIcon("chevron-up")
              .setTooltip("Move up")
              .onClick(() => {
                files.splice(i - 1, 0, ...files.splice(i, 1));
                draw();
              }),
          );
        row.addExtraButton((b) =>
          b
            .setIcon("x")
            .setTooltip("Remove")
            .onClick(() => {
              files.splice(i, 1);
              draw();
            }),
        );
      }
      new Setting(el)
        .setName(files.length ? "Add more" : "Files")
        .addButton((b) =>
          b.setButtonText("From vault").onClick(() =>
            new PickFile(this.app, this.file, (f) => {
              files.push({ name: f.name, read: () => this.app.vault.readBinary(f) });
              draw();
            }).open(),
          ),
        )
        .addButton((b) =>
          b.setButtonText("From device").onClick(() => {
            const input = createEl("input", {
              attr: { type: "file", multiple: "", accept: ".pdf,.png,.jpg,.jpeg" },
            });
            input.onchange = () => {
              for (const f of input.files ?? []) files.push({ name: f.name, read: () => f.arrayBuffer() });
              draw();
            };
            input.click();
          }),
        );
    };
    draw();
  }
}

class PickFile extends FuzzySuggestModal<TFile> {
  constructor(
    app: App,
    private not: TFile,
    private done: (file: TFile) => void,
  ) {
    super(app);
    this.setPlaceholder("Choose a PDF or an image…");
  }
  getItems() {
    return this.app.vault
      .getFiles()
      .filter((f) => /^(pdf|png|jpe?g)$/i.test(f.extension) && f !== this.not)
      .sort((a, b) => b.stat.mtime - a.stat.mtime);
  }
  getItemText(f: TFile) {
    return f.path;
  }
  onChooseItem(f: TFile) {
    this.done(f);
  }
}
