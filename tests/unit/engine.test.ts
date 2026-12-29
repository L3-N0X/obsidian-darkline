import { expect, test } from "vitest";
import { unpack } from "../../src/engine";

test("a pack comes apart into its files", () => {
  const text = new TextEncoder();
  const list = text.encode(
    JSON.stringify([
      ["a.js", 2],
      ["ä.bin", 0],
      ["b.js", 3],
    ]),
  );
  const raw = new Uint8Array([...new Uint8Array(4), ...list, ...text.encode("hiyou")]);
  new DataView(raw.buffer).setUint32(0, list.length, true);
  // Somewhere inside a larger buffer, as brotli may hand it over.
  const inside = new Uint8Array(raw.length + 8);
  inside.set(raw, 8);
  const files = unpack(inside.subarray(8));
  expect([...files].map(([name, b]) => [name, new TextDecoder().decode(b)])).toEqual([
    ["a.js", "hi"],
    ["ä.bin", ""],
    ["b.js", "you"],
  ]);
});
