import type { Line, Stop, Trip } from "@/lib/types";
import type { RouteDirections, RoutePattern } from "./api";

// Turns the daily performance summaries (scripts/fetch-lamp.mjs) into one Trip per route,
// direction and service date: the average time trains stood at each station, and the average
// trip time next to the scheduled one.

/** One day's summary, as written by scripts/fetch-lamp.mjs. */
export type DaySummary = {
  date: string; // YYYY-MM-DD
  /** The MBTA hasn't published a file for this day. */
  missing?: boolean;
  /** Per `${routeId}|${directionId}`, per station ID: [total seconds stood, times stopped]. */
  waits?: Record<string, Record<string, [number, number]>>;
  /** Per `${routeId}|${directionId}`, per `${fromStationId}>${toStationId}`: [total seconds moving, times run]. */
  travels?: Record<string, Record<string, [number, number]>>;
  /** Per `${routeId}|${directionId}`, each trip: [first station, last station, stops, seconds, scheduled seconds]. */
  runs?: Record<string, [string, string, number, number, number | null][]>;
  /** Per `${routeId}|${directionId}`, per terminal station ID: the waits and travels of the trains that ran out to it. */
  branches?: Record<string, Record<string, { waits: Record<string, [number, number]>; travels: Record<string, [number, number]> }>>;
};

export type ReferenceData = {
  /** Subway routes with their direction names and destinations. */
  routes: Map<string, RouteDirections>;
  /** Station names by station ID, e.g. "place-brntn" → "Braintree". */
  stationNames: Map<string, string>;
  /** Per route, its route patterns (station names in direction-0 order). */
  patterns: Map<string, RoutePattern[]>;
  /** Per forking route, its branches (see splitBranches); trips are grouped per branch. */
  branches: Map<string, Branch[]>;
};

/** One branch of a route that forks, e.g. Red's Ashmont branch. */
export type Branch = {
  /** e.g. "Red-Ashmont" */
  id: string;
  pattern: RoutePattern;
};

/**
 * Splits routes that fork (Red has two typical patterns, one per branch) into one route per
 * branch, "Red" → "Red-Ashmont" and "Red-Braintree", each its own entry in the line. Other
 * routes are left as they are.
 */
export function splitBranches(
  lines: Line[],
  routes: Map<string, RouteDirections>,
  patterns: Map<string, RoutePattern[]>,
): { lines: Line[]; routes: Map<string, RouteDirections>; branches: Map<string, Branch[]> } {
  const branches = new Map<string, Branch[]>();
  const allRoutes = new Map(routes);
  for (const [routeId, directions] of routes) {
    const typical = (patterns.get(routeId) ?? []).filter((p) => p.typicality === 1);
    if (typical.length < 2) continue;
    const list = typical.map((pattern) => ({ id: `${routeId}-${pattern.stops.at(-1)}`, pattern }));
    branches.set(routeId, list);
    for (const { id, pattern } of list) {
      // Direction 0 heads out to the branch's end; the other direction is unchanged.
      allRoutes.set(id, { names: directions.names, destinations: [pattern.stops.at(-1)!, ...directions.destinations.slice(1)] });
    }
  }

  const splitLines = lines.map((line) => ({
    ...line,
    routes: line.routes.flatMap((route) => {
      const list = branches.get(route.id);
      if (!list) return [route];
      return list.map(({ id, pattern }) => ({ ...route, id, name: `${route.name} ${pattern.stops.at(-1)}` }));
    }),
  }));
  return { lines: splitLines, routes: allRoutes, branches };
}

export type TripData = {
  trips: Trip[];
  /** Service dates (YYYYMMDD) with data, oldest first. */
  dates: string[];
};

export function groupTrips(days: DaySummary[], ref: ReferenceData): TripData {
  const trips: Trip[] = [];
  const dates = new Set<string>();
  const unknownStations = new Set<string>();

  for (const day of days.toSorted((a, b) => compare(a.date, b.date))) {
    for (const [group, stations] of Object.entries(day.waits ?? {})) {
      const [routeId, direction] = group.split("|");
      const directionId = Number(direction);
      const directions = ref.routes.get(routeId);
      if (!directions) continue; // e.g. the Mattapan trolley

      // A forking route (Red) gives one trip per branch, from the trains that ran out to that
      // branch's end, so shared stations show each branch's own times.
      const branches = ref.branches.get(routeId);
      const variants = branches
        ? branches.map(({ id, pattern }) => ({
            id,
            patterns: [pattern],
            only: new Set(pattern.stops),
            ...branchStats(day.branches?.[group], pattern.stops.at(-1), ref.stationNames),
          }))
        : [{ id: routeId, patterns: ref.patterns.get(routeId) ?? [], only: null, waits: stations, travels: day.travels?.[group] ?? {} }];

      for (const variant of variants) {
        const allStops: Stop[] = [];
        for (const [stationId, [sum, count]] of Object.entries(variant.waits)) {
          const name = ref.stationNames.get(stationId);
          if (name === undefined) {
            unknownStations.add(stationId);
            continue;
          }
          if (variant.only && !variant.only.has(name)) continue;
          allStops.push({ stop_name: name, avg_wait_time: Math.trunc(sum / count), avg_travel_time: null });
        }
        if (allStops.length === 0) continue;

        // Moving time between two stations, by name, so it can be matched to the stops in order.
        const travelTimes = new Map<string, number>();
        for (const [segment, [sum, count]] of Object.entries(variant.travels)) {
          const [from, to] = segment.split(">").map((id) => ref.stationNames.get(id));
          if (from === undefined || to === undefined) continue;
          travelTimes.set(`${from}>${to}`, Math.trunc(sum / count));
        }

        const stops = withTerminals(allStops, variant.patterns, directionId, travelTimes);

        // Trip time: the average over the day's trips that ran a whole typical route, so every
        // trip counted covers the same stops (a day with a shuttle bus replacing part of the line
        // has none). The scheduled time is for the same trips.
        const full = (day.runs?.[group] ?? []).filter(([from, to, count]) =>
          ranWholeRoute(ref.stationNames.get(from), ref.stationNames.get(to), count, directionId, variant.patterns),
        );

        const startDate = day.date.replaceAll("-", "");
        dates.add(startDate);
        const variantDirections = ref.routes.get(variant.id) ?? directions;
        trips.push({
          route_id: variant.id,
          route_name: variantDirections.destinations[directionId],
          direction_id: directionId,
          direction: variantDirections.names[directionId],
          start_date: startDate,
          total_trip_time: mean(full.map((run) => run[3])),
          scheduled_trip_time: mean(full.flatMap((run) => (run[4] === null ? [] : [run[4]]))),
          trip_count: full.length,
          stops: withTravelTimes(sortStops(stops, variant.patterns, directionId), travelTimes),
        });
      }
    }
  }

  if (unknownStations.size > 0) {
    console.warn(`Skipped stations the MBTA API doesn't list: ${[...unknownStations].join(", ")}`);
  }

  // By route, then direction, then date.
  trips.sort(
    (a, b) =>
      compare(a.route_id, b.route_id) ||
      a.direction_id - b.direction_id ||
      compare(a.start_date, b.start_date),
  );
  return { trips, dates: [...dates].sort() };
}

/**
 * Adds the first and last stations of the route's typical patterns, which the waits leave out:
 * the performance data records no time stood at a trip's first or last stop, so those stations
 * never appear in it. Only where trains ran to or from them that day (a shuttle bus replacing
 * the end of the line means none did). Their time stood stays 0; the charts show none for the ends.
 */
export function withTerminals(
  stops: Stop[],
  patterns: RoutePattern[],
  directionId: number,
  travelTimes: Map<string, number>,
): Stop[] {
  const names = new Set(stops.map((s) => s.stop_name));
  const ran = (name: string) =>
    [...travelTimes.keys()].some((segment) => segment.startsWith(`${name}>`) || segment.endsWith(`>${name}`));
  const added: Stop[] = [];
  for (const pattern of patterns.filter((p) => p.typicality === 1)) {
    const ordered = directionId > 0 ? pattern.stops.toReversed() : pattern.stops;
    for (const name of [ordered[0], ordered.at(-1)]) {
      if (name === undefined || names.has(name) || !ran(name)) continue;
      names.add(name);
      added.push({ stop_name: name, avg_wait_time: 0, avg_travel_time: null });
    }
  }
  return [...stops, ...added];
}

type Counts = Record<string, [number, number]>;

/**
 * The waits and travels of the trains that ran out to the station named `end`, summed over the
 * station IDs with that name.
 */
function branchStats(
  byTerminal: NonNullable<DaySummary["branches"]>[string] | undefined,
  end: string | undefined,
  stationNames: Map<string, string>,
): { waits: Counts; travels: Counts } {
  const waits: Counts = {};
  const travels: Counts = {};
  const add = (into: Counts, from: Counts) => {
    for (const [key, [sum, count]] of Object.entries(from)) {
      const entry = (into[key] ??= [0, 0]);
      entry[0] += sum;
      entry[1] += count;
    }
  };
  for (const [terminal, stats] of Object.entries(byTerminal ?? {})) {
    if (stationNames.get(terminal) !== end) continue;
    add(waits, stats.waits);
    add(travels, stats.travels);
  }
  return { waits, travels };
}

/**
 * Fills in how long trains took to travel to each stop from the one before it, now that the
 * stops are in travel order. Stops the day's trips never ran between keep null: the trains that
 * ran this route that day didn't make that hop, so there is no time to show.
 */
function withTravelTimes(stops: Stop[], travelTimes: Map<string, number>): Stop[] {
  return stops.map((stop, i) => ({
    ...stop,
    avg_travel_time: i === 0 ? null : (travelTimes.get(`${stops[i - 1].stop_name}>${stop.stop_name}`) ?? null),
  }));
}

/**
 * Whether a trip from `from` to `to`, with `count` stops, ran one of the route's typical patterns
 * end to end. A shuttle bus replacing part of the line means no train does. The stop count is a
 * loose check only: the performance data misses a stop now and then, and still records stops
 * the API has dropped, like Green Line C's Fairbanks Street.
 */
function ranWholeRoute(
  from: string | undefined,
  to: string | undefined,
  count: number,
  directionId: number,
  patterns: RoutePattern[] = [],
): boolean {
  return patterns
    .filter((p) => p.typicality === 1)
    .some((p) => {
      const stops = directionId > 0 ? p.stops.toReversed() : p.stops;
      return count >= 0.7 * stops.length && stops[0] === from && stops.at(-1) === to;
    });
}

/**
 * Orders stops along the line using its route patterns, one after another (Red has a pattern per
 * branch, so the shared stations come first, then each branch), reversed for direction 1.
 * Stops no pattern lists go last.
 */
function sortStops(stops: Stop[], patterns: RoutePattern[], directionId: number): Stop[] {
  const line: string[] = [];
  for (const pattern of patterns) {
    for (const name of pattern.stops) if (!line.includes(name)) line.push(name);
  }
  const order = directionId > 0 ? line.toReversed() : line;
  const position = (stop: Stop) => {
    const i = order.indexOf(stop.stop_name);
    return i < 0 ? Infinity : i;
  };
  return stops.toSorted((a, b) => position(a) - position(b));
}

/** Whole-second mean, or null for no values. */
function mean(values: number[]): number | null {
  return values.length ? Math.trunc(values.reduce((sum, v) => sum + v, 0) / values.length) : null;
}

function compare(a: string, b: string): number {
  return a < b ? -1 : a > b ? 1 : 0;
}
