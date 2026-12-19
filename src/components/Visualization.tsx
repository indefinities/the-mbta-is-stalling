import OneLine from "./viz/OneLine";
import StopWaits from "./viz/StopWaits";
import DirectionToggle from "./tools/DirectionToggle";
import LineSelect from "./tools/LineSelect";
import Week from "./tools/Week";

import { formatDuration, formatServiceDate } from "@/lib/format";
import { findRoute, lineOf } from "@/lib/lines";
import { getTripData } from "@/lib/mbta/data";
import type { Trip } from "@/lib/types";

type VisualizationProps = {
  /** Route ID (e.g. "Green-B") to show; null for the default trip. */
  routeId: string | null;
  /** Direction (direction_id) to show; null for the default trip. */
  directionId: number | null;
  /** Service date (YYYYMMDD) to show; null for the default trip. */
  date: string | null;
};

export default async function Visualization({ routeId, directionId, date }: VisualizationProps) {
  const { trips, dates, lines } = await getTripData();

  // The most recent Red Line day (southbound), unless the page names a route, direction and date.
  const defaultTrip: Trip = trips.findLast((t) => t.route_id === "Red" && t.direction_id === 0) ?? trips.at(-1)!;
  const select =
    trips.find(
      (t) =>
        t.route_id === (routeId ?? defaultTrip.route_id) &&
        t.direction_id === (directionId ?? defaultTrip.direction_id) &&
        t.start_date === (date ?? defaultTrip.start_date),
    ) ?? defaultTrip;
  const route = findRoute(lines, select.route_id)!;

  // Service dates with data, per route, in the direction shown.
  const datesByRoute: Record<string, string[]> = {};
  for (const trip of trips) {
    if (trip.direction_id === select.direction_id) (datesByRoute[trip.route_id] ??= []).push(trip.start_date);
  }
  // The lines and routes that have data, for the line picker.
  const lineOptions = lines
    .map((line) => ({ ...line, routes: line.routes.filter((route) => datesByRoute[route.id]) }))
    .filter((line) => line.routes.length > 0);

  const color = lineOf(lines, select.route_id)?.color ?? "var(--muted-ink)";
  const stops = select.stops;
  const [first, last] = [stops[0], stops[stops.length - 1]];
  // Time stood at the stops in between: the trip runs from leaving the first to reaching the last.
  const waitTime = stops.slice(1, -1).reduce((sum, stop) => sum + stop.avg_wait_time, 0);
  const tripTime = select.total_trip_time;
  const scheduled = select.scheduled_trip_time;
  const [firstDate, lastDate] = [dates[0], dates[dates.length - 1]];

  return (
    <section aria-labelledby="line-heading" className="px-6 pb-24">
      <div className="text-center">
        <p className="kicker inline-flex items-center gap-2">
          <span aria-hidden className="size-2 rounded-full" style={{ background: color }} />
          {select.direction}bound
        </p>
        <h2 id="line-heading" className="display mx-auto mt-4 max-w-[16ch] text-[clamp(2.75rem,6vw,4.5rem)] text-balance">
          {first.stop_name} to {last.stop_name}
        </h2>
        <div className="mt-8 flex flex-wrap items-center justify-center gap-3">
          <LineSelect
            lines={lineOptions}
            datesByRoute={datesByRoute}
            routeId={select.route_id}
            directionId={select.direction_id}
            date={select.start_date}
          />
          <DirectionToggle route={route} directionId={select.direction_id} date={select.start_date} />
          <Week
            data={datesByRoute[select.route_id]}
            selected={select.start_date}
            route={route}
            directionId={select.direction_id}
          />
        </div>
      </div>

      <p className="mx-auto mt-14 max-w-md text-[15px] leading-[2] text-muted-ink">
        {tripTime === null ? (
          <>
            On {formatServiceDate(select.start_date)}, no train was recorded running the whole way
            from {first.stop_name} to {last.stop_name}.{" "}
          </>
        ) : (
          <>
            On {formatServiceDate(select.start_date)}, trains from {first.stop_name} to {last.stop_name}{" "}
            took <strong className="font-semibold text-ink">{formatDuration(tripTime)}</strong> on average
            {scheduled === null ? "" : `, against ${formatDuration(scheduled)} scheduled`}.{" "}
          </>
        )}
        Along the way they stood at stops for{" "}
        <strong className="font-semibold text-ink">{formatDuration(waitTime)}</strong> in all.
      </p>

      <figure className="mx-auto mt-32 max-w-2xl">
        <figcaption className="mb-12 text-center">
          <p className="kicker">Stop by stop</p>
          <h3 className="display mt-3 text-[clamp(2.25rem,5vw,3.5rem)]">Time stood at each stop</h3>
          <p className="mx-auto mt-3 max-w-sm text-sm leading-relaxed text-muted-ink">
            The average time a train spent stopped at each station that day.
          </p>
        </figcaption>
        <StopWaits color={color} stops={stops} />
      </figure>

      <figure className="mx-auto mt-32 max-w-2xl">
        <figcaption className="mb-12 text-center">
          <p className="kicker">Start to finish</p>
          <h3 className="display mt-3 text-[clamp(2.25rem,5vw,3.5rem)]">The whole trip</h3>
          <p className="mx-auto mt-3 max-w-sm text-sm leading-relaxed text-muted-ink">
            {select.trip_count > 0
              ? `Averaged over the ${select.trip_count === 1 ? "one train" : `${select.trip_count} trains`} recorded from start to finish, against the MBTA’s schedule for the same trains.`
              : "No train was recorded from start to finish that day, so only the time standing at stops is shown."}
          </p>
        </figcaption>
        <OneLine
          color={color}
          endStops={[first, last]}
          tripTime={tripTime}
          scheduledTripTime={scheduled}
          waitTime={waitTime}
        />
      </figure>

      <footer className="mx-auto mt-40 max-w-md text-center">
        <p className="kicker">About the data</p>
        <p className="mt-4 text-xs leading-[2] text-muted-ink">
          Times are the arrivals and departures the MBTA recorded for each train from{" "}
          {formatServiceDate(firstDate)} to {formatServiceDate(lastDate)}, from its daily performance
          data. Scheduled times are the MBTA’s schedule for the same trains that day.
        </p>
      </footer>
    </section>
  );
}
