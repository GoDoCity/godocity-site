// Cloudflare Cron Trigger → Pages deploy hook for godocity-site.
//
// Scheduled articles (src/lib/embargo.js) only go live when the site is
// rebuilt on or after their Publish Date. This Worker rebuilds the
// production branch:
//   04:05 + 05:05 UTC  just after midnight Eastern (EDT / EST), so a post
//                      dated today is on the site from ~00:10 ET;
//   08:50 UTC          safety rebuild before the newsletter builds
//                      (godoevents-newsletter-cron, 09:30 / 10:30 UTC), in
//                      case the midnight build failed.
// A build takes ~2 min. Pages coalesces overlapping deploy-hook builds.
//
// Secret (wrangler secret put DEPLOY_HOOK_URL): the godocity-site Pages
// deploy hook for branch main (Pages → Settings → Builds → Deploy hooks).
// Run wrangler from this folder (the repo-root .env would override the token).

interface Env {
  DEPLOY_HOOK_URL: string;
}

async function rebuild(env: Env, why: string): Promise<void> {
  if (!/^https:\/\/api\.cloudflare\.com\/client\/v4\/pages\/webhooks\/deploy_hooks\//.test(env.DEPLOY_HOOK_URL ?? "")) {
    throw new Error("DEPLOY_HOOK_URL is missing or not a Pages deploy hook");
  }
  const res = await fetch(env.DEPLOY_HOOK_URL, { method: "POST" });
  const body = await res.text();
  if (!res.ok) throw new Error(`deploy hook ${res.status}: ${body.slice(0, 300)}`);
  console.log(`rebuild requested (${why}): ${body.slice(0, 200)}`);
}

export default {
  async scheduled(event: ScheduledController, env: Env, ctx: ExecutionContext): Promise<void> {
    ctx.waitUntil(rebuild(env, `cron ${event.cron}`));
  },
  // No public trigger: a GET can't start a build.
  async fetch(): Promise<Response> {
    return new Response("godocity scheduled rebuild — cron only", { status: 404 });
  },
};
