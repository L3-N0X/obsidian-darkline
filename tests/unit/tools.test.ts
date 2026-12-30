import { expect, test } from "vitest";
import { parsePages } from "../../src/pages";
import { Form, GROUPS } from "../../src/tools";
import type { Facts } from "../../src/types";

const facts: Facts = {
  page: 1,
  pages: 9,
  size: [595, 842],
  bookmarks: 0,
  title: null,
  author: null,
  subject: null,
  keywords: null,
};
const run = (name: string, answers: Record<string, string | boolean> = {}) => {
  const tool = GROUPS.flatMap(([, tools]) => tools).find((t) => t.name === name)!;
  const asked = Object.entries(tool.fields?.(facts) ?? {}).map(([id, f]) => [id, f.value ?? ""]);
  return tool.job(new Form({ ...Object.fromEntries(asked), ...answers }, facts), facts);
};

test("pages as people write them", () => {
  expect(parsePages("1-3, 5", 9)).toEqual([0, 1, 2, 4]);
  expect(parsePages(" 2 – 4 8- ", 9)).toEqual([1, 2, 3, 7, 8]);
  expect(parsePages("3-1", 9)).toEqual([2, 1, 0]);
  expect(parsePages("", 3)).toEqual([0, 1, 2]);
  for (const bad of ["0", "10", "a", "1-x", "-", "2-12", ","]) expect(parsePages(bad, 9), bad).toBeNull();
});

test("every tool has a job for the answers it suggests, unless it needs some", () => {
  const needs = ["Header and footer", "Protect"];
  for (const { name } of GROUPS.flatMap(([, tools]) => tools))
    if (needs.includes(name)) expect(() => run(name), name).toThrow();
    else expect(run(name).do, name).toBeTruthy();
});

test("deleting keeps the other pages, and never means all when left empty", () => {
  expect(run("Delete pages", { pages: "1-7" })).toEqual({ do: "pages", pages: [7, 8] });
  expect(() => run("Delete pages", { pages: "" })).toThrow();
});

test("limits need a password of their own", () => {
  const both = { open: "a", again: "a" };
  expect(run("Protect", both)).toMatchObject({ open: "a", owner: "", change: true });
  expect(() => run("Protect", { open: "a", again: "b" })).toThrow();
  expect(() => run("Protect", { ...both, print: false })).toThrow();
  expect(() => run("Protect", { ...both, print: false, owner: "a" })).toThrow();
  expect(run("Protect", { print: false, owner: "b" })).toMatchObject({ open: "", owner: "b", print: false });
});
