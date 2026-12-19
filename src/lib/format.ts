import { toLocalDate } from "./dates";

/** 1091 → "18 min 11 s", 3840 → "1 h 4 min", 45 → "45 s". */
export function formatDuration(seconds: number): string {
  const s = Math.round(seconds);
  const hours = Math.floor(s / 3600);
  const mins = Math.floor((s % 3600) / 60);
  const secs = s % 60;
  if (hours > 0) return `${hours} h ${mins} min`;
  if (mins > 0) return secs > 0 ? `${mins} min ${secs} s` : `${mins} min`;
  return `${secs} s`;
}

// A fixed locale, so the server-rendered text matches what the browser renders.
const longDate = new Intl.DateTimeFormat("en-US", {
  weekday: "long",
  month: "long",
  day: "numeric",
  year: "numeric",
});

/** "20240929" → "Sunday, September 29, 2024" */
export function formatServiceDate(serviceDate: string): string {
  return longDate.format(toLocalDate(serviceDate));
}
