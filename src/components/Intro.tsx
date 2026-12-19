/** The year of the build: reading the clock outside a cached function can't be prerendered. */
async function currentYear() {
  "use cache";
  return new Date().getFullYear().toString();
}

export default async function Intro() {
  return (
    <header className="px-6 pt-28 pb-24 sm:pt-40 sm:pb-32">
      <div className="text-center">
        <p className="kicker">The MBTA is stalling</p>
        <h1 className="display mx-auto mt-4 max-w-[13ch] text-[clamp(3rem,8vw,6rem)] text-balance">
          How long are you waiting on the Red Line, really?
        </h1>
      </div>

      <div className="mx-auto mt-20 max-w-md space-y-6 text-[15px] leading-[2] text-muted-ink sm:mt-28">
        <p>
          It’s a gloomy, typical rush hour Monday morning in {await currentYear()} and you’re taking the Red Line from
          Alewife to Kendall Square, where your office is, when all of a sudden the train enters a
          slow zone.
        </p>
        <p>
          While the train begins to decelerate between Harvard to Central Square, you begin to wonder
          if even jumping out of the train and running would be faster than the pace the train is
          even going at this rate.
        </p>
        <p>
          Many Bostonians utilize the MBTA for their daily commute to work. But over the years, there
          have been many closed routes, slow zones, and delays which have prevented the T from
          utilizing its full potential.
        </p>
        <p className="text-ink">
          Which leads me to the question:{" "}
          <em className="font-serif text-[1.35em] leading-none">
            how long are passengers actually spending waiting while the T is idling at various stops?
          </em>
        </p>
      </div>
    </header>
  );
}
