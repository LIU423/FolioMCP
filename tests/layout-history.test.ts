import { cp, mkdtemp, readFile, rm, writeFile } from 'node:fs/promises';
import { join } from 'node:path';
import { tmpdir } from 'node:os';
import { afterEach, beforeEach, expect, test, vi } from 'vitest';
import { createStudio, type Studio } from '../src/studio.js';
import { layoutStamp } from '../src/workspace.js';

// Keep unit tests independent of installed fonts and a Typst binary. The
// browser smoke separately runs the complete compiler and export workflow.
vi.mock('../src/typst.js', async importOriginal => {
  const original = await importOriginal<typeof import('../src/typst.js')>();
  return { ...original, compilePreview: async (root: string, slug: string) => {
    const data = await original.readVariant(root, slug);
    if (data.layout.margin_mm === 22) throw new Error('simulated compile failure');
    return { ...data, pages: ['<svg/>'] };
  } };
});

let root: string, studio: Studio;
const slug = 'coastal-data-engineer', other = 'estuary-research-cv';
const owner = 'tab-one';
const version = (name = slug) => layoutStamp(root, name);
const layout = () => join(root, 'variants', slug, 'layout.yaml');
beforeEach(async () => {
  root = await mkdtemp(join(tmpdir(), 'folio-history-'));
  await cp('fixtures/sample-vault/variants', join(root, 'variants'), { recursive: true });
  studio = createStudio(root);
  await studio.ready;
});
afterEach(async () => {
  await studio.close();
  await rm(root, { recursive: true, force: true });
});

test('history restores full layout without replacing content and clears redo after a divergent edit', async () => {
  const text = join(root, 'variants', slug, 'content.yaml');
  const initial = await studio.bundle(slug);
  const content = await readFile(text, 'utf8') + '\n# External change\n';
  await studio.patch(slug, { theme: { style: 'modern' }, visibility: { education: false },
    order: { sections: ['education'] } }, { owner, base: initial.stamp });
  await writeFile(text, content);
  await studio.patch(other, { margin_mm: 17 }, { owner, base: await version(other) });
  expect((await studio.bundle(slug)).history).toMatchObject({ undo: true, redo: false });
  const restored = await studio.patch(slug, {}, { owner, base: await version(), move: 'undo' });
  expect(restored).toEqual(initial.preview?.layout);
  expect((await studio.bundle(other)).preview?.layout.margin_mm).toBe(17);
  expect(await readFile(text, 'utf8')).toBe(content);
  const redone = await studio.patch(slug, {}, { owner, base: await version(), move: 'redo' });
  expect(redone).toMatchObject({ theme: { style: 'modern' }, visibility: { education: false } });
  await studio.patch(slug, {}, { owner, base: await version(), move: 'undo' });
  await studio.patch(slug, { margin_mm: 16 }, { owner, base: await version() });
  await expect(studio.patch(slug, {}, { owner, base: await version(), move: 'redo' })).rejects.toThrow(/history/);
});

test('per-section choices merge by ID and survive a temporary single-column override', async () => {
  const one = await studio.patch(slug, { section_columns: { education: 2 } }, { owner, base: await version() });
  expect(one.section_columns).toEqual({ education: 2 });
  const two = await studio.patch(slug, { section_columns: { projects: 2 } }, { owner, base: await version() });
  expect(two.section_columns).toEqual({ education: 2, projects: 2 });
  const flat = await studio.patch(slug, { single_column: true }, { owner, base: await version() });
  expect(flat.section_columns).toEqual(two.section_columns);
  const prior = await studio.patch(slug, {}, { owner, base: await version(), move: 'undo' });
  expect(prior).toEqual(two);
  expect(() => studio.patch(slug, { section_columns: { education: 3 } })).toThrow();
  expect(() => studio.patch(slug, { section_columns: { 'section/item': 2 } })).toThrow();
});

test('another editor or external layout change cannot be silently undone', async () => {
  await studio.patch(slug, { margin_mm: 16 }, { owner, base: await version() });
  const base = await version();
  await expect(studio.patch(slug, {}, { owner: 'second', base, move: 'undo' })).rejects.toThrow(/history/);
  const changed = await readFile(layout(), 'utf8') + '# External comment\n';
  await writeFile(layout(), changed);
  await expect(studio.patch(slug, {}, { owner, base, move: 'undo' })).rejects.toThrow(/outside/);
  await expect(studio.patch(slug, { margin_mm: 12 }, { owner, base })).rejects.toThrow(/outside/);
  expect((await studio.refresh(slug)).history).toBeUndefined();
  expect(await readFile(layout(), 'utf8')).toBe(changed);
});


test('role edits require the layout stamp, merge across scripts and support independent resets and undo', async () => {
  const contentPath = join(root, 'variants', slug, 'content.yaml');
  const original = await readFile(contentPath, 'utf8');
  const update = async (patch: unknown) => studio.patch(slug, patch, { owner, base: await version() });
  const stale = await version();
  expect(() => studio.patch(slug, { typography: { title: { size_pt: 11 } } })).toThrow(/stamp/);
  await update({ header_layout: 'split', section_band: '#eefffa', typography: {
    name: { cjk: 'Microsoft YaHei' }, subtitle: { size_pt: 11, latin_size_pt: 9.75 },
  } });
  await expect(studio.patch(slug, { typography: { title: { size_pt: 15 } } }, { owner, base: stale })).rejects.toThrow(/outside/);
  await update({ typography: { title: { latin: 'Times New Roman' }, subtitle: { cjk_size_pt: 12.5 } } });
  const next = await update({ theme: { style: 'legacy' }, typography: { bullet: { size_pt: 10 } } });
  expect(next.typography).toEqual({ title: { latin: 'Times New Roman' }, name: { cjk: 'Microsoft YaHei' },
    subtitle: { size_pt: 11, cjk_size_pt: 12.5, latin_size_pt: 9.75 }, bullet: { size_pt: 10 } });
  const reset = await update({ typography: { name: null, subtitle: { cjk_size_pt: null } } });
  expect(reset.typography?.subtitle).toEqual({ size_pt: 11, latin_size_pt: 9.75 });
  expect(reset.typography?.name).toBeUndefined();
  expect(reset.header_layout).toBe('split');
  expect(reset.section_band).toBe('#eefffa');
  expect(await studio.patch(slug, {}, { owner, base: await version(), move: 'undo' })).toEqual(next);
  expect(await readFile(contentPath, 'utf8')).toEqual(original);
  for (const typography of [{ typo: {} }, { bullet: { cjk: 'invalid font' } }, { subtitle: { size_pt: 1 } },
    { date: { latin_size_pt: 200 } }, { name: { unknown: 1 } }]) {
    await expect(update({ typography })).rejects.toThrow();
  }
  await expect(update({ section_band: 'red' })).rejects.toThrow();
  await expect(update({ header_layout: 'invalid' })).rejects.toThrow();
  const clean = await update({ typography: { name: null, subtitle: null, title: null, bullet: null } });
  expect(clean.typography).toBeUndefined();
});

test('failed compilation retains last preview; undo restores valid layout', async () => {
  const initial = await studio.bundle(slug);
  await studio.patch(slug, { margin_mm: 22 }, { owner, base: initial.stamp });
  const failure = await studio.bundle(slug);
  expect(failure.error).toMatch(/simulated/);
  expect(failure.preview).toEqual(initial.preview);
  expect(failure.history?.undo).toBe(true);
  await studio.patch(slug, {}, { owner, base: await version(), move: 'undo' });
  expect((await studio.bundle(slug)).error).toBeUndefined();
});

test('editing a stable draft field is reversible and rejects stale content or unsupported targets', async () => {
  const file = join(root, 'variants', slug, 'content.yaml');
  const original = await readFile(file, 'utf8');
  const initial = await studio.bundle(slug);
  const base = initial.stamp!;
  const text = { id: 'bullet:experience/marshline/replay', before: initial.preview!.content.sections[1].items[0].bullets[0].text,
    value: '潮汐・記錄 / **Sample** #literal', stamp: initial.draftStamp! };
  await expect(studio.patch(slug, {}, { owner, base, text: { ...text, id: 'name:' } })).rejects.toThrow(/not editable/);
  await expect(studio.patch(slug, {}, { owner, base, text: { ...text, before: 'stale' } })).rejects.toThrow(/outside/);
  await studio.patch(slug, {}, { owner, base, text });
  expect((await studio.bundle(slug)).preview?.content.sections[1].items[0].bullets[0].text).toEqual(text.value);
  await expect(studio.patch(slug, {}, { owner, base, text })).rejects.toThrow(/outside/);
  await studio.patch(slug, { typography: { bullet: { zh_hans: 'LXGW Neo XiHei Plus', zh_hant: 'Noto Sans TC',
    ja: 'Noto Sans JP', en: 'Source Sans 3' } } }, { owner, base });
  await studio.patch(slug, {}, { owner, base: await version(), move: 'undo' });
  await studio.patch(slug, {}, { owner, base: await version(), move: 'undo' });
  expect(await readFile(file, 'utf8')).toBe(original);
  await studio.patch(slug, {}, { owner, base: await version(), move: 'redo' });
  const external = (await readFile(file, 'utf8')) + '# outside edit\n';
  await writeFile(file, external);
  await expect(studio.patch(slug, {}, { owner, base: await version(), move: 'undo' })).rejects.toThrow(/outside/);
  expect(await readFile(file, 'utf8')).toBe(external);
});

test('switching a custom template to a built-in layout requires a stamp and can be undone', async () => {
  const custom = (await readFile(layout(), 'utf8')).replace('industry-minimal', 'personal-custom');
  await writeFile(layout(), custom);
  await studio.refresh(slug);
  expect(() => studio.patch(slug, { template: 'industry-minimal' })).toThrow(/stamp/);
  const switched = await studio.patch(slug, { template: 'industry-minimal' }, { owner, base: await version() });
  expect(switched.template).toBe('industry-minimal');
  const restored = await studio.patch(slug, {}, { owner, base: await version(), move: 'undo' });
  expect(restored.template).toBe('personal-custom');
});
