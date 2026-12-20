"use client";

import { useOptimistic, useTransition } from "react";
import { useRouter } from "next/navigation";
import { ArrowLeftRightIcon } from "lucide-react";

import { Button } from "@/components/ui/button";
import { pagePath } from "@/lib/lines";
import type { Line } from "@/lib/types";

type DirectionToggleProps = {
  /** The route the charts show. */
  route: Line["routes"][number];
  /** The direction the charts show. */
  directionId: number;
  /** The service date (YYYYMMDD) the charts show. */
  date: string;
};

/** Flips the journey the charts show to run the other way, on the same day. */
export default function DirectionToggle({ route, directionId, date }: DirectionToggleProps) {
  const router = useRouter();
  const [isPending, startTransition] = useTransition();
  // Shows the new direction right away, while its page loads.
  const [shown, setShown] = useOptimistic(directionId);
  const other = shown === 0 ? 1 : 0;

  const flip = () =>
    startTransition(() => {
      setShown(other);
      // scroll: false keeps the charts where they are; the toolbar would otherwise scroll out
      // of view, since Next.js jumps to the top of the page on every navigation by default.
      router.push(pagePath(route, other, date), { scroll: false });
    });

  return (
    <Button
      onClick={flip}
      aria-busy={isPending}
      // Starts with the words on the button, so voice control ("click Southbound") finds it (WCAG 2.5.3).
      aria-label={`${route.directions[shown]}bound: reverse to show ${route.directions[other].toLowerCase()}bound trains`}
      className="h-auto gap-2.5 rounded-full border-0 bg-wash px-5 py-3 text-xs font-semibold text-ink uppercase backdrop-blur-md hover:bg-ink/12"
    >
      <ArrowLeftRightIcon className="size-3.5 opacity-70" aria-hidden />
      <span className={isPending ? "opacity-60" : undefined}>{route.directions[shown]}bound</span>
    </Button>
  );
}
