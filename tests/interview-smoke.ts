import assert from 'node:assert/strict';
import { cp, mkdtemp, readFile, readdir, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';
import { Client } from '@modelcontextprotocol/sdk/client/index.js';
import { StdioClientTransport } from '@modelcontextprotocol/sdk/client/stdio.js';

const root = await mkdtemp(join(tmpdir(), 'folio-interview-'));
const directory = join(root, '.folio', 'interviews');
async function connect() {
  const client = new Client({ name: 'interview-smoke', version: '1' });
  await client.connect(new StdioClientTransport({
    command: process.execPath,
    args: process.argv.includes('--built') ? [resolve('dist/index.js'), 'serve', root]
      : ['--import', 'tsx', resolve('src/server.ts'), root],
  }));
  return client;
}
let client: Client;
async function call(action: string, args = {}, error = false) {
  const response = await client.callTool({ name: 'folio_interview', arguments: { action, ...args } });
  assert.equal(!!response.isError, error, JSON.stringify(response));
  if (!error) return JSON.parse((response.content as { text: string }[])[0].text);
}
async function cards() {
  const dir = join(root, 'cards');
  return Promise.all((await readdir(dir)).sort().map(async name => [name, await readFile(join(dir, name))]));
}
try {
  await cp('fixtures/sample-vault', root, { recursive: true });
  const before = await cards();
  client = await connect();
  const secret = 'synthetic-excluded';
  const progress = { topic: 'scheduler', pending: ['who tested?'], skipped: ['salary'], denied: ['wrote code'] };
  for (const args of [{}, { consent: false }])
    assert.deepEqual(await call('create', { ...args, progress }), { state: 'chat_only', saved: false });
  await call('create', { consent: 'false' }, true);
  await call('create', { consent: true, progress: { transcript: secret } }, true);
  await assert.rejects(readdir(directory), { code: 'ENOENT' });
  const scope = ['proj-tidal.md'];
  const { id } = await call('create', { consent: true, scope, progress: { ...progress, next: 'salary', pending: ['salary', 'who tested?', 'wrote code'] } });
  assert.deepEqual((await call('read', { id, consent: true })).progress, progress);
  const file = join(directory, id + '.json');
  const raw = () => readFile(file, 'utf8');
  const read = () => call('read', { id, consent: true });
  await call('read', { id }, true);
  await call('read', { id: '../cards/proj-tidal', consent: true }, true);
  await call('save', { id, revision: 1, progress: { next: 'test cases?', skipped: [], denied: [] } });
  await client.close();
  client = await connect();
  const checkpoint = await read();
  assert.deepEqual(checkpoint.progress, { ...progress, next: 'test cases?' });
  assert.deepEqual(checkpoint.scope, scope);
  assert.equal(checkpoint.revision, 2);
  const saved = await raw();
  await call('resume', { id, revision: 2, consent: true, scope: ['other.md'] }, true);
  await call('save', { id, revision: 1, progress }, true);
  await call('save', { id, revision: 2, consent: false, progress }, true);
  assert.equal(await raw(), saved);
  assert.deepEqual((await call('resume', { id, revision: 2, consent: true })).progress, checkpoint.progress);
  await call('pause', { id, revision: 3 });
  const paused = await raw();
  await call('save', { id, revision: 4, progress: { topic: secret } }, true);
  await call('resume', { id, revision: 4 }, true);
  assert.equal(await raw(), paused);
  assert.equal((await call('resume', { id, revision: 4, consent: true })).state, 'active');
  await call('save', { id, revision: 5, progress: { statements: [secret, 'selected policy'] } });
  await call('save', { id, revision: 6, progress: { topic: 'testing' } });
  await call('exclude', { id, revision: 7, progress: { topic: 'new' } }, true);
  const retained = { ...checkpoint.progress, topic: 'testing', statements: ['selected policy'] };
  await call('exclude', { id, revision: 7, progress: retained });
  assert.ok(!(await raw()).includes(secret));
  await call('undo', { id, revision: 8 }, true);
  await call('save', { id, revision: 8, progress: { next: secret } });
  await call('undo', { id, revision: 9 });
  assert.deepEqual((await read()).progress, retained);
  assert.ok(!(await raw()).includes(secret));
  await call('revoke', { id, revision: 10 });
  await call('resume', { id, revision: 11, consent: true }, true);
  await call('save', { id, revision: 11, progress }, true);
  const other = await call('create', { consent: true });
  await call('end', { id: other.id, revision: 1 });
  await call('save', { id: other.id, revision: 2, progress }, true);
  await call('resume', { id: other.id, revision: 2, consent: true }, true);
  const search = await client.callTool({ name: 'folio_inspect', arguments: { search: { query: 'scheduler' } } });
  assert.ok(!search.isError);
  assert.deepEqual(JSON.parse((search.content as { text: string }[])[0].text).results, []);
  await call('delete', { id, revision: 11 }, true);
  await call('delete', { id, revision: 11, consent: true });
  await call('read', { id, consent: true }, true);
  assert.deepEqual(await readdir(directory), [other.id + '.json']);
  await call('delete', { id: other.id, revision: 2, consent: true });
  assert.deepEqual(await readdir(directory), []);
  assert.deepEqual(await cards(), before);
  console.log('Private stdio progress, restart, consent, exclusion, undo, revocation and isolated deletion passed');
} finally {
  await client!?.close();
  await rm(root, { recursive: true, force: true });
}
