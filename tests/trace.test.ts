import { cp, mkdtemp, readFile, rename, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { DatabaseSync } from 'node:sqlite';
import { afterEach, beforeEach, expect, test } from 'vitest';
import { withIndex } from '../src/card-index.js';
import { checkCards } from '../src/cards.js';
import { searchCards } from '../src/search.js';
import { trace } from '../src/trace.js';
import { createLibrary } from '../src/library.js';

let root: string;
const slug = 'coastal-data-engineer';
const project = 'cards/proj-tidal.md';
const variant = `variants/${slug}/content.yaml`;
const raw = 'raw/papers/tidal-notes.pdf';
const read = (file: string) => readFile(join(root, file), 'utf8');
const write = (file: string, body: string) => writeFile(join(root, file), body);

beforeEach(async () => {
  root = await mkdtemp(join(tmpdir(), 'folio-trace-'));
  await cp(new URL('../fixtures/sample-vault/', import.meta.url), root, { recursive: true });
});
afterEach(async () => { await rm(root, { recursive: true, force: true }); });

test('joins stable document paths and facts, without treating old card/source references as claims', async () => {
  const report = await trace(root, slug);
  expect(report.review).toEqual([]);
  expect(report.claims).toMatchObject([{ subject: 'project', evidence: [{ source: raw, page: 1 }] }]);
  expect(report.documents).toEqual([{ slug, path: 'projects/tidal/scenarios', card: 'proj-tidal',
    claim: 'replay-cases', subject: 'project', issues: [] }]);
  expect((await trace(root, 'estuary-research-cv')).documents).toEqual([]);
  expect((await trace(root)).review).toEqual([{ location: 'proj-tidal/case-design', reason: 'pending' }]);
  await write(variant, (await read(variant)).replace(/ +fingerprint: \w+/, ''));
  expect((await trace(root, slug)).documents[0].issues).toEqual(['not_reviewed']);
  await expect(trace(root, '../outside')).rejects.toThrow('Unknown variant');
});

test('changing attribution, claim or evidence flags affected documents without rewriting text or layout', async () => {
  const layout = `variants/${slug}/layout.yaml`;
  const before = await Promise.all([read(variant), read(layout)]);
  const original = await read(project);
  await write(project, original.replace('subject: project', 'subject: team').replace('packet loss', 'packet loss only'));
  const changed = await trace(root, slug);
  expect(changed.documents[0].issues).toEqual(['subject_changed', 'source_changed']);
  expect(changed.claims[0].subject).toBe('team');
  await write(project, original);
  const bytes = await readFile(join(root, raw));
  await writeFile(join(root, raw), Buffer.concat([bytes, Buffer.from('\n% new revision\n')]));
  expect((await trace(root, slug)).documents[0].issues).toEqual(['source_changed']);
  await rm(join(root, raw));
  expect((await trace(root, slug)).documents[0].issues).toEqual(['invalid_evidence: ' + raw]);
  expect(await Promise.all([read(variant), read(layout)])).toEqual(before);
});

test('reads expiry and declared conflicts; never infer credit or conflict from text', async () => {
  await write(project, (await read(project)).replace('verification: source_supported',
    'verification: source_supported\n    valid_until: "2000-01-01"').replace('relationships:', `relationships:
  - { kind: conflicts_with, claim: case-design, target: proj-tidal, target_claim: replay-cases }`));
  expect((await trace(root, slug)).documents[0].issues).toEqual(['expired', 'explicit_conflict', 'source_changed']);
  expect((await searchCards(root, { subject: 'project' })).results).toMatchObject([{ expired: true, explicit_conflict: true }]);
  expect((await checkCards(root)).review).toContain('proj-tidal.md#replay-cases: expired on 2000-01-01');
  await write(project, (await read(project)).replace('2000-01-01', '2000-02-30'));
  await expect(trace(root)).rejects.toThrow('valid_until');
});

test('requires typed project/publication, skill/experience, and personal/team links; no inferred promotion', async () => {
  await write('cards/skill.md', `---
id: skill
type: skill_group
relationships:
  - {kind: practiced_in, target: exp-marshline}
---
# Reviewing telemetry`);
  await write(project, (await read(project)).replace('relationships:', `relationships:
  - {kind: contributed_to, claim: case-design, target: proj-tidal, target_claim: team-output}`)
    .replace('claims:', `claims:
  - {id: team-output, subject: team, text: The team ran the replay., verification: user_confirmed}`));
  const report = await trace(root);
  expect(report.relationships.map(r => r.kind)).toEqual(['contributed_to', 'publication', 'practiced_in']);
  expect(report.review).toEqual([{ location: 'proj-tidal/case-design', reason: 'pending' }]);
  await write(project, (await read(project)).replace('subject: team', 'subject: project'));
  expect((await trace(root)).review.map(r => r.reason)).toContain('invalid_contribution');
  await rename(join(root, project), join(root, 'cards/renamed.md'));
  expect((await trace(root, slug)).documents[0].issues).toEqual([]);
  await rm(join(root, 'cards/pub-tidal-notes.md'));
  expect((await trace(root)).review.map(r => r.reason)).toContain('missing_target');
  await rm(join(root, 'cards/renamed.md'));
  expect((await trace(root, slug)).documents[0].issues).toEqual(['missing_claim']);
  expect((await trace(root)).relationships).toHaveLength(1);
});

test('updates and rebuilds old indexes without losing links; refuses unknown future versions', async () => {
  const expected = await trace(root);
  const path = join(root, '.folio/search-v1.sqlite');
  const db = new DatabaseSync(path);
  db.exec('DROP TABLE relationships; DROP TABLE claim_metadata; PRAGMA user_version=0');
  db.close();
  expect(await trace(root)).toEqual(expected);
  await withIndex(root, true, () => null);
  expect(await trace(root)).toEqual(expected);
  const future = new DatabaseSync(path);
  future.exec('PRAGMA user_version=9');
  future.close();
  await expect(trace(root)).rejects.toThrow('Newer');
  await expect(withIndex(root, true, () => null)).rejects.toThrow('Newer');
});

test('preserves source links in a reviewed Library update, trace sees only the modified fact', async () => {
  const library = createLibrary(root);
  expect((await library.list()).uses).toEqual([{ card: 'proj-tidal', claim: 'replay-cases', slug }]);
  const row = (await library.list()).cards.find(row => row.card?.id === 'proj-tidal')!;
  await library.save({ action: 'claim', file: row.file, revision: row.revision, id: 'case-design',
    text: 'I designed case B.', subject: 'self', verification: 'pending' });
  expect((await trace(root)).relationships).toMatchObject([{ target: 'pub-tidal-notes' }]);
  expect((await trace(root, slug)).review).toEqual([]);
  await write(variant, (await read(variant)).replace('claim: replay-cases', 'claim: case-design'));
  expect((await trace(root, slug)).documents[0].issues).toEqual(['pending', 'subject_changed', 'source_changed']);
});
