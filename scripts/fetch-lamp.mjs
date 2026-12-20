// Downloads the MBTA's daily subway performance files (LAMP) for the last three months and
// keeps a small summary of each day in .cache/lamp/. Runs before `next dev` and `next build`
// (see package.json); src/lib/mbta/data.ts reads the summaries.
//
// The files are Parquet, about 1.5 MB per day, one row per train stop: https://performancedata.mbta.com
// Downloading happens here rather than inside Next.js, which limits how long cached server code
// may run, and a day only has to be downloaded once. Days older than three days are final: they
// are kept, and later runs skip them.

import { mkdir, readFile, readdir, rm, writeFile } from "node:fs/promises";
import path from "node:path";
import { parquetReadObjects } from "hyparquet";
import { compressors } from "hyparquet-compressors";

const BASE_URL = "https://performancedata.mbta.com/lamp/subway-on-time-performance-v1";
const CACHE_DIR = path.join(process.cwd(), ".cache", "lamp");
const MONTHS = 3;
/** Files keep changing for about two days after their date. */
const FINAL_AFTER_DAYS = 3;
/** Holds longer than this (a train taken out of service at a station) aren't waiting. */
const MAX_DWELL_SECONDS = 15 * 60;
/** Longer than this between two stations isn't a normal run (a train held in a tunnel, say). */
const MAX_TRAVEL_SECONDS = 30 * 60;
const CONCURRENCY = 6;
/** Bump when the summaries' shape changes, to rebuild the cached ones. */
const FORMAT = 3;

const pad = (n) => String(n).padStart(2, "0");
const iso = (d) => `${d.getUTCFullYear()}-${pad(d.getUTCMonth() + 1)}-${pad(d.getUTCDate())}`;

/** Today's date in Boston, as a UTC-midnight Date (so day arithmetic isn't affected by DST). */
function bostonToday() {
  const [y, m, d] = new Intl.DateTimeFormat("en-CA", { timeZone: "America/New_York" })
    .format(new Date())
    .split("-")
    .map(Number);
  return new Date(Date.UTC(y, m - 1, d));
}

/** Days from three months ago to yesterday, oldest first. */
function windowDates(today) {
  const start = new Date(today);
  start.setUTCMonth(start.getUTCMonth() - MONTHS);
  const dates = [];
  for (let d = start; d < today; d = new Date(d.getTime() + 86_400_000)) dates.push(iso(d));
  return dates;
}

const COLUMNS = [
  "trip_id",
  "route_id",
  "direction_id",
  "stop_sequence",
  "parent_station",
  "stop_timestamp",
  "move_timestamp",
  "dwell_time_seconds",
  "scheduled_arrival_time",
  "scheduled_departure_time",
];

const num = (v) => (v == null ? null : Number(v));

/**
 * One day's rows → what the site needs, per `${routeId}|${directionId}`:
 *  - waits: seconds stood at each station (by parent_station), as [total, count];
 *  - travels: seconds spent moving from one station to the next, keyed "from>to" by
 *    parent_station, as [total, count];
 *  - runs: each trip as [first station, last station, stops, seconds from leaving the first
 *    station to reaching the last, scheduled seconds for the same stretch or null];
 *  - branches: waits and travels again, per terminal station (the end of the line the trip
 *    runs out to), so a forking line's branches can be told apart.
 * Trips that carry no passengers (NONREV) are left out.
 */
function summarize(rows) {
  const trips = new Map();
  for (const row of rows) {
    if (String(row.trip_id).startsWith("NONREV") || !row.parent_station) continue;
    const key = `${row.trip_id}|${row.route_id}|${row.direction_id}`;
    let trip = trips.get(key);
    if (!trip) trips.set(key, (trip = []));
    trip.push(row);
  }

  const waits = {};
  const travels = {};
  const runs = {};
  const branches = {};
  for (const trip of trips.values()) {
    trip.sort((a, b) => a.stop_sequence - b.stop_sequence);
    const group = `${trip[0].route_id}|${trip[0].direction_id ? 1 : 0}`;
    // The end of the line the trip runs out to (its last station going out, its first coming
    // back), which tells the Red Line's Ashmont and Braintree trains apart.
    const terminal = (trip[0].direction_id ? trip[0] : trip.at(-1)).parent_station;
    const branch = (((branches[group] ??= {})[terminal] ??= { waits: {}, travels: {} }));

    for (const row of trip) {
      const dwell = num(row.dwell_time_seconds);
      if (dwell === null || dwell < 0 || dwell > MAX_DWELL_SECONDS) continue;
      for (const target of [(waits[group] ??= {}), (branch.waits)]) {
        const station = (target[row.parent_station] ??= [0, 0]);
        station[0] += dwell;
        station[1] += 1;
      }
    }

    // Moving time into each station: move_timestamp is when the train set off toward that
    // station, so the station before it in the trip is where it set off from. Keyed by the pair
    // because a station can be reached from more than one (the Red Line branches meet at JFK).
    for (let i = 1; i < trip.length; i++) {
      const started = num(trip[i].move_timestamp);
      const arrived = num(trip[i].stop_timestamp);
      if (started === null || arrived === null) continue;
      const time = arrived - started;
      if (time <= 0 || time > MAX_TRAVEL_SECONDS) continue;
      const key = `${trip[i - 1].parent_station}>${trip[i].parent_station}`;
      for (const target of [(travels[group] ??= {}), branch.travels]) {
        const segment = (target[key] ??= [0, 0]);
        segment[0] += time;
        segment[1] += 1;
      }
    }

    // The trip starts when the train leaves its first station, which is when it began moving
    // toward the second, and ends when it reaches the last.
    const first = trip[0];
    const last = trip.at(-1);
    const departed = num(trip[1]?.move_timestamp);
    const arrived = num(last.stop_timestamp);
    if (trip.length < 2 || departed === null || arrived === null) continue;
    const time = arrived - departed;
    if (time < 60 || time > 4 * 3600) continue;
    const scheduledFrom = num(first.scheduled_departure_time);
    const scheduledTo = num(last.scheduled_arrival_time);
    const scheduled = scheduledFrom !== null && scheduledTo !== null ? scheduledTo - scheduledFrom : null;
    (runs[group] ??= []).push([
      first.parent_station,
      last.parent_station,
      trip.length,
      time,
      scheduled !== null && scheduled > 0 ? scheduled : null,
    ]);
  }
  return { waits, travels, runs, branches };
}

async function download(date) {
  const url = `${BASE_URL}/${date}-subway-on-time-performance-v1.parquet`;
  for (let attempt = 1; ; attempt++) {
    try {
      const res = await fetch(url);
      // The bucket answers 403 for a file that doesn't exist.
      if (res.status === 403 || res.status === 404) return null;
      if (!res.ok) throw new Error(`${res.status} ${res.statusText}`);
      return await res.arrayBuffer();
    } catch (error) {
      if (attempt >= 3) throw new Error(`Couldn't download ${url}: ${error.message}`);
      await new Promise((r) => setTimeout(r, 1000 * attempt));
    }
  }
}

async function fetchDay(date, final) {
  const file = path.join(CACHE_DIR, `${date}.json`);
  if (final) {
    try {
      if (JSON.parse(await readFile(file, "utf8")).format === FORMAT) return "cached";
    } catch {}
  }

  const buffer = await download(date);
  if (!buffer) {
    await writeFile(file, JSON.stringify({ format: FORMAT, date, missing: true }));
    return "missing";
  }
  const rows = await parquetReadObjects({ file: buffer, compressors, columns: COLUMNS });
  await writeFile(file, JSON.stringify({ format: FORMAT, date, ...summarize(rows) }));
  return "downloaded";
}

async function main() {
  await mkdir(CACHE_DIR, { recursive: true });
  const today = bostonToday();
  const dates = windowDates(today);
  const finalBefore = iso(new Date(today.getTime() - FINAL_AFTER_DAYS * 86_400_000));

  const counts = { cached: 0, downloaded: 0, missing: 0 };
  const queue = [...dates];
  await Promise.all(
    Array.from({ length: CONCURRENCY }, async () => {
      for (let date; (date = queue.shift()); ) {
        counts[await fetchDay(date, date < finalBefore)]++;
      }
    }),
  );

  // Days that have left the window.
  const keep = new Set(dates.map((d) => `${d}.json`));
  for (const name of await readdir(CACHE_DIR)) {
    if (name.endsWith(".json") && !keep.has(name)) await rm(path.join(CACHE_DIR, name));
  }

  console.log(
    `LAMP: ${dates[0]} to ${dates.at(-1)}: ${counts.downloaded} downloaded, ${counts.cached} cached` +
      (counts.missing ? `, ${counts.missing} not published` : "") +
      ".",
  );
}

await main();
