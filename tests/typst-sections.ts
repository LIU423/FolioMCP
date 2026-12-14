// node --import tsx tests/typst-sections.ts (local Typst, no network)
import assert from 'node:assert/strict';
import { cp, mkdtemp, readFile, writeFile, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { extractText } from 'unpdf';
import { compilePreview, compilePdf } from '../src/typst.js';
import { readingPreset } from '../src/design.js';

const root = await mkdtemp(join(tmpdir(), 'folio-pairs-'));
const slug = 'estuary-research-cv';
const folder = join(root, 'variants', slug);
const path = join(folder, 'content.yaml');
const person = (id: string, text = 'Coastal lab') => ({
  id, title: 'Member ' + id, bullets: [{ id: 'work', text }, { id: 'email', text: id + '@example.org' }],
});
const refs = [person('Ada'), person('Ben'), person('Cam')];
const blank = { slug, mode: 'academic_cv', lang: 'en', target: { org: 'Lab', role: 'Researcher' } };
const section = (items: ReturnType<typeof person>[]) => ({ id: 'refs', title: 'References', kind: 'references', items });

async function run(items: typeof refs, overrides = {}, padding = 0) {
  const blocks = padding ? [{ id: 'work', title: 'Projects', kind: 'project',
    items: Array.from({ length: padding }, (_, i) => person('Item' + i)) }] : [];
  const content = JSON.stringify({ ...blank, sections: [...blocks, section(items)] });
  const layout = { template: 'academic-cv', theme: { style: 'journal-ruled' },
    ...readingPreset('journal-ruled', 'en'), section_columns: { refs: 2 }, ...overrides };
  await writeFile(path, content);
  await writeFile(join(folder, 'layout.yaml'), JSON.stringify(layout));
  const svg = await compilePreview(root, slug);
  const pdf = await compilePdf(root, slug);
  assert.equal(svg.pages.length, pdf.pageCount);
  assert.equal(await readFile(path, 'utf8'), content);
  assert.ok(pdf.sources.some(([name]) => name === '_sections.typ'));
  const result = await extractText(pdf.pdf.slice(), { mergePages: true });
  const text = result.text.replace(/\s+/g, '');
  assert.ok(!text.includes('\uFFFD'));
  const hits = svg.regions.filter(region => region.id.startsWith('refs/'));
  const heading = svg.headings.find(h => h.id === 'refs');
  assert.ok(heading && hits.length && heading.page === hits[0].page, 'No orphan heading');
  return { text, hits, pairs: svg.pairs, pages: pdf.pageCount };
}

try {
  await cp('fixtures/sample-vault', root, { recursive: true, filter: file => !file.includes('.folio') && !file.includes('exports') });
  const odd = await run(refs);
  assert.deepEqual(odd.pairs, ['refs']);
  assert.equal(odd.hits.length, 6);
  assert.ok(odd.hits[0].rightInset! > 50 && odd.hits[2].inset > 50);
  assert.equal(odd.hits[4].inset, odd.hits[4].rightInset);
  assert.match(odd.text, /Ada.*Ada@example\.org.*Ben.*Ben@example\.org.*Cam.*Cam@example\.org/);
  const single = await run(refs, { single_column: true });
  assert.deepEqual(single.pairs, []);
  assert.ok(single.hits.every(h => h.inset === h.rightInset));
  assert.equal(single.text, odd.text);
  const long = await run([refs[0], person('Ben', 'Several long paragraphs about field observation. '.repeat(8))]);
  assert.equal(long.pairs.length, 0);
  assert.ok(long.text.includes('Ben@example.org'));
  const reordered = await run(refs, { order: { items: { refs: ['Cam'] } }, visibility: { 'refs/Ben': false } });
  assert.deepEqual(reordered.pairs, ['refs']);
  assert.match(reordered.text, /Cam.*Ada/);
  assert.ok(!reordered.text.includes('Ben'));
  const multi = await run(refs.slice(0, 2), {}, 19);
  assert.ok(multi.pages > 1 && multi.hits.every(h => h.page === multi.pages));
  console.log('PDF and preview agree: paired targets, odd tail, ATS, long text, hidden/reordered entries and page breaks');
} finally {
  await rm(root, { recursive: true, force: true });
}
