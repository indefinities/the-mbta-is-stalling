import { toIsoDate } from "./dates";
import type { Line } from "./types";

type Route = Line["routes"][number];

/** The line a route belongs to, e.g. "Green-B" → the Green Line. */
export function lineOf(lines: Line[], routeId: string): Line | undefined {
  return lines.find((line) => line.routes.some((route) => route.id === routeId));
}

/** The route with the given ID, case ignored, e.g. "green-b" → Green-B. */
export function findRoute(lines: Line[], id: string): Route | undefined {
  return lines.flatMap((line) => line.routes).find((route) => route.id.toLowerCase() === id.toLowerCase());
}

/** The direction_id for a direction name, case ignored, e.g. (Red, "north") → 1. */
export function findDirection(route: Route, name: string): number | undefined {
  const id = route.directions.findIndex((d) => d.toLowerCase() === name.toLowerCase());
  return id < 0 ? undefined : id;
}

/** The page for a route, direction and service date: (Red, "North", "20241001") → "/red/north/2024-10-01". */
export function pagePath(route: Route, directionId: number, serviceDate: string): string {
  return `/${route.id.toLowerCase()}/${route.directions[directionId].toLowerCase()}/${toIsoDate(serviceDate)}`;
}
