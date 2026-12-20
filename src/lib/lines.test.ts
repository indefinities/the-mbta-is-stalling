import { describe, expect, it } from "vitest";

import { fromIsoDate, fromLocalDate, toIsoDate, toLocalDate } from "./dates";
import { formatDuration, formatServiceDate } from "./format";
import { findDirection, findRoute, lineOf, pagePath } from "./lines";
import type { Line } from "./types";

const lines: Line[] = [
  {
    id: "line-Red",
    name: "Red Line",
    color: "#DA291C",
    routes: [
      { id: "Red-Ashmont", name: "Red Line Ashmont", directions: ["South", "North"] },
      { id: "Red-Braintree", name: "Red Line Braintree", directions: ["South", "North"] },
    ],
  },
  { id: "line-Green", name: "Green Line", color: "#00843D", routes: [{ id: "Green-B", name: "Green Line B", directions: ["West", "East"] }] },
];

describe("page URLs", () => {
  it("builds a page's path from its route, direction and date", () => {
    expect(pagePath(lines[0].routes[1], 0, "20261219")).toBe("/red-braintree/south/2026-12-19");
  });

  it("reads them back, case ignored", () => {
    const route = findRoute(lines, "red-braintree")!;
    expect(route.id).toBe("Red-Braintree");
    expect(findDirection(route, "NORTH")).toBe(1);
    expect(findDirection(route, "up")).toBeUndefined();
    expect(fromIsoDate("2026-12-19")).toBe("20261219");
    expect(fromIsoDate("19-12-2026")).toBeNull();
  });

  it("finds the line a branch belongs to", () => {
    expect(lineOf(lines, "Red-Ashmont")?.name).toBe("Red Line");
    expect(lineOf(lines, "Purple")).toBeUndefined();
  });
});

describe("dates", () => {
  it("converts between service dates, ISO dates and local dates", () => {
    expect(toIsoDate("20260920")).toBe("2026-09-20");
    expect(fromLocalDate(toLocalDate("20261231"))).toBe("20261231");
  });
});

describe("formatting", () => {
  it.each([
    [45, "45 s"],
    [60, "1 min"],
    [1091, "18 min 11 s"],
    [3840, "1 h 4 min"],
  ])("formats %i seconds as %s", (seconds, text) => {
    expect(formatDuration(seconds)).toBe(text);
  });

  it("spells out service dates", () => {
    expect(formatServiceDate("20261219")).toBe("Saturday, December 19, 2026");
  });
});
