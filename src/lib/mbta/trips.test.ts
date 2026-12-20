import { describe, expect, it } from "vitest";

import type { Line } from "@/lib/types";
import type { RouteDirections, RoutePattern } from "./api";
import { groupTrips, splitBranches, withTerminals, type DaySummary, type ReferenceData } from "./trips";

// A small Red Line: a shared trunk (Alewife, Park Street, JFK/UMass) forking to Ashmont (via
// Shawmut) and Braintree (via Quincy Adams), plus a one-pattern Orange Line.

const stationNames = new Map([
  ["alf", "Alewife"],
  ["pks", "Park Street"],
  ["jfk", "JFK/UMass"],
  ["shm", "Shawmut"],
  ["asm", "Ashmont"],
  ["qad", "Quincy Adams"],
  ["brn", "Braintree"],
  ["ogm", "Oak Grove"],
  ["dtx", "Downtown Crossing"],
  ["frh", "Forest Hills"],
]);

const ashmont: RoutePattern = { typicality: 1, stops: ["Alewife", "Park Street", "JFK/UMass", "Shawmut", "Ashmont"] };
const braintree: RoutePattern = { typicality: 1, stops: ["Alewife", "Park Street", "JFK/UMass", "Quincy Adams", "Braintree"] };
const orange: RoutePattern = { typicality: 1, stops: ["Oak Grove", "Downtown Crossing", "Forest Hills"] };

const lines: Line[] = [
  { id: "line-Red", name: "Red Line", color: "#DA291C", routes: [{ id: "Red", name: "Red Line", directions: ["South", "North"] }] },
  { id: "line-Orange", name: "Orange Line", color: "#ED8B00", routes: [{ id: "Orange", name: "Orange Line", directions: ["South", "North"] }] },
];

const routes = new Map<string, RouteDirections>([
  ["Red", { names: ["South", "North"], destinations: ["Ashmont/Braintree", "Alewife"] }],
  ["Orange", { names: ["South", "North"], destinations: ["Forest Hills", "Oak Grove"] }],
]);

const patterns = new Map([
  ["Red", [ashmont, braintree]],
  ["Orange", [orange]],
]);

function reference(): ReferenceData {
  const split = splitBranches(lines, routes, patterns);
  return { routes: split.routes, stationNames, patterns, branches: split.branches };
}

describe("splitBranches", () => {
  it("splits a forking route into one route per branch, named for its end", () => {
    const { lines: split, routes: splitRoutes } = splitBranches(lines, routes, patterns);
    expect(split[0].routes.map((r) => [r.id, r.name])).toEqual([
      ["Red-Ashmont", "Red Line Ashmont"],
      ["Red-Braintree", "Red Line Braintree"],
    ]);
    expect(splitRoutes.get("Red-Braintree")?.destinations).toEqual(["Braintree", "Alewife"]);
  });

  it("leaves a route with one typical pattern alone", () => {
    const { lines: split, branches } = splitBranches(lines, routes, patterns);
    expect(split[1].routes.map((r) => r.id)).toEqual(["Orange"]);
    expect(branches.has("Orange")).toBe(false);
  });
});

describe("groupTrips", () => {
  const day: DaySummary = {
    date: "2026-12-19",
    // Combined over both branches: Park Street's 60 s is the mix of 40 s and 80 s.
    waits: { "Red|0": { pks: [120, 2], jfk: [60, 2], shm: [30, 1], qad: [50, 1] } },
    travels: { "Red|0": {} },
    runs: {
      "Red|0": [
        ["alf", "asm", 5, 1800, 1700],
        ["alf", "brn", 5, 2400, 2300],
        ["alf", "brn", 5, 2600, null],
        ["pks", "asm", 4, 900, 900], // didn't start at the end of the line: not counted
      ],
    },
    branches: {
      "Red|0": {
        asm: {
          waits: { pks: [40, 1], jfk: [20, 1], shm: [30, 1] },
          travels: { "alf>pks": [300, 1], "pks>jfk": [400, 1], "jfk>shm": [200, 1], "shm>asm": [100, 1] },
        },
        brn: {
          waits: { pks: [80, 1], jfk: [40, 1], qad: [50, 1] },
          travels: { "alf>pks": [310, 1], "pks>jfk": [410, 1], "jfk>qad": [500, 1], "qad>brn": [150, 1] },
        },
      },
    },
  };

  const { trips, dates } = groupTrips([day], reference());
  const byRoute = (id: string) => trips.find((t) => t.route_id === id)!;

  it("gives each branch its own trip and no trip for the route as a whole", () => {
    expect(trips.map((t) => t.route_id)).toEqual(["Red-Ashmont", "Red-Braintree"]);
    expect(dates).toEqual(["20261219"]);
  });

  it("runs each branch end to end, terminals included", () => {
    expect(byRoute("Red-Ashmont").stops.map((s) => s.stop_name)).toEqual([
      "Alewife",
      "Park Street",
      "JFK/UMass",
      "Shawmut",
      "Ashmont",
    ]);
    expect(byRoute("Red-Braintree").route_name).toBe("Braintree");
  });

  it("uses each branch's own times at the stations both share", () => {
    expect(byRoute("Red-Ashmont").stops[1]).toEqual({ stop_name: "Park Street", avg_wait_time: 40, avg_travel_time: 300 });
    expect(byRoute("Red-Braintree").stops[1]).toEqual({ stop_name: "Park Street", avg_wait_time: 80, avg_travel_time: 310 });
  });

  it("averages trip times over the trains that ran the whole branch", () => {
    expect(byRoute("Red-Ashmont")).toMatchObject({ total_trip_time: 1800, scheduled_trip_time: 1700, trip_count: 1 });
    // The scheduled time skips the trip without one.
    expect(byRoute("Red-Braintree")).toMatchObject({ total_trip_time: 2500, scheduled_trip_time: 2300, trip_count: 2 });
  });

  it("orders stops the other way for direction 1", () => {
    const north: DaySummary = {
      date: "2026-12-19",
      waits: { "Orange|1": { dtx: [30, 1] } },
      travels: { "Orange|1": { "frh>dtx": [600, 1], "dtx>ogm": [700, 1] } },
      runs: { "Orange|1": [["frh", "ogm", 3, 1300, 1200]] },
    };
    const [trip] = groupTrips([north], reference()).trips;
    expect(trip.stops.map((s) => s.stop_name)).toEqual(["Forest Hills", "Downtown Crossing", "Oak Grove"]);
    expect(trip.stops.map((s) => s.avg_travel_time)).toEqual([null, 600, 700]);
  });

  it("skips days the MBTA didn't publish", () => {
    expect(groupTrips([{ date: "2026-12-18", missing: true }], reference()).trips).toEqual([]);
  });
});

describe("withTerminals", () => {
  const stops = [{ stop_name: "Downtown Crossing", avg_wait_time: 30, avg_travel_time: null }];

  it("adds the ends of the line that trains ran to", () => {
    const travel = new Map([
      ["Oak Grove>Downtown Crossing", 600],
      ["Downtown Crossing>Forest Hills", 700],
    ]);
    expect(withTerminals(stops, [orange], 0, travel).map((s) => s.stop_name)).toEqual([
      "Downtown Crossing",
      "Oak Grove",
      "Forest Hills",
    ]);
  });

  it("leaves out an end no train reached, as when a shuttle bus replaces it", () => {
    const travel = new Map([["Oak Grove>Downtown Crossing", 600]]);
    expect(withTerminals(stops, [orange], 0, travel).map((s) => s.stop_name)).toEqual(["Downtown Crossing", "Oak Grove"]);
  });
});
