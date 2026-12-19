import "server-only";

import type { Line } from "@/lib/types";

// Reference data from the MBTA V3 API (https://api-v3.mbta.com/docs/swagger/index.html): the
// lines and their routes, station names, and the order of stations along each route. The
// arrivals, departures and schedule come from the daily performance files instead
// (scripts/fetch-lamp.mjs).

const API_URL = "https://api-v3.mbta.com";

/** Subway lines shown on the site. The Mattapan trolley (line-Mattapan) is left out, as before. */
const SUBWAY_LINES = new Set(["line-Red", "line-Orange", "line-Green", "line-Blue"]);

/** Route types for light rail (0) and heavy rail (1). */
const SUBWAY_ROUTE_TYPES = "0,1";

type Resource = {
  type: string;
  id: string;
  attributes: Record<string, unknown>;
  relationships?: Record<string, { data: { type: string; id: string } | { type: string; id: string }[] | null }>;
};

type Document = { data: Resource[]; included?: Resource[] };

async function get(path: string, params: Record<string, string>): Promise<Document> {
  const url = `${API_URL}${path}?${new URLSearchParams(params)}`;
  const headers: HeadersInit = { Accept: "application/vnd.api+json" };
  // Optional: without a key the API allows 20 requests a minute. A build makes 3 requests per
  // process, so a key only matters when many processes build at once.
  if (process.env.MBTA_API_KEY) headers["x-api-key"] = process.env.MBTA_API_KEY;

  let res = await fetch(url, { headers });
  for (let retry = 1; res.status === 429 && retry <= 3; retry++) {
    // Over the rate limit (20 requests a minute without a key): wait for the window to reset.
    const reset = Number(res.headers.get("x-ratelimit-reset")) * 1000;
    const wait = Math.min(Math.max(reset - Date.now(), 10_000 * retry), 60_000);
    console.warn(
      `MBTA API rate limit reached; retrying in ${Math.round(wait / 1000)}s.` +
        (process.env.MBTA_API_KEY ? "" : " Set MBTA_API_KEY in .env.local for a higher limit."),
    );
    await new Promise((r) => setTimeout(r, wait));
    res = await fetch(url, { headers });
  }
  if (!res.ok) {
    throw new Error(`MBTA API request failed: ${res.status} ${res.statusText} (${url})`);
  }
  return res.json();
}

function relatedId(resource: Resource, name: string): string | undefined {
  const data = resource.relationships?.[name]?.data;
  return data && !Array.isArray(data) ? data.id : undefined;
}

function relatedIds(resource: Resource, name: string): string[] {
  const data = resource.relationships?.[name]?.data;
  return Array.isArray(data) ? data.map((d) => d.id) : [];
}

export type RouteDirections = {
  /** Indexed by direction_id, e.g. ["South", "North"]. */
  names: string[];
  /** Indexed by direction_id, e.g. ["Ashmont/Braintree", "Alewife"]. */
  destinations: string[];
};

export type SubwayLines = {
  /** The lines in the MBTA's order, each with its subway routes (Green has one per branch). */
  lines: Line[];
  /** Subway routes (Red, Orange, Green-B…E, Blue) with their direction names and destinations. */
  routes: Map<string, RouteDirections>;
};

/**
 * The subway lines from the /lines endpoint, with their routes included. Each line lists its
 * shuttle bus routes too; only the subway routes (light and heavy rail) are kept.
 */
export async function fetchSubwayLines(): Promise<SubwayLines> {
  const doc = await get("/lines", {
    "filter[id]": [...SUBWAY_LINES].join(","),
    include: "routes",
    "fields[line]": "long_name,color,sort_order",
    "fields[route]": "long_name,type,direction_names,direction_destinations,sort_order",
  });

  const subwayTypes = SUBWAY_ROUTE_TYPES.split(",").map(Number);
  const subwayRoutes = (doc.included ?? [])
    .filter((r) => r.type === "route" && subwayTypes.includes(r.attributes.type as number))
    .sort((a, b) => (a.attributes.sort_order as number) - (b.attributes.sort_order as number));

  const routes = new Map<string, RouteDirections>();
  for (const route of subwayRoutes) {
    routes.set(route.id, {
      names: route.attributes.direction_names as string[],
      destinations: route.attributes.direction_destinations as string[],
    });
  }

  const lines = doc.data
    .toSorted((a, b) => (a.attributes.sort_order as number) - (b.attributes.sort_order as number))
    .map((line) => ({
      id: line.id,
      name: line.attributes.long_name as string,
      color: `#${line.attributes.color as string}`,
      routes: subwayRoutes
        .filter((r) => relatedId(r, "line") === line.id)
        .map((r) => ({
          id: r.id,
          name: r.attributes.long_name as string,
          directions: r.attributes.direction_names as string[],
        })),
    }));

  return { lines, routes };
}

/** Names of the stations the given routes serve, by station ID (e.g. "place-brntn" → "Braintree"). */
export async function fetchStationNames(routeIds: string[]): Promise<Map<string, string>> {
  const doc = await get("/stops", {
    "filter[location_type]": "1",
    "filter[route]": routeIds.join(","),
    "fields[stop]": "name",
  });
  return new Map(doc.data.map((stop) => [stop.id, stop.attributes.name as string]));
}

export type RoutePattern = {
  /**
   * 1 for the route's typical service (Red has two such patterns, one per branch), higher for
   * less common service. Unlike "canonical", which for Green-E still includes Symphony, a station
   * no current trip serves, this reflects what actually runs.
   */
  typicality: number;
  /** Station names in direction-0 order. */
  stops: string[];
};

/**
 * The route patterns of the given routes in direction 0, by route (e.g. Red has one for the
 * Ashmont branch and one for the Braintree branch). Uses the canonical and typical patterns,
 * skipping detours and other atypical service.
 */
export async function fetchRoutePatterns(routeIds: string[]): Promise<Map<string, RoutePattern[]>> {
  const doc = await get("/route_patterns", {
    "filter[route]": routeIds.join(","),
    "filter[direction_id]": "0",
    include: "representative_trip.stops",
    "fields[route_pattern]": "canonical,typicality,sort_order",
    "fields[trip]": "",
    "fields[stop]": "name",
  });

  const included = new Map((doc.included ?? []).map((r) => [`${r.type}/${r.id}`, r]));
  const patterns = doc.data
    .filter((p) => routeIds.includes(relatedId(p, "route") ?? ""))
    .filter((p) => p.attributes.canonical || (p.attributes.typicality as number) <= 3)
    .sort((a, b) => (a.attributes.sort_order as number) - (b.attributes.sort_order as number));

  const byRoute = new Map<string, RoutePattern[]>(routeIds.map((id) => [id, []]));
  for (const pattern of patterns) {
    const trip = included.get(`trip/${relatedId(pattern, "representative_trip")}`);
    if (!trip) continue;
    const stops = relatedIds(trip, "stops").map(
      (id) => included.get(`stop/${id}`)?.attributes.name as string,
    );
    byRoute.get(relatedId(pattern, "route")!)!.push({ typicality: pattern.attributes.typicality as number, stops });
  }
  return byRoute;
}
