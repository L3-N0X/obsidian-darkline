import { expect, test } from "vitest";
import { goal, subpath } from "../../src/links";

test("a link names the highlight, pages counted from 1", () => {
  const place = { page: 2, id: "reader-00ff00ff00ff00ff", rect: [1, 2, 3, 4] };
  expect(subpath(place)).toBe("#page=3&annotation=reader-00ff00ff00ff00ff");
  expect(goal(subpath(place))).toEqual({ page: 2, id: place.id, rect: null });
});

test("a highlight without a name is found by its place", () => {
  const place = { page: 0, id: "", rect: new Float64Array([10.04, 20.06, 30, 40]) };
  expect(subpath(place)).toBe("#page=1&rect=10,20.1,30,40");
  expect(goal(subpath(place))).toEqual({ page: 0, id: "", rect: [10, 20.1, 30, 40] });
});

test("odd names come back whole", () => {
  const id = "a&b=c #1";
  expect(goal(subpath({ page: 4, id }))?.id).toBe(id);
});

test.each([undefined, "", "#heading", "#page=0", "#page=x"])("%s leads nowhere", (sub) =>
  expect(goal(sub)).toBeNull(),
);

test("half a rectangle is none", () => expect(goal("#page=1&rect=1,2,3")?.rect).toBeNull());
