import { cp, mkdtemp, readFile, readdir, rename, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { DatabaseSync } from 'node:sqlite';
import { afterEach, beforeEach, expect, test } from 'vitest';
import { withIndex } from '../src/card-index.js';
import { searchCards } from '../src/search.js';

const sample = new URL('../fixtures/sample-vault/cards/', import.meta.url);
let root: string;
const file = (name: string) => join(root, 'cards', name);
const cache = () => join(root, '.folio', 'search-v1.sqlite');
const sync = (rebuild = false) => withIndex(root, rebuild, () => null);

test('semantic search never broadens subject or treats missing or invalid sources as proof', async () => {
  const req = { semantic: true, query: 'drift', subject: 'project' };
  await expect(searchCards(root, { semantic: true, subject: 'project' })).rejects.toThrow(/query/);
  expect((await searchCards(root, req)).results).toEqual([]); // missing PDF
  await cp(new URL('../fixtures/sample-vault/raw/', import.meta.url), join(root, 'raw'), { recursive: true });
  expect((await searchCards(root, { semantic: true, query: 'drift' })).results).toEqual([]); // pending self
  expect((await searchCards(root, req)).results).toMatchObject([{ claim_id: 'replay-cases',
    subject: 'project', match: 'lexical', evidence: [{ page: 1 }] }]);
  expect((await searchCards(root, { ...req, type: 'publication' })).results).toEqual([]);
  const path = file('proj-tidal.md');
  const original = await readFile(path, 'utf8');
  for (const changed of [
    original.replace('page: 1', 'page: 50'),
    original.replace('source_supported', 'source_supported\n    valid_until: 2001-01-01'),
    ...['rejected','pending','conflicting'].map(v => original.replace('source_supported', v)),
  ]) {
    await writeFile(path, changed);
    expect((await searchCards(root, req)).results).toEqual([]);
  }
});

test('missing, internal or corrupt model fails closed while retaining verified literal hits', async () => {
  const previous = process.env.FOLIO_GRANITE_DIR;
  const sidecar = await mkdtemp(join(tmpdir(), 'folio-test-runtime-'));
  try {
    await writeFile(join(sidecar, 'model_quint8_avx2.onnx'), 'incorrect checksum');
    await cp(new URL('../fixtures/sample-vault/raw/', import.meta.url), join(root, 'raw'), { recursive: true });
    await writeFile(file('other.md'), [
      '---', 'id: other', 'type: project', 'claims:', '  - id: one', '    subject: project',
      '    verification: source_supported', '    text: Designed a portable compass.',
      '    evidence:', '      - source: raw/papers/tidal-notes.pdf', '---', '# Second project',
    ].join('\n'));
    const req = { semantic: true, subject: 'project', query: 'drift' };
    for (const dir of ['', root, sidecar]) {
      process.env.FOLIO_GRANITE_DIR = dir;
      expect(await searchCards(root, { query: 'drift' })).not.toHaveProperty('mode');
      expect(await searchCards(root, req)).toMatchObject({
        mode: 'lexical_fallback', results: [{ id: 'proj-tidal', match: 'lexical' }],
      });
      expect((await searchCards(root, { ...req, query: 'notfound' })).results).toEqual([]);
    }
  } finally {
    if (previous === undefined) delete process.env.FOLIO_GRANITE_DIR;
    else process.env.FOLIO_GRANITE_DIR = previous;
    await rm(sidecar, { recursive: true, force: true });
  }
});

test('bounded JD lookup reads only the explicit files and keeps the persistent index untouched', async () => {
  await sync();
  const before = await readFile(cache());
  await writeFile(file('unrelated.md'), '---\nbroken private note');
  const selected = { cards: ['proj-tidal.md', 'proj-tidal.md'] };
  const hits = await searchCards(root, selected);
  expect(hits.scope).toBe('selected_cards_only');
  expect(hits.results).toMatchObject([
    { claim_id: 'case-design', subject: 'self', verification: 'pending' },
    { claim_id: 'replay-cases', subject: 'project', verification: 'source_supported' },
  ]);
  expect((await searchCards(root, { ...selected, query: '潮汐' })).results).toEqual([]);
  expect((await searchCards(root, { ...selected, query: 'drift', subject: 'self',
    verification: 'source_supported' })).results).toEqual([]);
  const missing = ['proj-tidal.md', 'absent.md'];
  for (const cards of [[], [''], missing, ['../proj-tidal.md'], Array(25).fill('proj-tidal.md')]) {
    await expect(searchCards(root, { query: 'drift', cards })).rejects.toThrow();
  }
  expect(await readFile(cache())).toEqual(before);
});

test('scoped semantic ranking accepts only specifically approved references in selected cards', async () => {
  await cp(new URL('../fixtures/sample-vault/raw/', import.meta.url), join(root, 'raw'), { recursive: true });
  const cards = ['proj-tidal.md'];
  const sources = ['raw/papers/tidal-notes.pdf'];
  const req = { query: 'drift', subject: 'project', semantic: true };
  await expect(searchCards(root, { ...req, cards })).rejects.toThrow(/approved sources/);
  await expect(searchCards(root, { ...req, sources })).rejects.toThrow(/selected cards/);
  await expect(searchCards(root, { cards, sources })).rejects.toThrow(/semantic/);
  expect((await searchCards(root, { ...req, cards, sources: ['raw/unrelated.pdf'] })).results).toEqual([]);
  expect((await searchCards(root, { ...req, cards: ['edu-estuary.md'], sources })).results).toEqual([]);
  expect(await searchCards(root, { ...req, cards, sources })).toMatchObject({
    scope: 'selected_cards_only', results: [{ id: 'proj-tidal', match: 'lexical', subject: 'project' }],
  });
  expect(await readdir(root)).not.toContain('.folio');
});

beforeEach(async () => {
  root = await mkdtemp(join(tmpdir(), 'folio-search-'));
  await cp(sample, join(root, 'cards'), { recursive: true });
});
afterEach(async () => { await rm(root, { recursive: true, force: true }); });

test('finds literal bilingual terms, short substrings and publication metadata across cards', async () => {
  expect((await searchCards(root, { query: '潮汐' })).results.map(r => r.id)).toEqual(['edu-estuary', 'proj-tidal']);
  expect((await searchCards(root, { query: '传感器' })).results).toEqual([]);
  expect((await searchCards(root, { query: '潮汐传感 ＲＥＰＬＡＹ' })).results).toMatchObject([
    { id: 'proj-tidal', kind: 'unverified_note' },
  ]);
  expect((await searchCards(root, { query: '硕', type: 'education' })).results).toHaveLength(1);
  expect((await searchCards(root, { query: 'Noor', date: '2026-08', tag: 'Coastal Sensing' })).results)
    .toMatchObject([{ id: 'pub-tidal-notes' }]);
  expect((await searchCards(root, { query: 'synthetic', tag: 'repro' })).results).toHaveLength(0);
  expect((await searchCards(root, { query: 'replay OR "never"%' })).results).toHaveLength(0);
  await expect(searchCards(root, { limit: 10 })).rejects.toThrow(/query/);
  await expect(searchCards(root, { query: 'abc', limit: 11 })).rejects.toThrow();
});

test('keeps claim subject and page pointers distinct from confirmation and card prose', async () => {
  const supported = await searchCards(root, {
    query: 'drift', type: 'project', verification: 'source_supported', tag: 'PYTHON', date: '2025',
  });
  expect(supported.results).toMatchObject([{ id: 'proj-tidal', claim_id: 'replay-cases', subject: 'project',
    verification: 'source_supported', evidence: [{ source: 'raw/papers/tidal-notes.pdf', page: 1 }] }]);
  expect((await searchCards(root, { query: 'drift', subject: 'self', verification: 'source_supported' })).results)
    .toEqual([]);
  expect((await searchCards(root, { subject: 'self' })).results)
    .toMatchObject([{ claim_id: 'case-design', verification: 'pending', evidence: [] }]);
  const project = file('proj-tidal.md');
  await writeFile(project, (await readFile(project, 'utf8')).replace('pending', 'rejected'));
  expect((await searchCards(root, { query: 'designed' })).results).toEqual([]);
  expect((await searchCards(root, { verification: 'rejected' })).results)
    .toMatchObject([{ claim_id: 'case-design', verification: 'rejected' }]);
});

test('updates additions, same-size edits, renames and deletions without reindexing unrelated cards', async () => {
  expect(await sync()).toMatchObject({ files: 4, indexed: 4, recovered: false });
  expect(await sync()).toMatchObject({ indexed: 0 });
  await writeFile(file('legacy.md'), '# Legacy\nDelta 旧');
  expect(await sync()).toMatchObject({ files: 5, indexed: 1 });
  await writeFile(file('legacy.md'), '# Legacy\nGamma 新');
  expect(await sync()).toMatchObject({ indexed: 1 });
  expect((await searchCards(root, { query: 'Delta' })).results).toEqual([]);
  await rename(file('legacy.md'), file('rename.md'));
  await rename(file('proj-tidal.md'), file('project.md'));
  expect(await sync()).toMatchObject({ files: 5, indexed: 2 });
  expect((await searchCards(root, { query: 'Gamma 新' })).results)
    .toMatchObject([{ file: 'rename.md', id: null, kind: 'unverified_note' }]);
  expect((await searchCards(root, { verification: 'source_supported' })).results)
    .toMatchObject([{ file: 'project.md', evidence: [{ page: 1 }] }]);
  await rm(file('project.md'));
  expect((await searchCards(root, { verification: 'source_supported' })).results).toEqual([]);
  expect(await sync(true)).toMatchObject({ files: 4, indexed: 4 });
  expect((await searchCards(root, { query: 'Gamma' })).results).toHaveLength(1);
});

test('rolls back on invalid sources or duplicate IDs, never serving stale results', async () => {
  await sync();
  await cp(file('proj-tidal.md'), file('copy.md'));
  await expect(searchCards(root, { query: 'drift' })).rejects.toThrow(/duplicate card ID/);
  await writeFile(file('copy.md'), '---\ninvalid');
  await expect(sync(true)).rejects.toThrow(/copy.md/);
  await rm(file('copy.md'));
  expect(await sync()).toMatchObject({ indexed: 0, files: 4 });
});

test('quarantines a corrupt cache without changing source cards or replacing foreign databases', async () => {
  const original = await readFile(file('proj-tidal.md'));
  await sync();
  await writeFile(cache(), 'this is not a database');
  expect(await searchCards(root, { query: '漂移' })).toMatchObject({
    cache_rebuilt: true, results: [{ id: 'exp-marshline' }],
  });
  const damaged = (await readdir(join(root, '.folio'))).find(name => name.includes('.damaged-'))!;
  expect(await readFile(join(root, '.folio', damaged), 'utf8')).toBe('this is not a database');
  expect(await readFile(file('proj-tidal.md'))).toEqual(original);
  await rm(cache());
  const other = new DatabaseSync(cache());
  other.exec('CREATE TABLE unrelated (data TEXT)');
  other.close();
  await expect(sync(true)).rejects.toThrow(/Unrecognized/);
  const verify = new DatabaseSync(cache(), { readOnly: true });
  try { expect(verify.prepare('SELECT data FROM unrelated').all()).toEqual([]); } finally { verify.close(); }
});

test('recovers a missing cache table and removes evidence when a claim changes', async () => {
  await sync();
  const db = new DatabaseSync(cache());
  db.exec('DROP TABLE words');
  db.close();
  expect(await searchCards(root, { query: 'tidal-notes.pdf', subject: 'project' })).toMatchObject({
    cache_rebuilt: true, results: [{ claim_id: 'replay-cases' }],
  });
  const project = file('proj-tidal.md');
  await writeFile(project, '# Replaced with a plain note');
  const counts = await withIndex(root, false, db => db.prepare('SELECT count(*) n FROM evidence').get()?.n);
  expect(counts.result).toBe(0);
  expect((await searchCards(root, { query: 'drift', subject: 'project' })).results).toEqual([]);
});

test('limits the number and UTF-8 size of hits without altering source identities', async () => {
  for (let n = 0; n < 12; n++) await writeFile(file(`note-${n}.md`), '# ' + '文'.repeat(230) + ' multilingual');
  const result = await searchCards(root, { query: 'multilingual', limit: 10 });
  expect(result.more).toBe(true);
  expect(result.next_offset).toBe(result.results.length);
  const next = await searchCards(root, { query: 'multilingual', offset: result.next_offset });
  expect(next.results.length).toBeGreaterThan(0);
  expect(next.results.some(hit => result.results.some(first => first.file === hit.file))).toBe(false);
  expect(result.results.length).toBeGreaterThan(0);
  expect(Buffer.byteLength(JSON.stringify(result))).toBeLessThan(3500);
  expect((await searchCards(root, { query: '文', limit: 1 })).results).toHaveLength(1);
});
