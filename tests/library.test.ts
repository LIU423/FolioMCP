import { cp, mkdtemp, readFile, readdir, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { strToU8, zipSync } from 'fflate';
import { afterEach, beforeEach, expect, test } from 'vitest';
import { createLibrary } from '../src/library.js';
import { checkCards, parseCard } from '../src/cards.js';
import { searchCards } from '../src/search.js';

const sample = new URL('../fixtures/sample-vault/', import.meta.url);
const pdf = 'raw/papers/tidal-notes.pdf';
let root: string;
let lib: ReturnType<typeof createLibrary>;
const path = (p: string) => join(root, p);
const target = async (file = 'proj-tidal.md') => {
  const row = (await lib.list()).cards.find(c => c.file === file)!;
  return { file, revision: row.revision };
};
const form = { action: 'claim', text: 'Review this statement.', subject: 'team', verification: 'pending' };
const draft = { text: 'Synthetic note', page: 1, subject: 'organization' };

beforeEach(async () => {
  root = await mkdtemp(join(tmpdir(), 'folio-lib-'));
  await cp(sample, root, { recursive: true, filter: src => !src.includes('.folio') });
  lib = createLibrary(root);
});
afterEach(async () => { await rm(root, { recursive: true, force: true }); });

test('imports an existing PDF as a pending claim, retaining the original while deduplicating facts', async () => {
  const before = await readdir(root, { recursive: true });
  const copy = await readFile(path(pdf));
  const preview = await lib.preview('other.pdf', copy);
  expect(preview.reuse).toBe(true);
  expect(preview.source).toBe(pdf);
  expect(preview.pages[0]).toContain('Example B tests timestamp drift');
  expect(await readdir(root, { recursive: true })).toEqual(before);
  const input = { action: 'import', ...await target(), ticket: preview.ticket };
  await expect(lib.save({ ...input, claims: [{ ...draft, page: 2 }] })).rejects.toThrow(/不存在/);
  await expect(lib.save({ ...input, claims: [{ ...draft, verification: 'user_confirmed' }] })).rejects.toThrow();
  const added = await lib.save({ ...input, claims: [draft, { ...draft, text: 'Synthetic   NOTE' }] });
  expect(added.added).toBe(1);
  const updated = parseCard(await readFile(path('cards/proj-tidal.md'), 'utf8'))!;
  expect(updated.raw_refs).toEqual([pdf]);
  expect(updated.claims?.at(-1)).toMatchObject({
    subject: 'organization', verification: 'pending', evidence: [{ source: pdf, page: 1 }],
  });
  expect((await checkCards(root)).errors).toEqual([]);
  await expect(lib.save({ ...input, ...await target(), claims: [draft] })).rejects.toThrow(/失效/);
  const second = await lib.preview(pdf);
  await expect(lib.save({ ...input, ...await target(), ticket: second.ticket, claims: [draft] })).rejects.toThrow(/均已存在/);
});

test('never overwrites a changed card, stale material, or existing raw file', async () => {
  const { ticket } = await lib.preview(pdf);
  const original = await target();
  await writeFile(path(pdf), 'changed');
  await expect(lib.save({ ...original, action: 'import', ticket, claims: [draft] })).rejects.toThrow(/已变更/);
  expect(await target()).toEqual(original);
  await writeFile(path('cards/proj-tidal.md'), '# User edit\n');
  await expect(lib.save({ ...form, ...original })).rejects.toThrow();
  expect(await readFile(path('cards/proj-tidal.md'), 'utf8')).toBe('# User edit\n');
  await writeFile(path('raw/file.pdf'), 'existing');
  await expect(lib.preview('file.pdf', Buffer.from('other'))).rejects.toThrow(/同名/);
  expect(await readFile(path('raw/file.pdf'), 'utf8')).toBe('existing');
});

test('stages DOCX in memory, discards on cancel, and writes once after review', async () => {
  const doc = Buffer.from(zipSync({
    'word/document.xml': strToU8('<w:document xmlns:w="http://schemas.openxmlformats.org/wordprocessingml/2006/main"><w:body><w:p><w:r><w:t>Synthetic brief</w:t></w:r></w:p></w:body></w:document>'),
    '_rels/.rels': strToU8('<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/officeDocument" Target="word/document.xml"/></Relationships>'),
    '[Content_Types].xml': strToU8('<Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types"><Override PartName="/word/document.xml" ContentType="application/vnd.openxmlformats-officedocument.wordprocessingml.document.main+xml"/></Types>'),
  }));
  const created = await lib.save({ action: 'create', type: 'experience', title: '示例项目' });
  const input = { ...await target(created.file), action: 'import', claims: [draft] };
  const { ticket } = await lib.preview('材料.docx', doc);
  lib.discard(ticket);
  await expect(lib.save({ ...input, ticket })).rejects.toThrow(/失效/);
  expect(await readdir(path('raw'))).not.toContain('材料.docx');
  const review = await lib.preview('材料.docx', doc);
  expect(review.pages.join('')).toContain('Synthetic brief');
  await lib.save({ ...input, ticket: review.ticket });
  expect(await readFile(path('raw/材料.docx'))).toEqual(doc);
  const card = parseCard(await readFile(path('cards/' + created.file), 'utf8'));
  expect(card?.claims?.[0].evidence).toEqual([{ source: 'raw/材料.docx' }]);
});

test('preserves comments, line endings, subject and evidence; never changes an existing variant', async () => {
  const variant = path('variants/coastal-data-engineer/content.yaml');
  const snapshot = await readFile(variant);
  const file = path('cards/proj-tidal.md');
  const initial = '\uFEFF' + (await readFile(file, 'utf8')).replace('type: project', 'type: project # local comment').replace(/\r?\n/g, '\r\n');
  await writeFile(file, initial);
  const who = await target();
  const claim = { ...form, ...who, id: 'replay-cases', verification: 'user_confirmed' };
  await expect(lib.save({ ...claim, text: 'I tested it.' })).rejects.toThrow(/口吻/);
  await lib.save(claim);
  await expect(lib.save(claim)).rejects.toThrow(/已被修改/);
  const updated = await readFile(file, 'utf8');
  expect(updated).toContain('# local comment');
  expect(updated.startsWith('\uFEFF---\r\n')).toBe(true);
  expect(updated.split('---\r\n').at(-1)).toEqual(initial.split('---\r\n').at(-1));
  expect(parseCard(updated)?.claims?.[0]).toMatchObject({ id: 'replay-cases', subject: 'team', verification: 'user_confirmed',
    evidence: [{ source: pdf, page: 1 }] });
  expect((await searchCards(root, { subject: 'team', query: 'statement' })).results).toHaveLength(1);
  expect(await readFile(variant)).toEqual(snapshot);
});

test('separates blank notes and malformed inputs from structured edits; serializes concurrent changes', async () => {
  await writeFile(path('cards/legacy.md'), '# Plain note');
  await writeFile(path('cards/bad.md'), '---\nbad');
  const list = (await lib.list()).cards;
  expect(list.find(c => c.file === 'bad.md')?.issue).toBeTruthy();
  await expect(lib.save({ ...form, ...await target('legacy.md') })).rejects.toThrow();
  const input = { ...form, ...await target() };
  const requests = await Promise.allSettled([lib.save(input), lib.save(input)]);
  expect(requests.map(r => r.status)).toEqual(['fulfilled', 'rejected']);
  await expect(lib.preview('../file.pdf', Buffer.from('data'))).rejects.toThrow();
  await expect(lib.save({ ...input, file: '../note.md' })).rejects.toThrow();
  await expect(lib.save({ action: 'create', type: 'publication', title: 'Paper' })).rejects.toThrow();
});
