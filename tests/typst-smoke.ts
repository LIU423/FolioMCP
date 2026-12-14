import assert from 'node:assert/strict';
import { cp, mkdtemp, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { basename, join } from 'node:path';
import { extractText } from 'unpdf';
import { compilePdf, compilePreview } from '../src/typst.js';
import { probeTypst } from '../src/typst-runtime.js';

const root = await mkdtemp(join(tmpdir(), 'folio-m1-'));
try {
  // A developer may already have rendered the sample. Test a cold start,
  // never the fixture's ignored local cache or previous exports.
  await cp('fixtures/sample-vault', root, { recursive: true,
    filter: file => !['.folio', 'exports'].includes(basename(file)),
  });
  const cold = await probeTypst(root);
  assert.equal(cold.cacheHit, false);
  assert.equal(cold.snapshot.cjk_fonts_ready, true);
  const warmSamples: number[] = [];
  for (let sample = 0; sample < 20; sample++) {
    const start = performance.now();
    assert.equal((await probeTypst(root)).cacheHit, true);
    warmSamples.push(performance.now() - start);
  }
  warmSamples.sort((a, b) => a - b);
  console.log(cold.snapshot.version, 'CJK ready, warm cache', warmSamples[9].toFixed(3), 'ms median,', warmSamples[18].toFixed(3), 'ms P95');

  async function check(slug: string, count: number | undefined, status: string) {
    const preview = await compilePreview(root, slug);
    const pdf = await compilePdf(root, slug);
    assert.equal(preview.pages.length, pdf.pageCount);
    assert.equal(preview.telemetry.page_count, pdf.pageCount);
    console.log(slug, preview.telemetry, 'PDF pages', pdf.pageCount);
    if (count !== undefined) assert.equal(pdf.pageCount, count);
    else assert.ok(pdf.pageCount > 1);
    assert.equal(preview.telemetry.status, status);
    assert.ok(preview.telemetry.last_page_fill_ratio > 0 && preview.telemetry.last_page_fill_ratio <= 1);
    assert.ok(preview.pages.every((page) => page.includes('<svg')));
    const text = (await extractText(pdf.pdf, { mergePages: true })).text;
    return { text, telemetry: preview.telemetry };
  }

  const industry = 'coastal-data-engineer';
  const compact = await check(industry, 1, 'ok');
  assert.match(compact.text, /[a-zA-Z]{4}/);
  const cv = await check('estuary-research-cv', undefined, 'ok');
  assert.match(cv.text, /\p{Script=Han}{2,}/u);
  assert.match(cv.text, /[a-zA-Z]{4}/);
  await cp('fixtures/m1/industry-overflow/content.yaml', join(root, 'variants', industry, 'content.yaml'));
  const overflow = await check(industry, 2, 'overflow');
  assert.ok((overflow.telemetry.overflow_pt ?? 0) > 0);
} finally {
  await rm(root, { recursive: true, force: true });
}
