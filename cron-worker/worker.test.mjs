import test from 'node:test';
import assert from 'node:assert/strict';
import { tick } from './worker.mjs';
const now = Date.parse('2026-12-25T02:24:00Z');
const env = { GITHUB_DISPATCH_TOKEN: 'test-not-a-real-token' };
const run = (opts = {}) => ({ id: 123, head_branch: 'master', status: 'completed', conclusion: 'success', run_started_at: new Date(now - 5*60_000).toISOString(), ...opts });
function mock(runs, dispatch = new Response('{"workflow_run_id":456}',{status:200})) {
  const calls = [];
  const fetcher = async (url, init) => {
    calls.push({url,init});
    assert.equal(new URL(url).origin,'https://api.github.com');
    assert.equal(init.redirect,'error');
    assert.equal(init.headers.authorization,'Bearer test-not-a-real-token');
    return url.endsWith('/dispatches') ? dispatch : new Response(JSON.stringify({total_count:runs.length,workflow_runs:runs}),{status:200});
  };
  return {calls,fetcher};
}
test('dispatches when previous success is older than four minutes', async () => {
  const m=mock([run()]);
  assert.deepEqual(await tick(env,now,{now,fetcher:m.fetcher}),{kind:'dispatched',runId:456});
  assert.equal(m.calls.length,2);assert.equal(m.calls[1].init.method,'POST');
  assert.deepEqual(JSON.parse(m.calls[1].init.body),{ref:'master'});
});
test('skips recently successful native run', async () => {
  const m=mock([run({run_started_at:new Date(now-2*60_000).toISOString()})]);
  assert.equal((await tick(env,now,{now,fetcher:m.fetcher})).kind,'skipped_recent_success');
  assert.equal(m.calls.length,1);
});
for(const status of ['pending','queued','in_progress','waiting','requested'])test('skips '+status,async()=>{
  const m=mock([run({status,conclusion:null})]);
  assert.equal((await tick(env,now,{now,fetcher:m.fetcher})).kind,'skipped_active');
  assert.equal(m.calls.length,1);
});
test('dispatches after a failed monitor',async()=>{
  const m=mock([run({conclusion:'failure',run_started_at:new Date(now-60_000).toISOString()})]);
  assert.equal((await tick(env,now,{now,fetcher:m.fetcher})).kind,'dispatched');
});
test('no calls without secret or if cron event is too old',async()=>{
  const m=mock([]);
  await assert.rejects(tick({},now,{now,fetcher:m.fetcher}),/Missing/);
  assert.equal((await tick(env,now-6*60_000,{now,fetcher:m.fetcher})).kind,'skipped_stale_event');
  assert.equal(m.calls.length,0);
});
test('fails closed on bad listing',async()=>{
  let count=0;
  await assert.rejects(tick(env,now,{now,fetcher:async()=>{count++;return new Response('{}',{status:403})}}),/listing failed/);
  assert.equal(count,1);
});
test('does not retry rejected or ambiguous dispatch',async()=>{
  const m=mock([],new Response('error',{status:503}));
  await assert.rejects(tick(env,now,{now,fetcher:m.fetcher}),/dispatch failed/);
  assert.equal(m.calls.length,2);
});
test('supports 204 compatibility without claiming run ID',async()=>{
  const m=mock([],new Response(null,{status:204}));
  assert.deepEqual(await tick(env,now,{now,fetcher:m.fetcher}),{kind:'dispatched_no_id'});
});
test('invalid dates fail closed',async()=>{
  const m=mock([run({run_started_at:'bad'})]);
  await assert.rejects(tick(env,now,{now,fetcher:m.fetcher}),/timestamp/);
  assert.equal(m.calls.length,1);
});
