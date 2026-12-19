import { notFound } from "next/navigation";

import Intro from "@/components/Intro";
import Visualization from "@/components/Visualization";
import { fromIsoDate, toIsoDate } from "@/lib/dates";
import { findDirection, findRoute } from "@/lib/lines";
import { getTripData } from "@/lib/mbta/data";

// "/" shows the default trip; "/green-b/east/2026-10-01" shows a route, direction and service date.

// The trip data is computed during `next build` (see src/lib/mbta/data.ts): fail the build
// rather than fetch from the MBTA API or read the performance files on each request.
export const ensureStatic = "navigation";

// Switching line, direction or date may wait for that page instead of showing a loading state
// first: every page is prerendered, so the wait is one small static download, and the charts and
// controls stay on screen meanwhile rather than flashing a fallback.
export const instant = false;

/** Prerender "/" and one page per route, direction and service date in the data. */
export async function generateStaticParams() {
  const { trips, lines } = await getTripData();
  const routes = lines.flatMap((line) => line.routes);
  return [
    { slug: [] },
    ...trips.map((t) => ({
      slug: [
        t.route_id.toLowerCase(),
        routes.find((r) => r.id === t.route_id)!.directions[t.direction_id].toLowerCase(),
        toIsoDate(t.start_date),
      ],
    })),
  ];
}

export default async function Home({ params }: PageProps<"/[[...slug]]">) {
  const { slug = [] } = await params;
  const { trips, lines } = await getTripData();

  let routeId: string | null = null;
  let directionId: number | null = null;
  let date: string | null = null;
  if (slug.length > 0) {
    // Other paths aren't prerendered (Cache Components has no dynamicParams = false): 404 them.
    if (slug.length !== 3) notFound();
    const route = findRoute(lines, slug[0]);
    routeId = route?.id ?? null;
    directionId = route ? (findDirection(route, slug[1]) ?? null) : null;
    date = fromIsoDate(slug[2]);
    const exists = trips.some(
      (t) => t.route_id === routeId && t.direction_id === directionId && t.start_date === date,
    );
    if (!exists) notFound();
  }

  return (
    <main>
      <Intro />
      <Visualization routeId={routeId} directionId={directionId} date={date} />
    </main>
  );
}
