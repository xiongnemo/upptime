// Cloudflare scheduled-only backup trigger for Anzupop's Upptime repository.
// No incoming HTTP endpoint, state storage, or endpoint probes.
const ROOT = 'https://api.github.com/repos/xiongnemo/upptime/actions/workflows/uptime.yml';
const API_VERSION = '2026-03-10';
const RECENT_MS = 4 * 60_000;
const MAX_LATE_MS = 5 * 60_000;
const PAGE_SIZE = 20;
function result(kind, detail = {}) { return { kind, ...detail }; }
function checkTime(value) {
  const ms = Date.parse(value);
  if (!Number.isFinite(ms)) throw Error('Invalid GitHub run timestamp');
  return ms;
}
export async function tick(env, scheduledTime, { now = Date.now(), fetcher = fetch } = {}) {
  if (!Number.isFinite(scheduledTime) || now - scheduledTime > MAX_LATE_MS || scheduledTime > now + 60_000)
    return result('skipped_stale_event');
  if (typeof env.GITHUB_DISPATCH_TOKEN !== 'string' || !env.GITHUB_DISPATCH_TOKEN.trim())
    throw Error('Missing GITHUB_DISPATCH_TOKEN');
  const headers = {
    accept: 'application/vnd.github+json',
    authorization: 'Bearer ' + env.GITHUB_DISPATCH_TOKEN,
    'x-github-api-version': API_VERSION,
    'user-agent': 'anzupop-upptime-cron',
  };
  const request = (path, extra = {}) => fetcher(ROOT + path, {
    headers, redirect: 'error', signal: AbortSignal.timeout(12_000), ...extra,
  });
  // A single list request covers native, manual and backup triggers.
  const list = await request('/runs?branch=master&per_page=' + PAGE_SIZE);
  if (!list.ok) throw Error('GitHub run listing failed (HTTP ' + list.status + ')');
  const data = await list.json();
  if (!Array.isArray(data.workflow_runs) || !Number.isInteger(data.total_count) ||
      data.total_count < data.workflow_runs.length)
    throw Error('Invalid GitHub run listing');
  for (const r of data.workflow_runs) {
    if (r.head_branch !== 'master' || !Number.isSafeInteger(r.id) || typeof r.status !== 'string')
      throw Error('Invalid GitHub run record');
    if (r.status !== 'completed') return result('skipped_active', { runId: r.id, status: r.status });
  }
  // If the native schedule just succeeded, do not enqueue duplicate work.
  for (const r of data.workflow_runs) {
    if (r.conclusion !== 'success') continue;
    const age = now - checkTime(r.run_started_at);
    if (age < -60_000) throw Error('GitHub run timestamp is in the future');
    if (age < RECENT_MS) return result('skipped_recent_success', { runId: r.id });
  }
  // If the response is ambiguous, don't retry POST this tick: a run could have
  // been created already. Next cron invocation will inspect the list again.
  const dispatched = await request('/dispatches', {
    method: 'POST',
    headers: { ...headers, 'content-type': 'application/json' },
    body: JSON.stringify({ ref: 'master' }),
  });
  if (dispatched.status === 200) {
    const payload = await dispatched.json();
    if (!Number.isSafeInteger(payload.workflow_run_id)) throw Error('Dispatch accepted but run ID unavailable');
    return result('dispatched', { runId: payload.workflow_run_id });
  }
  // Support the older API response safely without inventing a run ID.
  if (dispatched.status === 204) return result('dispatched_no_id');
  throw Error('GitHub dispatch failed (HTTP ' + dispatched.status + ')');
}
export default {
  async scheduled(controller, env) {
    // Do not let a retry enqueue another run after an ambiguous dispatch.
    controller.noRetry?.();
    const outcome = await tick(env, controller.scheduledTime);
    console.log(JSON.stringify(outcome));
  },
};
