import { cp, mkdtemp, readdir, readFile, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { expect, test } from 'vitest';
import { stringify } from 'yaml';
import { checkCards, parseCard } from '../src/cards.js';
import { CardFrontmatterSchema, ClaimSchema, EvidenceSchema } from '../src/schema.js';
import { listCards } from '../src/workspace.js';

const sample = new URL('../fixtures/sample-vault/', import.meta.url);
const claim = { id: 'test', subject: 'team', text: 'The team wrote tests.' };
const source = 'raw/papers/tidal-notes.pdf';

test('reads legacy Markdown and old frontmatter without inventing claims', () => {
  expect(parseCard('# Old note\n---\nMore text')).toBeUndefined();
  expect(parseCard('\uFEFF---\r\nid: old\r\ntype: project\r\n---\r\n# Title'))
    .toEqual({ id: 'old', type: 'project' });
  expect(() => parseCard('---\nid: broken')).toThrow(/closing/);
  expect(() => parseCard('---\nid: a\nid: b\ntype: project\n---')).toThrow();
});

test('rejects blank IDs and keeps YAML comments out of inspection titles', async () => {
  const root = await mkdtemp(join(tmpdir(), 'folio-heading-'));
  try {
    await cp(sample, root, { recursive: true });
    await writeFile(join(root, 'cards', 'note.md'), '\uFEFF---\r\n# Internal note\r\nid: "  "\r\ntype: project\r\n---\r\n# Real title');
    expect(await listCards(root)).toContainEqual({ file: 'note.md', title: 'Real title' });
    expect((await checkCards(root)).errors).toEqual(['note.md: id: A card ID cannot be blank']);
  } finally {
    await rm(root, { recursive: true, force: true });
  }
});

test('defaults to pending and keeps attribution separate from verification', () => {
  expect(ClaimSchema.parse(claim)).toEqual({ ...claim, verification: 'pending' });
  for (const subject of ['self', 'team', 'project', 'organization']) {
    const confirmed = { ...claim, subject, verification: 'user_confirmed' };
    expect(ClaimSchema.parse(confirmed)).toEqual(confirmed);
  }
  for (const patch of [{ subject: 'unknown' }, { text: ' ' }, { id: 'one/two' }, { verification: 'verified' },
    { verification: 'source_supported' }, { verification: 'source_supported', evidence: [] }]) {
    expect(ClaimSchema.safeParse({ ...claim, ...patch }).success).toBe(false);
  }
});

test('checks claim IDs within each card, including publication cards', () => {
  const paper = { id: 'paper', type: 'publication', authors: ['A'], status: 'preprint' };
  expect(CardFrontmatterSchema.parse({ ...paper, claims: [claim] }).claims).toHaveLength(1);
  expect(CardFrontmatterSchema.safeParse({ ...paper, claims: [claim, claim] }).success).toBe(false);
});

test('allows raw document references and positive, one-based PDF pages only', () => {
  expect(EvidenceSchema.parse({ source, page: 1 })).toEqual({ source, page: 1 });
  expect(EvidenceSchema.parse({ source: 'raw/文档.docx' })).toEqual({ source: 'raw/文档.docx' });
  for (const path of ['../test.pdf', 'raw/../outside.pdf', 'raw/a/../../b.pdf', 'raw/..\\test.pdf',
    'raw/file.txt', 'C:/test.pdf', '/raw/test.pdf', 'raw/a.docx']) {
    expect(EvidenceSchema.safeParse({ source: path, page: 1 }).success).toBe(false);
  }
  for (const page of [0, -1, 1.1]) expect(EvidenceSchema.safeParse({ source, page }).success).toBe(false);
});

test('checks an isolated vault without writing it or expanding the MCP card list', async () => {
  const root = await mkdtemp(join(tmpdir(), 'folio-cards-'));
  try {
    await cp(sample, root, { recursive: true });
    const folder = join(root, 'cards');
    const project = join(folder, 'proj-tidal.md');
    const original = await readFile(project, 'utf8');
    const files = await readdir(root, { recursive: true });
    expect(await checkCards(root)).toEqual({
      files: 4, unstructured: 0, claims: 2, review: ['proj-tidal.md#case-design: pending'], errors: [],
    });
    expect(await readdir(root, { recursive: true })).toEqual(files);
    expect(await readFile(project, 'utf8')).toEqual(original);
    for (const card of await listCards(root)) expect(Object.keys(card)).toEqual(['file', 'title']);

    const extra = { id: 'proj-tidal', type: 'project', claims: [
      { ...claim, verification: 'conflicting', evidence: [{ source, page: 2 }, { source: 'raw/missing.pdf' }] },
      { ...claim, id: 'old', verification: 'outdated' },
      { ...claim, id: 'no', verification: 'rejected' },
    ] };
    await writeFile(join(folder, 'z.md'), `---\n${stringify(extra)}---\n# Test`);
    await writeFile(join(folder, 'note.md'), '# No YAML');
    await writeFile(join(folder, 'invalid.md'), '---\nid: bad\ntype: unknown\n---');
    const report = await checkCards(root);
    expect(report.unstructured).toBe(1);
    expect(report.review).toEqual(['proj-tidal.md#case-design: pending', 'z.md#test: conflicting', 'z.md#old: outdated']);
    expect(report.errors).toHaveLength(4);
    expect(report.errors.join('\n')).toMatch(/invalid.md: type:/);
    expect(report.errors.join('\n')).toContain('duplicate card ID proj-tidal');
    expect(report.errors.join('\n')).toContain('Page 2 is out of range (last page: 1)');
    expect(report.errors.join('\n')).toContain('z.md#test: raw/missing.pdf');
  } finally {
    await rm(root, { recursive: true, force: true });
  }
});
