// Obsidian adds these to its own windows. It needs them here, too: a dialog that opens while the PDF has the
// keyboard gives it back as it closes, and fails halfway on an element without them.
Node.prototype.instanceOf = function (this: Node, type: { new (): object; name: string }) {
  const own = (window as unknown as Record<string, new () => object>)[type.name];
  return this instanceof type || (!!own && this instanceof own);
} as Node["instanceOf"];
Object.defineProperties(Node.prototype, { win: { get: () => window }, doc: { get: () => document } });
Element.prototype.hasClass = function (name) {
  return this.classList.contains(name);
};
