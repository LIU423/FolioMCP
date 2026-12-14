import { cp, mkdir, mkdtemp, readFile, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterEach, beforeEach, expect, test } from 'vitest';
import { documents, forkVariant } from '../src/documents.js';
import { readVariant } from '../src/typst.js';

let root: string;
const source = 'coastal-data-engineer', next = 'alternate-2';
const path = (variant: string, file: string) => join(root, 'variants', variant, file);
beforeEach(async () => {
  root = await mkdtemp(join(tmpdir(), 'folio-documents-'));
  await cp('fixtures/sample-vault/variants', join(root, 'variants'), { recursive: true });
});
afterEach(async () => { await rm(root, { recursive: true, force: true }); });

test('fork preserves hidden items, source formatting, layout bytes and links; no other files', async () => {
  const raw = (await readFile(path(source, 'content.yaml'), 'utf8'))
    .replace(/^slug: .+/m, `slug: '${source}' # original target`).replace(/\r?\n/g, '\r\n');
  await writeFile(path(source, 'content.yaml'), raw);
  await writeFile(path(source, 'private.txt'), 'do not duplicate');
  const before = await readVariant(root, source);
  expect(await forkVariant(root, source, next)).toMatchObject({ layout: 'copied', target: 'inherited' });
  expect((await readVariant(root, next))).toEqual({ ...before, content: { ...before.content, slug: next } });
  expect(await readFile(path(source, 'content.yaml'), 'utf8')).toBe(raw);
  expect(await readFile(path(next, 'content.yaml'), 'utf8')).toBe(raw.replace(`'${source}'`, JSON.stringify(next)));
  expect(await readFile(path(next, 'layout.yaml'))).toEqual(await readFile(path(source, 'layout.yaml')));
  await expect(readFile(path(next, 'private.txt'))).rejects.toMatchObject({ code: 'ENOENT' });
});

test('an existing directory and concurrent forks cannot be overwritten', async () => {
  await mkdir(join(root, 'variants', 'reserved'));
  for (const unsafe of ['reserved', source, '.', '../other', 'NUL', 'LPT1', 'bad/slug']) {
    await expect(forkVariant(root, source, unsafe)).rejects.toThrow();
  }
  const attempts = await Promise.allSettled([forkVariant(root, source, next), forkVariant(root, source, next)]);
  expect(attempts.filter(a => a.status === 'fulfilled')).toHaveLength(1);
  expect((await readVariant(root, next)).content.slug).toBe(next);
});

test('malformed sources do not create drafts and missing optional layouts stay implicit', async () => {
  await writeFile(path(source, 'layout.yaml'), 'bad: [');
  await expect(forkVariant(root, source, next)).rejects.toThrow();
  expect((await documents(root)).variants).not.toContain(next);
  const { layout } = await forkVariant(root, 'estuary-research-cv', next);
  expect(layout).toBe('default');
  await expect(readFile(path(next, 'layout.yaml'))).rejects.toMatchObject({ code: 'ENOENT' });
});

test('archive inventory distinguishes slug suffixes and flags incomplete snapshots without exposing content', async () => {
  const add = async (name: string, slug: string) => {
    const dir = join(root, 'exports', name);
    await mkdir(dir, { recursive: true });
    await writeFile(join(dir, 'data.json'), JSON.stringify({ content: { slug }, profile: 'private context' }));
    await writeFile(join(dir, 'resume.pdf'), 'synthetic PDF placeholder');
    await writeFile(join(dir, 'jd.txt'), 'private description');
  };
  await add('2026-10-01-role-2', 'role-2');
  await add('2026-10-02-role-2', 'role');
  await add('2026-10-03-role-2', 'unrelated');
  await mkdir(join(root, 'exports', '.export-work'));
  await mkdir(join(root, 'exports', '2026-10-04-incomplete'));
  const result = await documents(root);
  expect(result.archives.map(row => row.slug).sort()).toEqual(['role', 'role-2']);
  expect(result.archives.every(row => row.jd)).toBe(true);
  expect(result.review.sort()).toEqual(['2026-10-03-role-2', '2026-10-04-incomplete']);
  expect(JSON.stringify(result)).not.toContain('private');
});
