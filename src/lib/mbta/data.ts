import "server-only";

import { readFile, readdir } from "node:fs/promises";
import path from "node:path";
import { cacheLife } from "next/cache";

import type { Line } from "@/lib/types";
import { fetchRoutePatterns, fetchStationNames, fetchSubwayLines } from "./api";
import { groupTrips, splitBranches, type DaySummary, type TripData } from "./trips";

/** One summary per day of the last three months, written by scripts/fetch-lamp.mjs. */
const LAMP_DIR = path.join(process.cwd(), ".cache", "lamp");

/**
 * Trips grouped by route, direction and service date, with the average time stood at each
 * station and the average trip time next to the scheduled one, for the last three months.
 *
 * Runs while `next build` prerenders the page, so the page stays static and neither the MBTA
 * API nor the performance files are touched on each request. The data only changes with a new
 * build, which downloads the new days first (`pnpm build` runs scripts/fetch-lamp.mjs).
 */
export async function getTripData(): Promise<TripData & { lines: Line[] }> {
  "use cache";
  cacheLife("max");

  const [days, subway] = await Promise.all([readDays(), fetchSubwayLines()]);
  const [stationNames, patterns] = await Promise.all([
    fetchStationNames([...subway.routes.keys()]),
    fetchRoutePatterns([...subway.routes.keys()]),
  ]);
  // Red is split into its Ashmont and Braintree branches.
  const { lines, routes, branches } = splitBranches(subway.lines, subway.routes, patterns);
  return { ...groupTrips(days, { routes, stationNames, patterns, branches }), lines };
}

async function readDays(): Promise<DaySummary[]> {
  const names = await readdir(LAMP_DIR).catch(() => []);
  const files = names.filter((name) => /^\d{4}-\d{2}-\d{2}\.json$/.test(name));
  if (files.length === 0) {
    throw new Error(
      "No performance data in .cache/lamp. Run `node scripts/fetch-lamp.mjs` (`pnpm dev` and `pnpm build` do it first).",
    );
  }
  const days: DaySummary[] = await Promise.all(
    files.map(async (name) => JSON.parse(await readFile(path.join(LAMP_DIR, name), "utf8"))),
  );
  return days.filter((day) => !day.missing);
}
