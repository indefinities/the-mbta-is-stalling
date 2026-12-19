// Trips grouped from the MBTA trip updates by src/lib/mbta/trips.ts.

export type Stop = {
  stop_name: string;
  /** Average seconds trains stood at this stop. */
  avg_wait_time: number;
  /**
   * Average seconds trains spent travelling to this stop from the one before it on the line.
   * Null at the first stop, and wherever the data has no run between the two (the stops either
   * side of a Green or Red Line branch, which no train runs between).
   */
  avg_travel_time: number | null;
};

/** A subway line, from the MBTA V3 /lines endpoint. */
export type Line = {
  /** e.g. "line-Green" */
  id: string;
  /** e.g. "Green Line" */
  name: string;
  /** e.g. "#00843D" */
  color: string;
  /** Its subway routes: one for most lines, one per branch for the Green Line. */
  routes: { id: string; name: string; /** Direction names by direction_id, e.g. ["South", "North"]. */ directions: string[] }[];
};

export type Trip = {
  route_id: string;
  route_name: string;
  direction_id: number;
  direction: string;
  /** YYYYMMDD */
  start_date: string;
  /**
   * Average trip time in seconds, over the day's trips that ran the whole route (`trip_count`).
   * Null if the day's snapshot caught no trip before it left its first stop.
   */
  total_trip_time: number | null;
  /** Scheduled time in seconds for the same trips, from the MBTA V3 /schedules endpoint. */
  scheduled_trip_time: number | null;
  /** How many trips `total_trip_time` averages. */
  trip_count: number;
  stops: Stop[];
};
