# The MBTA is stalling

How long are you waiting on the Red Line, really? A data visualization of how long MBTA subway trains sit at each stop, built with [Next.js](https://nextjs.org), [D3](https://d3js.org), [Tailwind CSS](https://tailwindcss.com) and [shadcn/ui](https://ui.shadcn.com).

## Running locally

You need Node.js 20.9 or later and [pnpm](https://pnpm.io).

```bash
pnpm install
pnpm dev
```

Then open <http://localhost:3000>.

| Command      | What it does                                   |
| ------------ | ---------------------------------------------- |
| `pnpm dev`   | Start the development server                   |
| `pnpm build` | Build for production (prerenders the page)     |
| `pnpm start` | Serve the production build                     |

## Project layout

```text
src/
  app/             Next.js App Router: root layout, page, global CSS and theme, favicon
  components/      React components: charts in viz/, the date picker in tools/
    ui/            shadcn/ui components (added with `pnpm dlx shadcn@latest add <name>`)
  lib/
    data/          History of MBTA trip updates (trip_updates.json) and the latest snapshot
    mbta/          Groups the trip updates into trips, using MBTA V3 API reference data
    format.ts      Formats durations and dates for display
    lines.ts       Finds lines and routes, and builds page paths (/blue/2024-09-29)
    types.ts       Types for the grouped trips
components.json    shadcn/ui config
```

The theme's colors and fonts are CSS variables at the top of `src/app/globals.css`; the fonts are loaded in `src/app/layout.tsx`.

On Windows, if pnpm fails with `Cannot read properties of undefined (reading 'manifest')`, run it from a path with an uppercase drive letter (`C:\...`, not `c:\...`).

## Data

The **retrieve data** GitHub Action (run it by hand from the Actions tab) downloads the latest [MBTA trip updates](https://cdn.mbta.com/realtime/TripUpdates_enhanced.json), appends them to `src/lib/data/trip_updates.json`, and commits the result.

`next build` (and `next dev`) then turns that history into trips: one per route, direction and service date, with the average wait at each stop and the average trip time (`src/lib/mbta/trips.ts`). Stop names, direction names and the order of stops along each line come from the [MBTA V3 API](https://api-v3.mbta.com/docs/swagger/index.html) (`src/lib/mbta/api.ts`). This happens while the page is prerendered, so the page stays static: neither the API nor the trip history is touched on each request, and the trip data is never sent to the browser.

Trip times are compared with the schedule from the API's `/schedules` endpoint (`src/lib/mbta/schedule.ts`). The API only serves the schedule the MBTA currently publishes, so each day in the history is compared with an upcoming date of the same kind (weekday, Saturday or Sunday) on which every route runs its full service.

Computing the trips takes about 10 seconds and 7–10 API requests: four for reference data, and one per schedule date it tries. Each schedule date is a 14 MB download. A build does this twice, once to list the dates and once to prerender the pages, so it makes about 18 requests. That's just under the API's limit of 20 requests a minute without a key. `next dev` repeats the requests after edits to the data code. If you hit the limit, requests wait for it to reset. To avoid waiting, get a free key at <https://api-v3.mbta.com> and put it in `.env.local` as `MBTA_API_KEY=...`.

Every route and date in the history gets its own prerendered page (`/blue/2024-09-29`, `/green-b/2024-10-01`), so picking a line or a date navigates to it. `/` shows the default (Blue Line, 29 September 2024). The line picker lists the lines from the API's `/lines` endpoint, with the Green Line's branches, and their colors come from there too. Each route is shown in direction 0 (e.g. Blue Line westbound, Red Line southbound).
