import assert from 'node:assert/strict';
import { cp, mkdtemp, readFile, rm, writeFile, readdir } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';
import { Client } from '@modelcontextprotocol/sdk/client/index.js';
import { StdioClientTransport } from '@modelcontextprotocol/sdk/client/stdio.js';
import { parse, stringify } from 'yaml';
import { parseCard } from '../src/cards.js';
import { trace } from '../src/trace.js';

const root = await mkdtemp(join(tmpdir(), 'folio-facts-'));
const client = new Client({ name: 'facts-smoke', version: '1' });
const file = 'scheduler.md', card = 'scheduler', slug = 'coastal-data-engineer';
const path = join(root, 'cards', file);
const draft = join(root, 'variants', slug, 'content.yaml');
const read = () => readFile(path, 'utf8');
const claims = async () => parseCard(await read())!.claims!;
async function call(name: string, args: Record<string, unknown>, error = false) {
  const r = await client.callTool({ name, arguments: args });
  assert.equal(!!r.isError, error, JSON.stringify(r));
  if (!error) return JSON.parse((r.content as { text: string }[])[0].text);
}
const mcp = (action: string, changes: object, error = false) => call('folio_interview', { action, changes }, error);
try {
  await cp('fixtures/sample-vault', root, { recursive: true });
  const evidence = [{ source: 'raw/papers/tidal-notes.pdf', page: 1 }];
  const old = { subject: 'self', verification: 'user_confirmed', evidence };
  await writeFile(path, '---\n' + stringify({ id: card, type: 'project', claims: [
    { ...old, id: 'c03', text: 'Independently implemented scheduler' },
    { ...old, id: 'c04', text: 'Reviewed rollout' },
  ] }) + '---\n# Scheduler\n');
  const fingerprint = (await trace(root)).claims.find(c => c.card === card && c.claim === 'c03')!.fingerprint;
  assert.ok(fingerprint);
  const content = parse(await readFile(draft, 'utf8'));
  content.sections[1].items[0].bullets[0].fact_refs = [{ card, claim: 'c03', subject: 'self', fingerprint }];
  await writeFile(draft, stringify(content));
  const frozen = await readFile(draft);
  await client.connect(new StdioClientTransport({
    command: process.execPath,
    args: process.argv.includes('--built') ? [resolve('dist/index.js'), 'serve', root]
      : ['--import', 'tsx', resolve('src/server.ts'), root],
  }));
  const url = new URL((await call('folio_render', { slug })).preview_url);
  async function library(action: string, changes: object) {
    const res = await fetch(url.origin + '/api/library/facts', {
      method: 'POST', headers: { authorization: 'Bearer ' + new URLSearchParams(url.hash.slice(1)).get('token') },
      body: JSON.stringify({ action, changes }),
    });
    const value = await res.json();
    assert.ok(res.ok, JSON.stringify(value));
    return value;
  }
  const self = { action: 'add', source: 'user', confirmed: true, actor: 'self',
    basis: 'Explicit account at topic close', independent: true, sensitive: false };
  const select = { ...self, key: 'select', text: 'Selected priority scheduling' };
  const test = { ...self, key: 'test', text: 'Checked urgent work ran before earlier normal tasks' };
  const deny = { ...self, key: 'deny', action: 'deny', actor: 'ai', target: 'c03', text: 'AI implemented all code' };
  const items = [
    select, test, deny, { ...self, key: 'metric', actor: 'colleague', text: 'Measured 40% improvement' },
    { ...self, key: 'feature', source: 'code', text: 'Implemented queue' },
    { ...self, key: 'private', sensitive: true, text: 'Sensitive detail' },
    { ...self, key: 'linked', independent: false, text: 'Related to disputed code' },
    { ...self, key: 'ai', actor: 'ai', text: 'Wrote scheduler' },
    { ...self, key: 'guess', confirmed: false, text: 'Assumed ownership' },
  ];
  const topic = { file, card, topic: 'priority', items };
  const before = await read();
  const first = await mcp('propose', { ...topic, items: [{ ...select, text: 'Superseded idea' }] });
  assert.equal(first.trackedReferencesChecked, false);
  const input = { ...topic, inspectReferences: true };
  const diff = await mcp('propose', input);
  assert.deepEqual(diff, await library('propose', input));
  assert.deepEqual(diff.results[2].references, [{ slug, path: 'experience/marshline/replay' }]);
  const grant = { closed: true, writeCard: card, revision: diff.revision, autoAdd: true };
  for (const invalid of [{}, { ...grant, closed: false }, { ...grant, writeCard: 'other' }, { ...grant, consent: true }])
    await mcp('apply', { ...input, ...invalid }, true);
  await mcp('propose', { ...input, items: [select, select] }, true);
  await mcp('propose', { ...input, card: 'other' }, true);
  assert.equal(await read(), before);
  const save = { ...input, ...grant };
  const statuses = (r: { results: { status: string }[] }) => r.results.map(i => i.status);
  assert.deepEqual(statuses(await library('apply', save)), [
    'written', 'written', 'review', 'pending', 'pending', 'review', 'review', 'pending', 'pending',
  ]);
  const added = await read();
  assert.equal((await claims()).length, 4);
  assert.ok(added.includes(test.text) && added.includes(select.text));
  assert.doesNotMatch(added, /Superseded|Sensitive|40%|AI implemented/);
  assert.deepEqual(statuses(await mcp('apply', save)).slice(0, 3), ['unchanged', 'unchanged', 'stale']);
  assert.equal(await read(), added);
  const duplicate = { ...select, key: 'another', text: '  SELECTED   priority scheduling' };
  const check = await mcp('propose', { ...topic, items: [duplicate, { ...deny, target: 'missing' }] });
  assert.deepEqual(statuses(check), ['unchanged', 'pending']);
  assert.equal(check.results[0].existing, diff.results[0].id);
  const review = await library('propose', input);
  const current = { ...save, autoAdd: false, revision: review.revision };
  await mcp('apply', { ...current, approved: [diff.results[2].approval] });
  assert.equal(await read(), added);
  const accept = { ...current, approved: [review.results[2].approval] };
  assert.equal((await mcp('apply', accept)).results[2].status, 'written');
  const rejected = (await claims())[0];
  assert.equal(rejected.id, 'c03');
  assert.equal(rejected.verification, 'rejected');
  assert.deepEqual(rejected.evidence, evidence);
  const stale = { ...current, approved: [review.results[2].approval], items: [{ ...deny, text: 'Overwrite' }] };
  assert.deepEqual(statuses(await library('apply', stale)), ['stale']);
  const refine = { ...self, action: 'refine', key: 'scope', target: 'c04', text: 'Reviewed rollout criteria' };
  const conflict = { ...refine, key: 'dispute', action: 'conflict', text: 'Team disputes review', source: 'other' };
  const overlap = await mcp('propose', { ...topic, items: [refine, conflict] });
  assert.deepEqual(statuses(overlap), ['review', 'review']);
  for (const item of [refine, conflict]) {
    const request = { ...topic, items: [item] };
    const proposal = await mcp('propose', request);
    const apply = { ...request, ...grant, revision: proposal.revision, approved: [proposal.results[0].approval] };
    assert.deepEqual(statuses(await library('apply', { ...apply, items: [{ ...item, text: 'Changed' }] })), ['review']);
    assert.deepEqual(statuses(await library('apply', apply)), ['written']);
    assert.deepEqual(statuses(await mcp('apply', apply)), ['unchanged']);
    const fact = (await claims())[1];
    assert.equal(fact.id, 'c04');
    assert.equal(fact.text, refine.text);
    assert.deepEqual(fact.evidence, evidence);
    assert.equal(fact.verification, item === refine ? 'user_confirmed' : 'conflicting');
    assert.equal(fact.interview_history!.at(-1)!.statement, item.text);
  }
  const all = await claims();
  assert.equal(all[1].interview_history?.[0].previous, 'Reviewed rollout');
  assert.equal(all[1].interview_history?.[1].source, 'other');
  assert.equal(all[0].interview_history?.[0].actor, 'ai');
  assert.deepEqual(await readFile(draft), frozen);
  const issues = (await trace(root, slug)).documents.find(d => d.card === card)!.issues;
  assert.ok(issues.includes('rejected') && issues.includes('source_changed'));
  assert.ok(!(await readdir(join(root, '.folio'))).includes('interviews'));
  console.log('Synthetic scheduler: stdio + Library, permission, attribution, retry, revisions and tracked impact passed');
} finally {
  await client.close();
  await rm(root, { recursive: true, force: true });
}
