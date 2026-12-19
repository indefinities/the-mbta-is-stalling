"use client";

import { createContext, use, useState, type ReactNode } from "react";

import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";

/** What the stop-by-stop chart measures: the time stood at a stop, or the time to get to it. */
export type StopMetric = "wait" | "travel";

export const stopMetricLabels: Record<StopMetric, string> = {
  wait: "Time at stops",
  travel: "Time between stops",
};

const StopMetricContext = createContext<{ metric: StopMetric; setMetric: (metric: StopMetric) => void }>({
  metric: "wait",
  setMetric: () => {},
});

/**
 * Holds what the stop-by-stop chart measures. It goes in the root layout, which stays mounted
 * from one page to the next, so picking another line, direction or day keeps the measure the
 * reader chose rather than snapping back to the time at stops.
 */
export function StopMetricProvider({ children }: { children: ReactNode }) {
  const [metric, setMetric] = useState<StopMetric>("wait");
  return <StopMetricContext value={{ metric, setMetric }}>{children}</StopMetricContext>;
}

export function useStopMetric() {
  return use(StopMetricContext);
}

/** Picks what the stop-by-stop chart measures. Unlike the other controls, it loads no page. */
export default function StopMetricSelect() {
  const { metric, setMetric } = useStopMetric();

  return (
    <Select value={metric} onValueChange={(value) => setMetric(value as StopMetric)}>
      <SelectTrigger
        aria-label="What the stop-by-stop chart shows"
        className="h-auto gap-2.5 rounded-full border-0 bg-wash px-5 py-3 text-xs font-semibold uppercase backdrop-blur-md hover:bg-ink/12 data-[size=default]:h-auto [&_svg]:text-ink/70"
      >
        {/* Given explicitly: Select would otherwise fill it in only once the browser has run. */}
        <SelectValue>{stopMetricLabels[metric]}</SelectValue>
      </SelectTrigger>
      <SelectContent position="popper" align="center" className="rounded-xl p-1">
        {(Object.keys(stopMetricLabels) as StopMetric[]).map((value) => (
          <SelectItem key={value} value={value} className="rounded-lg py-2 pl-2 text-sm">
            {stopMetricLabels[value]}
          </SelectItem>
        ))}
      </SelectContent>
    </Select>
  );
}
