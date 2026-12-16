// Cloudflare Cron Trigger → Pages deploy hook for godocity-site, with a
// pre-send health check.
//
// Scheduled articles (src/lib/embargo.js) only go live when the site is
// rebuilt on or after their Publish Date. This Worker:
//   04:05 + 05:05 UTC  rebuilds just after midnight Eastern (EDT / EST), so a
//                      post dated today is on the site from ~00:10 ET;
//   08:50 UTC          rebuilds again before the newsletter builds
//                      (godoevents-newsletter-cron, 09:30 / 10:30 UTC);
//   09:10 UTC          CHECK: every market's posts.json was built today and
//                      every post dated today answers 200 with its own title.
//                      On a failure: trigger one more rebuild and alert;
//   09:22 UTC          RECHECK: still failing → alert again (the newsletter
//                      builder then refuses the unpublished lead and falls
//                      back to the next valid one; the send is never skipped).
// A build takes ~2 min. Pages coalesces overlapping deploy-hook builds.
//
// Secrets: DEPLOY_HOOK_URL (Pages → Settings → Builds → Deploy hooks, branch
// main). Optional alerts: RESEND_API_KEY + ALERT_TO (+ ALERT_FROM on a
// Resend-verified domain); without them alerts go to the Worker log only
// (observability is on). Vars: SITE_ORIGIN, MARKETS, TIME_ZONES.
// Run wrangler from this folder (the repo-root .env would override the token).

interface Env {
  DEPLOY_HOOK_URL: string;
  SITE_ORIGIN?: string;
  /** Space-separated market slugs with a posts.json, e.g. "daytona". */
  MARKETS?: string;
  /** JSON { market: IANA zone }; default America/New_York. */
  TIME_ZONES?: string;
  RESEND_API_KEY?: string;
  ALERT_TO?: string;
  ALERT_FROM?: string;
}

const CHECK_CRON = "10 9 * * *";
const RECHECK_CRON = "22 9 * * *";

const localDay = (tz: string, at = new Date()) =>
  new Intl.DateTimeFormat("en-CA", { timeZone: tz, year: "numeric", month: "2-digit", day: "2-digit" }).format(at);

async function rebuild(env: Env, why: string): Promise<void> {
  if (!/^https:\/\/api\.cloudflare\.com\/client\/v4\/pages\/webhooks\/deploy_hooks\//.test(env.DEPLOY_HOOK_URL ?? "")) {
    throw new Error("DEPLOY_HOOK_URL is missing or not a Pages deploy hook");
  }
  const res = await fetch(env.DEPLOY_HOOK_URL, { method: "POST" });
  const body = await res.text();
  if (!res.ok) throw new Error(`deploy hook ${res.status}: ${body.slice(0, 300)}`);
  console.log(`rebuild requested (${why}): ${body.slice(0, 200)}`);
}

const decode = (s: string) =>
  s.replace(/&amp;/g, "&").replace(/&#39;|&#x27;|&apos;/g, "'").replace(/&quot;/g, '"').replace(/&rsquo;|&lsquo;/g, "'").replace(/&lt;/g, "<").replace(/&gt;/g, ">");
const norm = (s: string) => decode(s).replace(/[‘’]/g, "'").replace(/\s+/g, " ").trim().toLowerCase();

/** Problems with today's scheduled articles, per market. Empty = healthy. */
export async function healthProblems(env: Env, now = new Date()): Promise<string[]> {
  const origin = (env.SITE_ORIGIN ?? "https://godocity-site.pages.dev").replace(/\/+$/, "");
  const zones = (() => { try { return JSON.parse(env.TIME_ZONES ?? "{}") as Record<string, string>; } catch { return {}; } })();
  const problems: string[] = [];
  for (const market of (env.MARKETS ?? "daytona").split(/\s+/).filter(Boolean)) {
    const tz = zones[market] ?? "America/New_York";
    const today = localDay(tz, now);
    const feedUrl = `${origin}/${market}/posts.json?check=${Date.now()}`;
    let feed: { generatedAt?: string; posts?: { url: string; title: string; pubDate: string | null }[] };
    try {
      const r = await fetch(feedUrl); // cache-busting query; no cf.cacheTtl (see CLAUDE.md workerd note)
      if (!r.ok) throw new Error(`HTTP ${r.status}`);
      feed = await r.json();
      if (!Array.isArray(feed.posts)) throw new Error("no posts array");
    } catch (err) {
      problems.push(`${market}: posts.json unreadable (${err instanceof Error ? err.message : err})`);
      continue;
    }
    const builtDay = feed.generatedAt ? localDay(tz, new Date(feed.generatedAt)) : null;
    if (builtDay !== today) problems.push(`${market}: site last built ${feed.generatedAt ?? "?"} — not rebuilt today (${today}), so today's scheduled articles aren't live`);
    for (const p of feed.posts.filter((x) => x.pubDate === today)) {
      try {
        const r = await fetch(p.url, { redirect: "follow" });
        const html = r.ok ? await r.text() : "";
        if (!r.ok) problems.push(`${market}: "${p.title}" ${p.url} → HTTP ${r.status}`);
        else if (!norm(html).includes(norm(p.title))) problems.push(`${market}: "${p.title}" ${p.url} → 200 but the page doesn't show its headline`);
      } catch (err) {
        problems.push(`${market}: "${p.title}" ${p.url} → ${err instanceof Error ? err.message : err}`);
      }
    }
  }
  return problems;
}

async function alert(env: Env, subject: string, lines: string[]): Promise<void> {
  console.error(`${subject}\n${lines.join("\n")}`);
  if (!env.RESEND_API_KEY || !env.ALERT_TO) return;
  const res = await fetch("https://api.resend.com/emails", {
    method: "POST",
    headers: { Authorization: `Bearer ${env.RESEND_API_KEY}`, "Content-Type": "application/json" },
    body: JSON.stringify({
      from: env.ALERT_FROM ?? "GoDoCity alerts <alerts@godocity.com>",
      to: env.ALERT_TO.split(/[,\s]+/).filter(Boolean),
      subject,
      text: `${lines.join("\n")}\n\nThe newsletter builder refuses an unpublished lead and falls back to the next valid one; the send still goes out.\nWorker: godocity-scheduled-rebuild`,
    }),
  });
  if (!res.ok) console.error(`alert email failed: ${res.status} ${(await res.text()).slice(0, 200)}`);
}

async function check(env: Env, recheck: boolean): Promise<void> {
  const problems = await healthProblems(env);
  if (!problems.length) {
    console.log(`pre-send check OK${recheck ? " (recheck)" : ""}`);
    return;
  }
  if (!recheck) {
    let rebuilt = "rebuild triggered";
    try {
      await rebuild(env, "pre-send check failed");
    } catch (err) {
      rebuilt = `rebuild FAILED: ${err instanceof Error ? err.message : err}`;
    }
    await alert(env, "⚠ godocity: today's scheduled articles aren't live — rebuilding", [...problems, "", rebuilt, "A recheck runs at 09:22 UTC."]);
  } else {
    await alert(env, "✖ godocity: scheduled articles still not live before the newsletter", [...problems, "", "Rebuild manually (Pages → Deployments → Retry) or check the build log."]);
  }
}

export default {
  async scheduled(event: ScheduledController, env: Env, ctx: ExecutionContext): Promise<void> {
    if (event.cron === CHECK_CRON) return ctx.waitUntil(check(env, false));
    if (event.cron === RECHECK_CRON) return ctx.waitUntil(check(env, true));
    ctx.waitUntil(rebuild(env, `cron ${event.cron}`).catch((err) => alert(env, "✖ godocity scheduled rebuild failed", [String(err)])));
  },
  // No public trigger: a GET can't start a build.
  async fetch(): Promise<Response> {
    return new Response("godocity scheduled rebuild — cron only", { status: 404 });
  },
};
