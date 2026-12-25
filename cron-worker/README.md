# Backup Upptime scheduler

This Cloudflare Worker has **no public HTTP route**. Its cron runs at UTC minutes
4, 9, …, 59, two minutes after the GitHub schedule in .upptimerc.yml.
It queries the target Uptime CI workflow, skips when that workflow is active or
has completed successfully after a start less than four minutes ago, and otherwise
dispatches exactly one workflow on master. The existing Upptime concurrency group
serializes any race with GitHub's native scheduler. There is no guarantee of
exactly-once dispatch; no database, KV, D1, R2, or Durable Objects are used.
An unavailable GitHub API fails closed; no POST retry is attempted on an ambiguous
response. A later cron invocation rechecks. The Worker does not probe endpoints.

Setup requires a separate GitHub fine-grained personal access token for
**xiongnemo/upptime only**, with repository Actions read/write (implicit Metadata
read); do not reuse Upptime's broader GH_PAT. Add the token directly as the
Worker secret GITHUB_DISPATCH_TOKEN; never commit or include it in logs.
Deploy using the pinned Wrangler package:
 
    npm ci
    npm test
    npx wrangler deploy
    npx wrangler secret put GITHUB_DISPATCH_TOKEN

To temporarily disable this scheduler, set triggers.crons to an empty array and
redeploy. A successful dispatch response is not an uptime check result: follow
the returned workflow run ID to completion. Cloudflare Cron configuration can
take time to propagate; verify at least two cron invocations. No public endpoint
is required. Native GitHub cron remains enabled as independent primary trigger.
