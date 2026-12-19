import type { CSSProperties } from "react";
import { max, scaleLinear } from "d3";

import { formatDuration } from "@/lib/format";
import type { Stop } from "@/lib/types";

type OneLineProps = {
  /** The line's color. */
  color: string;
  /** [first stop, last stop] */
  endStops: [Stop, Stop];
  /** Average time from the first stop to the last, in seconds; null when no trip was recorded. */
  tripTime: number | null;
  /** Scheduled time for the same trips, in seconds, when known. */
  scheduledTripTime: number | null;
  /** Average time stood at the stops in between, added up, in seconds. */
  waitTime: number;
};

const row = "grid grid-cols-[8rem_1fr] items-center sm:grid-cols-[11rem_1fr]";

/** The whole trip as one bar, against the schedule and the time spent standing at stops. */
export default function OneLine({ color, endStops, tripTime, scheduledTripTime, waitTime }: OneLineProps) {
  const longest = max([tripTime ?? 0, scheduledTripTime ?? 0, waitTime]) ?? 0;
  // The fraction of the bar track a time fills; --label-room is kept after the longest bar.
  const share = scaleLinear().domain([0, longest || 1]).range([0, 1]);
  const track = (seconds: number) => `calc(${share(seconds)} * (100% - var(--label-room)))`;

  return (
    <div
      className="space-y-10 text-[13px] [--label-room:5.5rem] sm:text-sm sm:[--label-room:7rem]"
      style={{ "--line": color } as CSSProperties}
    >
      {/* The route, end to end, as on a line diagram. */}
      <p className="flex items-center gap-3 font-semibold">
        <span>{endStops[0].stop_name}</span>
        <span aria-hidden className="relative flex flex-1 items-center">
          <span className="h-0.75 w-full bg-(--line)" />
          <span className="absolute left-0 size-3.5 rounded-full border-[2.5px] border-ink bg-paper" />
          <span className="absolute right-0 size-3.5 rounded-full border-[2.5px] border-ink bg-paper" />
        </span>
        <span className="sr-only">to</span>
        <span>{endStops[1].stop_name}</span>
      </p>

      <dl className="space-y-2">
        <div className={row}>
          <dt className="pr-3 text-right">Whole trip</dt>
          <dd className="flex h-9 items-center pl-3">
            {tripTime === null ? (
              <span className="text-muted-ink">Not recorded that day</span>
            ) : (
              <>
                <span className="bar-grow h-2 rounded-full bg-(--line)" style={{ width: track(tripTime) }} />
                <span className="ml-2.5 font-mono text-xs font-semibold whitespace-nowrap">{formatDuration(tripTime)}</span>
              </>
            )}
          </dd>
        </div>

        {scheduledTripTime !== null && (
          <div className={row}>
            <dt className="pr-3 text-right text-muted-ink">Scheduled</dt>
            <dd className="flex h-9 items-center pl-3">
              <span
                className="bar-grow h-2 rounded-full border border-dashed border-ink"
                style={{ width: track(scheduledTripTime) }}
              />
              <span className="ml-2.5 font-mono text-xs whitespace-nowrap text-muted-ink">
                {formatDuration(scheduledTripTime)}
              </span>
            </dd>
          </div>
        )}

        <div className={row}>
          <dt className="pr-3 text-right text-muted-ink">Standing at stops</dt>
          <dd className="flex h-9 items-center pl-3">
            <span className="bar-grow h-2 rounded-full bg-(--line) opacity-35" style={{ width: track(waitTime) }} />
            <span className="ml-2.5 font-mono text-xs whitespace-nowrap text-muted-ink">{formatDuration(waitTime)}</span>
          </dd>
        </div>
      </dl>
    </div>
  );
}
