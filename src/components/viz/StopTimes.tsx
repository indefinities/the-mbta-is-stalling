"use client";

import type { CSSProperties } from "react";
import { max, scaleLinear } from "d3";

import { useStopMetric } from "@/components/tools/StopMetric";
import { formatDuration } from "@/lib/format";
import type { Stop } from "@/lib/types";

type StopTimesProps = {
  /** The line's color. */
  color: string;
  /** Stops in travel order. */
  stops: Stop[];
};

/**
 * The line drawn as on a transit map, one row per stop, with a bar for either measure:
 *
 *  - Time at stops: the average time trains stood at each stop. The first and last get no bar —
 *    the trip starts when the train leaves the first one and ends when it reaches the last.
 *  - Time between stops: the average time trains took to get there from the stop before. That
 *    time belongs to the track between two stops rather than to either one, so the bar is
 *    raised half a row, level with the line joining the two circles. The first stop has none,
 *    and neither does a pair of stops no train ran between (the Red Line's two branches meet in
 *    the middle of the list, and no train runs from one to the other).
 */
export default function StopTimes({ color, stops }: StopTimesProps) {
  const { metric } = useStopMetric();
  const travelling = metric === "travel";

  /** The seconds a row's bar shows, or null for a row that gets none. */
  const seconds = (i: number): number | null =>
    travelling ? stops[i].avg_travel_time : i === 0 || i === stops.length - 1 ? null : stops[i].avg_wait_time;

  const times = stops.map((_, i) => seconds(i));
  const longest = max(times, (t) => t ?? 0) ?? 0;
  // The fraction of the bar track a time fills.
  const share = scaleLinear().domain([0, longest || 1]).range([0, 1]);

  return (
    <figure className="mx-auto mt-32 max-w-2xl">
      <figcaption className="mb-12 text-center">
        <p className="kicker">Stop by stop</p>
        <h3 className="display mt-3 text-[clamp(2.25rem,5vw,3.5rem)]">
          {travelling ? "Time between each stop" : "Time stood at each stop"}
        </h3>
        <p className="mx-auto mt-3 max-w-sm text-sm leading-relaxed text-muted-ink">
          {travelling
            ? "The average time a train spent running from each station to the next that day."
            : "The average time a train spent stopped at each station that day."}
        </p>
      </figcaption>

      {/*
        --label-room: the space kept after the longest bar for its time.
        --row: the height of a row, so a between-stops bar can be raised half of one.
      */}
      <ol
        className="text-[13px] [--label-room:4rem] [--row:2.25rem] sm:text-sm sm:[--label-room:5.5rem] sm:[--row:2.5rem]"
        style={{ "--line": color } as CSSProperties}
      >
        {stops.map((stop, i) => {
          const isEnd = i === 0 || i === stops.length - 1;
          const time = times[i];
          const isLongest = time !== null && longest > 0 && time === longest;
          return (
            <li
              key={`${i}-${stop.stop_name}`}
              className="grid h-(--row) grid-cols-[8rem_1.5rem_1fr] items-center sm:grid-cols-[11rem_1.5rem_1fr]"
            >
              {/* Wraps onto a second line rather than being cut off on a narrow phone. */}
              <span className={`pr-3 text-right leading-tight text-balance ${isEnd ? "font-semibold" : "text-muted-ink"}`}>
                {stop.stop_name}
              </span>

              {/* The line: a segment through each row, ending at the first and last stops. */}
              <span className="relative flex h-full items-center justify-center" aria-hidden>
                <span
                  className="absolute w-0.75 bg-(--line)"
                  style={{ top: i === 0 ? "50%" : 0, bottom: i === stops.length - 1 ? "50%" : 0 }}
                />
                <span
                  className={`relative rounded-full border-ink bg-paper ${isEnd ? "size-3.5 border-[2.5px]" : "size-2.5 border-2"}`}
                />
              </span>

              {/* Raised half a row when it measures the run between this stop and the one before. */}
              <span className={`flex items-center pl-3 ${travelling && i > 0 ? "translate-y-[calc(var(--row)/-2)]" : ""}`}>
                {time === null ? (
                  <span className="kicker text-[10px] text-muted-ink">
                    {i === 0 ? "Trip starts" : travelling ? "Not recorded" : "Trip ends"}
                  </span>
                ) : (
                  <>
                    {travelling && <span className="sr-only">From {stops[i - 1].stop_name}: </span>}
                    <span
                      className="bar-grow h-2 rounded-full bg-(--line)"
                      style={{ width: `calc(${share(time)} * (100% - var(--label-room)))` }}
                    />
                    <span className={`ml-2.5 font-mono text-xs whitespace-nowrap ${isLongest ? "font-semibold text-ink" : "text-muted-ink"}`}>
                      {formatDuration(time)}
                    </span>
                  </>
                )}
              </span>
            </li>
          );
        })}
      </ol>
    </figure>
  );
}
