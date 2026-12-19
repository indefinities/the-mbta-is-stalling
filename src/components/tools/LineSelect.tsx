"use client";

import { useOptimistic, useTransition } from "react";
import { useRouter } from "next/navigation";

import { Select, SelectContent, SelectGroup, SelectItem, SelectLabel, SelectTrigger, SelectValue } from "@/components/ui/select";
import { toLocalDate } from "@/lib/dates";
import { pagePath } from "@/lib/lines";
import type { Line } from "@/lib/types";

type LineSelectProps = {
  /** Lines from the MBTA's /lines endpoint, with only the routes that have data. */
  lines: Line[];
  /** Service dates (YYYYMMDD) with data, per route. */
  datesByRoute: Record<string, string[]>;
  /** The route the charts show. */
  routeId: string;
  /** The direction the charts show; kept when the line changes. */
  directionId: number;
  /** The service date (YYYYMMDD) the charts show. */
  date: string;
};

/** Picks the line (or Green Line branch) the charts show, keeping the day where it can. */
export default function LineSelect({ lines, datesByRoute, routeId, directionId, date }: LineSelectProps) {
  const router = useRouter();
  const [isPending, startTransition] = useTransition();
  // Shows the picked line right away, while its page loads.
  const [shownRoute, setShownRoute] = useOptimistic(routeId);

  const select = (id: string) => {
    startTransition(() => {
      setShownRoute(id);
      const route = lines.flatMap((line) => line.routes).find((r) => r.id === id)!;
      // scroll: false keeps the charts where they are; the toolbar would otherwise scroll out
      // of view, since Next.js jumps to the top of the page on every navigation by default.
      router.push(pagePath(route, directionId, closestDate(datesByRoute[id], date)), { scroll: false });
    });
  };

  const shownLine = lines.find((line) => line.routes.some((route) => route.id === shownRoute));
  const shownName = shownLine?.routes.find((route) => route.id === shownRoute)?.name;

  return (
    <Select value={shownRoute} onValueChange={select}>
      <SelectTrigger
        aria-label="Line"
        aria-busy={isPending}
        className="h-auto gap-2.5 rounded-full border-0 bg-wash px-5 py-3 text-xs font-semibold uppercase backdrop-blur-md hover:bg-ink/12 data-[size=default]:h-auto [&_svg]:text-ink/70"
      >
        {/* Given explicitly: Select would otherwise fill it in only once the browser has run. */}
        <SelectValue>
          <span className={`flex items-center gap-2 ${isPending ? "opacity-60" : ""}`}>
            <Dot color={shownLine?.color} />
            {shownName}
          </span>
        </SelectValue>
      </SelectTrigger>
      <SelectContent position="popper" align="center" className="rounded-xl p-1">
        {lines.map((line) =>
          line.routes.length > 1 ? (
            // A line with branches (the Green Line): one group, one item per branch.
            <SelectGroup key={line.id}>
              <SelectLabel className="kicker px-2 pt-2 text-[10px] text-muted-ink">{line.name}</SelectLabel>
              {line.routes.map((route) => (
                // "Green Line B" → "B branch", under the "Green Line" label.
                <LineItem
                  key={route.id}
                  value={route.id}
                  color={line.color}
                  name={`${route.name.replace(line.name, "").trim() || route.name} branch`}
                />
              ))}
            </SelectGroup>
          ) : (
            <LineItem key={line.id} value={line.routes[0].id} color={line.color} name={line.name} />
          ),
        )}
      </SelectContent>
    </Select>
  );
}

function LineItem({ value, color, name }: { value: string; color: string; name: string }) {
  return (
    <SelectItem value={value} className="rounded-lg py-2 pl-2 text-sm">
      <Dot color={color} />
      {name}
    </SelectItem>
  );
}

function Dot({ color }: { color?: string }) {
  return <span aria-hidden className="size-2 shrink-0 rounded-full" style={{ background: color }} />;
}

/** The date in `dates` (YYYYMMDD) closest to `date`: `date` itself if it's there. */
function closestDate(dates: string[], date: string): string {
  if (dates.includes(date)) return date;
  const target = toLocalDate(date).getTime();
  const distance = (d: string) => Math.abs(toLocalDate(d).getTime() - target);
  return dates.reduce((best, d) => (distance(d) < distance(best) ? d : best));
}
