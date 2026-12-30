import assert from 'node:assert/strict';
import { cp, mkdtemp, readFile, readdir, rm, stat, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';
import { Client } from '@modelcontextprotocol/sdk/client/index.js';
import { StdioClientTransport } from '@modelcontextprotocol/sdk/client/stdio.js';
import { strToU8, zipSync } from 'fflate';
import { getEncoding } from 'js-tiktoken';
import { extractText } from 'unpdf';
import { createFolioServer } from '../src/server.js';
import { exec, probeTypst } from '../src/typst-runtime.js';
import { readVariant } from '../src/typst.js';
import { saveLayout } from '../src/workspace.js';

const root = await mkdtemp(join(tmpdir(), 'folio-m2-'));
const industry = 'coastal-data-engineer';
const academic = 'estuary-research-cv';
const variant = (slug: string, file: string) => join(root, 'variants', slug, file);
const client = new Client({ name: 'folio-m2-smoke', version: '1.0' });
try {
  await cp('fixtures/sample-vault', root, { recursive: true });
  const runtime = await probeTypst(root);
  await client.connect(new StdioClientTransport({
    command: process.execPath,
    args: process.argv.includes('--built') ? [resolve('dist/index.js'), 'serve', root]
      : ['--import', 'tsx', resolve('src/server.ts'), root],
  }));
  const { tools } = await client.listTools();
  assert.deepEqual(tools.map(({ name }) => name).sort(),
    ['folio_export', 'folio_extract_raw', 'folio_inspect', 'folio_interview', 'folio_render']);
  const tokens = getEncoding('o200k_base').encode(JSON.stringify(tools)).length;
  assert.ok(tokens < 800);
  console.log('Five stdio MCP tools, schema tokens:', tokens);

  async function call(name: string, args: Record<string, unknown> = {}, failure = false) {
    const result = await client.callTool({ name, arguments: args });
    assert.equal(Boolean(result.isError), failure, JSON.stringify(result));
    assert.doesNotMatch(JSON.stringify(result), /<svg|data:image\/|;base64,/i);
    assert.equal(result.structuredContent, undefined);
    const content = result.content as { type: string; text: string }[];
    assert.equal(content.length, 1);
    assert.equal(content[0].type, 'text');
    return content[0].text;
  }

  const inspected = JSON.parse(await call('folio_inspect'));
  assert.ok(inspected.typst_ready && inspected.variants.includes(industry));
  assert.equal(inspected.cards.length, 4);

  const hit = await call('folio_inspect', { search: { query: 'drift', verification: 'source_supported' } });
  assert.ok(getEncoding('o200k_base').encode(hit).length < 200);
  const { results } = JSON.parse(hit);
  assert.equal(results.length, 1);
  assert.equal(results[0].subject, 'project');
  assert.equal(results[0].evidence[0].page, 1);
  assert.equal(JSON.parse(await call('folio_inspect', { search: { query: '潮汐' } })).results.length, 2);
  await call('folio_inspect', { search: { limit: 100 } }, true);
  const scoped = JSON.parse(await call('folio_inspect', { search: { cards: ['proj-tidal.md'] } }));
  assert.equal(scoped.scope, 'selected_cards_only');
  assert.equal(scoped.results.length, 2);
  assert.equal(scoped.results[0].verification, 'pending');
  assert.equal(scoped.results[1].subject, 'project');
  await call('folio_inspect', { search: { query: 'drift', cards: [] } }, true);
  await call('folio_inspect', { search: { query: 'drift', cards: ['proj-tidal.md'], semantic: true } }, true);
  console.log('Bounded claim search, scoped JD, evidence and Chinese search passed');

  const clean = JSON.parse(await call('folio_inspect', { trace: industry }));
  assert.equal(clean.references, 1);
  assert.equal(clean.alerts, 0);
  const project = join(root, 'cards', 'proj-tidal.md');
  const initial = await readFile(project, 'utf8');
  await writeFile(project, initial.replace('subject: project', 'subject: team'));
  const changed = JSON.parse(await call('folio_inspect', { trace: industry }));
  assert.deepEqual(changed.review.map((r: { reason: string }) => r.reason), ['subject_changed', 'source_changed']);
  await writeFile(project, initial);
  await call('folio_inspect', { search: { query: 'team' }, trace: industry }, true);
  console.log('Explicit variant trace detected changed facts and attribution');

  const pdfPath = 'raw/papers/tidal-notes.pdf';
  const extracted = await call('folio_extract_raw', { file_path: pdfPath, pages: '1', query: 'tidal' });
  assert.match(extracted, /tidal/i);
  const cacheDir = join(root, '.folio', 'extracted');
  const [cached] = await readdir(cacheDir);
  assert.match(cached, /^[\da-f]{64}\.json$/);
  const before = (await stat(join(cacheDir, cached))).mtimeMs;
  await call('folio_extract_raw', { file_path: pdfPath });
  assert.equal((await stat(join(cacheDir, cached))).mtimeMs, before);

  await writeFile(join(root, 'raw', 'synthetic.docx'), zipSync({
    'word/document.xml': strToU8('<w:document xmlns:w="http://schemas.openxmlformats.org/wordprocessingml/2006/main"><w:body><w:p><w:r><w:t>Synthetic marsh record</w:t></w:r></w:p></w:body></w:document>'),
    '_rels/.rels': strToU8('<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/officeDocument" Target="word/document.xml"/></Relationships>'),
    '[Content_Types].xml': strToU8('<Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types"><Override PartName="/word/document.xml" ContentType="application/vnd.openxmlformats-officedocument.wordprocessingml.document.main+xml"/></Types>'),
  }));
  assert.match(await call('folio_extract_raw', { file_path: 'raw/synthetic.docx' }), /Synthetic marsh record/);

  const updates: { slug: string; pages?: string[] }[] = [];
  const watched = await createFolioServer(root, (slug, outcome) => {
    updates.push({ slug, pages: outcome instanceof Error ? undefined : outcome.pages });
  });
  try {
    async function waitForUpdate(slug: string) {
      for (let attempt = 0; attempt < 100; attempt++) {
        const update = updates.find((entry) => entry.slug === slug && entry.pages);
        if (update) { updates.length = 0; return update.pages; }
        await new Promise((ready) => setTimeout(ready, 30));
      }
      throw new Error(`No successful watch render for ${slug}`);
    }

    const { layout } = await readVariant(root, academic);
    const layoutPath = variant(academic, 'layout.yaml');
    await assert.rejects(stat(layoutPath), { code: 'ENOENT' });
    await saveLayout(root, academic, { ...layout, font_size_pt: 11.4 });
    const first = await waitForUpdate(academic);
    assert.equal((await readVariant(root, academic)).layout.font_size_pt, 11.4);
    const cvPath = variant(academic, 'content.yaml');
    await writeFile(cvPath, (await readFile(cvPath, 'utf8')).replace('Graywater Workshop', 'Sedgewater Workshop'));
    const second = await waitForUpdate(academic);
    assert.notDeepEqual(first, second);
    console.log('First layout save and native content edit each triggered new SVG');
  } finally {
    await watched.close();
  }

  const contentPath = variant(industry, 'content.yaml');
  const old = await readFile(contentPath, 'utf8');
  await writeFile(contentPath, old.replace('title: Skills', 'title: Synthetic Skills'));
  for (const [slug, pages] of [[industry, 1], [academic, 2]] as const) {
    const rendered = JSON.parse(await call('folio_render', { slug }));
    assert.equal(rendered.page_count, pages);
    assert.equal(rendered.status, 'ok');
    const renderUi = tools.find(({ name }) => name === 'folio_render')?._meta?.ui;
    assert.deepEqual(renderUi, { resourceUri: 'ui://folio-studio/index.html' });
    assert.deepEqual(rendered.studio, {
      slug, resource_uri: 'ui://folio-studio/index.html',
      browser_fallback: { network: 'loopback', lifetime: 'server-process' },
    });
    const previewUrl = new URL(rendered.preview_url);
    assert.equal(previewUrl.hostname, '127.0.0.1');
    assert.equal(previewUrl.searchParams.get('slug'), slug);
    const archived = JSON.parse(await call('folio_export', { slug, jd_text: 'Synthetic role' }));
    assert.equal(await readFile(archived.jd, 'utf8'), 'Synthetic role');
    const extracted = await extractText(new Uint8Array(await readFile(archived.pdf)), { mergePages: true });
    assert.equal(extracted.totalPages, pages);
    if (slug === industry) assert.match(extracted.text, /Synthetic Skills/);
    await exec(runtime.bin, ['compile', '--input', 'data=data.json', ...runtime.fontArgs, archived.typ, join(root, 'recompiled.pdf')]);
    assert.equal((await extractText(new Uint8Array(await readFile(join(root, 'recompiled.pdf'))))).totalPages, pages);
  }

  // Exercise the same new job draft through both transports and the frozen PDF.
  const resume = (await readVariant(root, industry)).content;
  resume.resume = { audience: 'campus', email: true };
  resume.sections[1].items[0].url = 'https://example.org/public/work';
  await writeFile(contentPath, JSON.stringify(resume));
  const renderedJob = JSON.parse(await call('folio_render', { slug: industry }));
  assert.equal(renderedJob.organization.advisory, true);
  assert.ok(renderedJob.organization.checks.includes('review_unlinked_bullets'));
  assert.ok(!renderedJob.organization.checks.includes('review_legacy_header'));
  assert.ok(!JSON.stringify(renderedJob.organization).includes('example.org'));
  const command = process.argv.includes('--built') ? [resolve('dist/index.js')] : ['--import', 'tsx', resolve('src/index.ts')];
  const cli = await exec(process.execPath, [...command, 'render', root, industry]);
  assert.deepEqual(JSON.parse(cli.stdout).organization, renderedJob.organization);
  const job = JSON.parse(await call('folio_export', { slug: industry }));
  const frozen = JSON.parse(await readFile(join(job.typ, '..', 'data.json'), 'utf8'));
  assert.equal(frozen.profile.email, 'lin.tidemark@example.org');
  assert.ok(!('location' in frozen.profile));
  assert.deepEqual(frozen.profile.links, []);
  const output = await extractText(new Uint8Array(await readFile(job.pdf)), { mergePages: true });
  assert.equal(output.totalPages, renderedJob.page_count);
  assert.match(output.text, /lin\.tidemark@example\.org/);
  assert.doesNotMatch(output.text, /Graywater Bay|Research profile/);
  assert.match(await readFile(join(root, 'profile.yaml'), 'utf8'), /Graywater Bay/);
  console.log('Selected job profile, CLI/MCP advisory parity and frozen PDF passed');

  const archives = await readdir(join(root, 'exports'));
  await cp('fixtures/m1/industry-overflow/content.yaml', contentPath);
  const overflow = JSON.parse(await call('folio_render', { slug: industry }));
  assert.equal(overflow.status, 'overflow');
  assert.equal(overflow.page_count, 2);
  assert.equal(JSON.parse(await call('folio_export', { slug: industry }, true)).page_count, 2);
  assert.deepEqual(await readdir(join(root, 'exports')), archives);
  console.log('Industrial 1 page, academic 2 pages, frozen sources recompile, overflow 2 pages rejected');
} finally {
  await client.close();
  await rm(root, { recursive: true, force: true });
}
