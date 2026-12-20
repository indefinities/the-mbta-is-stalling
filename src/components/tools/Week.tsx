"use client";

import { useOptimistic, useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { CalendarDaysIcon, ChevronDownIcon } from "lucide-react";

import { Button } from "@/components/ui/button";
import { Calendar } from "@/components/ui/calendar";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";
import { fromLocalDate, toLocalDate } from "@/lib/dates";
import { formatServiceDate } from "@/lib/format";
import { pagePath } from "@/lib/lines";
import type { Line } from "@/lib/types";

type WeekProps = {
  /** Service dates (YYYYMMDD) with data. */
  data: string[];
  /** The service date (YYYYMMDD) the charts show. */
  selected: string;
  /** The route the charts show. */
  route: Line["routes"][number];
  /** The direction the charts show. */
  directionId: number;
};

/** Picks the day the charts show. Each route and day has its own prerendered page. */
export default function Week({ data, selected, route, directionId }: WeekProps) {
  const router = useRouter();
  const [open, setOpen] = useState(false);
  const [isPending, startTransition] = useTransition();
  // Shows the picked date right away, while its page loads.
  const [shownDate, setShownDate] = useOptimistic(selected);

  const select = (date: Date) => {
    setOpen(false);
    const serviceDate = fromLocalDate(date);
    startTransition(() => {
      setShownDate(serviceDate);
      // scroll: false keeps the charts where they are; the toolbar would otherwise scroll out
      // of view, since Next.js jumps to the top of the page on every navigation by default.
      router.push(pagePath(route, directionId, serviceDate), { scroll: false });
    });
  };

  return (
    <Popover open={open} onOpenChange={setOpen}>
      <PopoverTrigger asChild>
        <Button
          className="h-auto gap-2.5 rounded-full px-5 py-3 text-xs font-semibold uppercase hover:bg-ink/85"
          aria-busy={isPending}
          aria-label={`${formatServiceDate(shownDate)}, change the day`}
        >
          <CalendarDaysIcon className="size-3.5 opacity-70" aria-hidden />
          <span className={isPending ? "opacity-60" : undefined}>{formatServiceDate(shownDate)}</span>
          <ChevronDownIcon className="size-3.5 opacity-70" aria-hidden />
        </Button>
      </PopoverTrigger>
      <PopoverContent align="center" className="w-auto rounded-xl p-2">
        {/* Rendered only while open, in the browser: it reads today's date. */}
        <DayCalendar data={data} selected={shownDate} onSelect={select} />
      </PopoverContent>
    </Popover>
  );
}

function DayCalendar({
  data,
  selected,
  onSelect,
}: {
  data: string[];
  selected: string;
  onSelect: (date: Date) => void;
}) {
  // Only the last three months can be picked, up to yesterday (in the visitor's time zone):
  // there is no data for today yet. Of those days, only the ones in the data.
  const now = new Date();
  const yesterday = fromLocalDate(new Date(now.getFullYear(), now.getMonth(), now.getDate() - 1));
  const earliest = fromLocalDate(new Date(now.getFullYear(), now.getMonth() - 3, now.getDate()));
  // YYYYMMDD sorts and compares as text.
  const inWindow = data.filter((d) => d >= earliest && d <= yesterday).toSorted();
  const available = new Set(inWindow);

  if (inWindow.length === 0) {
    return (
      <p className="max-w-56 p-3 text-sm leading-relaxed text-muted-ink">
        No days in the last three months have data for this line yet.
      </p>
    );
  }

  const [first, last] = [inWindow[0], inWindow[inWindow.length - 1]];
  return (
    <Calendar
      mode="single"
      required
      selected={toLocalDate(selected)}
      onSelect={onSelect}
      // Opens on the day shown, or on the latest day with data if that one is out of range.
      defaultMonth={toLocalDate(available.has(selected) ? selected : last)}
      startMonth={toLocalDate(first)}
      endMonth={toLocalDate(last)}
      disabled={(date) => !available.has(fromLocalDate(date))}
      // "Monday, November 30, 2026" rather than the default "…November 30th…": a day's name has
      // to contain the number it shows ("30"), so voice control can pick it (WCAG 2.5.3).
      labels={{
        labelDayButton: (date, modifiers) =>
          formatServiceDate(fromLocalDate(date)) +
          (modifiers.selected ? ", shown" : "") +
          (modifiers.disabled ? ", no data" : ""),
      }}
      className="[--cell-size:--spacing(9)]"
    />
  );
}
