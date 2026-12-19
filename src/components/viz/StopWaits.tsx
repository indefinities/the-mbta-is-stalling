import type { CSSProperties } from "react";
import { max, scaleLinear } from "d3";

import { formatDuration } from "@/lib/format";
import type { Stop } from "@/lib/types";

type StopWaitsProps = {
  /** The line's color. */
  color: string;
  /** Stops in travel order. */
  stops: Stop[];
};

/**
 * The line drawn as on a transit map, one row per stop, with a bar for the average time trains
 * stood at each stop. The first and last stops get no bar: the trip starts when the train leaves
 * the first one and ends when it reaches the last.
 */
export default function StopWaits({ color, stops }: StopWaitsProps) {
  const between = stops.slice(1, -1);
  const longest = max(between, (s) => s.avg_wait_time) ?? 0;
  // The fraction of the bar track a wait fills.
  const share = scaleLinear().domain([0, longest || 1]).range([0, 1]);

  return (
    // --label-room: the space kept after the longest bar for its time.
    <ol className="text-[13px] [--label-room:4rem] sm:text-sm sm:[--label-room:5.5rem]" style={{ "--line": color } as CSSProperties}>
      {stops.map((stop, i) => {
        const isEnd = i === 0 || i === stops.length - 1;
        const isLongest = !isEnd && longest > 0 && stop.avg_wait_time === longest;
        return (
          <li
            key={`${i}-${stop.stop_name}`}
            className="grid h-9 grid-cols-[8rem_1.5rem_1fr] items-center sm:h-10 sm:grid-cols-[11rem_1.5rem_1fr]"
          >
            <span title={stop.stop_name} className={`truncate pr-3 text-right ${isEnd ? "font-semibold" : "text-muted-ink"}`}>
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

            {isEnd ? (
              <span className="kicker pl-3 text-[10px] text-muted-ink">{i === 0 ? "Trip starts" : "Trip ends"}</span>
            ) : (
              <span className="flex items-center pl-3">
                <span
                  className="bar-grow h-2 rounded-full bg-(--line)"
                  style={{ width: `calc(${share(stop.avg_wait_time)} * (100% - var(--label-room)))` }}
                />
                <span className={`ml-2.5 font-mono text-xs whitespace-nowrap ${isLongest ? "font-semibold text-ink" : "text-muted-ink"}`}>
                  {formatDuration(stop.avg_wait_time)}
                </span>
              </span>
            )}
          </li>
        );
      })}
    </ol>
  );
}
