import assert from 'node:assert/strict';
import { cp, mkdtemp, readFile, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { extractText, getDocumentProxy } from 'unpdf';
import { parse, stringify } from 'yaml';
import { compilePdf, compilePreview } from '../src/typst.js';

const root = await mkdtemp(join(tmpdir(), 'folio-m5-text-'));
try {
  await cp('fixtures/sample-vault', root, { recursive: true });
  const slug = 'coastal-data-engineer';
  const file = join(root, 'variants', slug, 'content.yaml');
  const content = parse(await readFile(file, 'utf8'));
  const url = 'https://example.org/' + 'coastal-observation/'.repeat(14) + 'final-sample';
  content.sections[0].items[0].bullets.push({
    id: 'typst-special',
    text: '中文（English）、潮水。#set text(red) $price *star @handle [brackets] \\path `code` **bold claim** and unmatched **.',
  }, { id: 'long-url', text: url });
  await writeFile(file, stringify(content));
  const [preview, rendered] = await Promise.all([compilePreview(root, slug), compilePdf(root, slug)]);
  assert.equal(preview.telemetry.page_count, 1);
  assert.equal(rendered.pageCount, 1);
  const { text } = await extractText(rendered.pdf.slice(), { mergePages: true });
  assert.match(text, /中文.*English.*潮水/u);
  for (const literal of ['#set text(red)', '$price', '*star', '@handle', '[brackets]', '\\path', '`code`', 'bold claim', 'unmatched **']) {
    assert.ok(text.replace(/\s+/g, ' ').includes(literal), `Missing literal: ${literal}`);
  }
  assert.ok(!text.includes('**bold claim**'));
  assert.ok(text.replace(/[\s\u200b\u00ad]/gu, '').includes(url));
  const pdf = await getDocumentProxy(rendered.pdf.slice());
  try {
    const page = await pdf.getPage(1);
    const spans = (await page.getTextContent()).items.filter((item) => 'str' in item);
    const start = spans.find((item) => item.str.includes('https://example'));
    const end = spans.find((item) => item.str.includes('final-sample'));
    assert.ok(start && end && start.transform[5] > end.transform[5], 'The long URL must wrap across PDF lines');
  } finally {
    await pdf.loadingTask.destroy();
  }
  await writeFile(file, 'slug: ' + slug + '\nsections: [\n');
  await assert.rejects(compilePreview(root, slug), /content\.yaml:.*line \d+/s);
  console.log('Typst PDF preserved CJK, reserved characters and safe emphasis, wrapped the long URL, and reported invalid YAML with its line.');
} finally {
  await rm(root, { recursive: true, force: true });
}
