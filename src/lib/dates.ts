// Service dates come as YYYYMMDD (GTFS); URLs use YYYY-MM-DD; the date picker uses local Dates.

/** "20240929" → "2024-09-29" */
export function toIsoDate(serviceDate: string): string {
  return `${serviceDate.slice(0, 4)}-${serviceDate.slice(4, 6)}-${serviceDate.slice(6, 8)}`;
}

/** "2024-09-29" → "20240929", or null if it isn't a date in that form. */
export function fromIsoDate(isoDate: string): string | null {
  return /^\d{4}-\d{2}-\d{2}$/.test(isoDate) ? isoDate.replaceAll("-", "") : null;
}

/** "20240929" → midnight on 29 September 2024, local time. */
export function toLocalDate(serviceDate: string): Date {
  return new Date(+serviceDate.slice(0, 4), +serviceDate.slice(4, 6) - 1, +serviceDate.slice(6, 8));
}

/** A local Date → "20240929". */
export function fromLocalDate(date: Date): string {
  const pad = (n: number) => String(n).padStart(2, "0");
  return `${date.getFullYear()}${pad(date.getMonth() + 1)}${pad(date.getDate())}`;
}
