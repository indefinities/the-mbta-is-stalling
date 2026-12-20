// Rebuilds the site once a day so it shows the newest performance data. The pages are all
// prerendered (src/lib/mbta/data.ts reads the data during `next build`), so new days only appear
// with a new build. Vercel calls this on the schedule in vercel.json and sends CRON_SECRET in the
// Authorization header; the handler then calls the project's deploy hook (DEPLOY_HOOK_URL), which
// starts a production build of main.

export async function GET(request: Request) {
  const cronSecret = process.env.CRON_SECRET;
  if (!cronSecret || request.headers.get("authorization") !== `Bearer ${cronSecret}`) {
    return new Response("Unauthorized", { status: 401 });
  }

  const hook = process.env.DEPLOY_HOOK_URL;
  if (!hook) {
    console.error("DEPLOY_HOOK_URL isn't set, so the site can't rebuild itself.");
    return Response.json({ ok: false, error: "Deploy hook not configured" }, { status: 500 });
  }

  const res = await fetch(hook, { method: "POST" });
  if (!res.ok) {
    console.error(`The deploy hook answered ${res.status} ${res.statusText}.`);
    return Response.json({ ok: false, error: `Deploy hook answered ${res.status}` }, { status: 502 });
  }
  // { job: { id, state: "PENDING", createdAt } }
  const { job } = await res.json();
  return Response.json({ ok: true, job });
}
