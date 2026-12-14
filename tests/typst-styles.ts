// Run explicitly with node --import tsx tests/typst-styles.ts on a machine with CJK fonts.
import assert from 'node:assert/strict';
import { cp, mkdtemp, readFile, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { extractText, getDocumentProxy } from 'unpdf';
import { compilePdf, compilePreview, readVariant } from '../src/typst.js';
import { styles } from '../src/design.js';

const root = await mkdtemp(join(tmpdir(), 'folio-style-'));
try {
  await cp('fixtures/sample-vault', root, { recursive: true, filter: file => !file.includes('.folio') && !file.includes('exports') });
  for (const slug of ['coastal-data-engineer', 'estuary-research-cv']) {
    const { layout, content } = await readVariant(root, slug);
    const directory = join(root, 'variants', slug);
    const textPath = join(directory, 'content.yaml');
    const original = await readFile(textPath);
    const path = join(directory, 'layout.yaml');
    for (const style of styles) {
      await writeFile(path, JSON.stringify({ ...layout, theme: { style } }));
      const savedLayout = await readFile(path);
      const pdf = await compilePdf(root, slug);
      const svg = await compilePreview(root, slug);
      assert.equal(svg.pages.length, pdf.pageCount);
      assert.equal(svg.telemetry.status, 'ok');
      if (content.mode === 'industry_resume') assert.equal(pdf.pageCount, 1);
      else assert.ok(pdf.pageCount >= 2);
      const data = JSON.parse(pdf.sources.find(([name]) => name === 'data.json')![1]);
      assert.equal(data.design.style, style);
      assert.ok(pdf.sources.some(([name]) => name === '_styled.typ'));
      assert.equal(data.layout.font_size_pt, layout.font_size_pt);
      assert.deepEqual(data.layout.order, layout.order);
      const { text } = await extractText(pdf.pdf.slice(), { mergePages: true });
      assert.ok(!text.includes('\uFFFD'));
      assert.match(text, /[a-zA-Z]{4}/);
      if (content.lang === 'zh') assert.match(text, /\p{Script=Han}{2,}/u);
      // Compare actual consecutive bullet baselines. Page counts alone do not
      // detect when Typst list spacing replaces leading and makes lines touch.
      const rendered = await getDocumentProxy(pdf.pdf.slice());
      try {
        const page = await rendered.getPage(1);
        const body = await page.getTextContent();
        const bullets = body.items.flatMap(item =>
          'str' in item && item.str.trim().startsWith('•') ? [item.transform[5]] : []);
        assert.ok(bullets.length >= 2);
        const expected = (0.72 + layout.line_leading_em) * layout.font_size_pt + data.design.bullet_gap_pt;
        assert.ok(Math.abs(bullets[0] - bullets[1] - expected) < 0.2, 'First two bullets should use leading + extra gap');
        if (content.lang === 'zh' && style === 'journal') {
          // Measure both sides of the heading. Item dates may differ from
          // the main line by a fraction of a point and are not new lines.
          const lines: Array<{ y: number; text: string }> = [];
          for (let n = 1; n <= rendered.numPages; n++) {
            const { items } = await (await rendered.getPage(n)).getTextContent();
            const rows: typeof lines = [];
            for (const item of items) {
              if (!('str' in item) || !item.str.trim()) continue;
              const y = item.transform[5];
              const row = rows.find(line => Math.abs(line.y - y) < 2);
              if (row) row.text += item.str;
              else rows.push({ y, text: item.str });
            }
            lines.push(...rows.sort((a, b) => b.y - a.y));
          }
          const talks = lines.findIndex(line => line.text.includes('Talks'));
          const teaching = lines.findIndex(line => line.text.includes('Teaching'));
          assert.ok(talks > 0 && teaching > talks);
          const before = lines[talks - 1].y - lines[talks].y;
          const after = lines[teaching].y - lines[teaching + 1].y;
          const em = layout.font_size_pt;
          const wrapped = (0.72 + layout.line_leading_em) * em;
          assert.ok(before > after && before < 1.85 * wrapped, `Overlong break above Talks: ${before}`);
          // Accepted Journal spacing: below-heading leading + 1.5pt, plus the
          // 1.04em title's top edge. Check that recipe, not the previous theme.
          const journalStep = layout.line_leading_em * em + 1.5 + 0.72 * 1.04 * em;
          assert.ok(Math.abs(after - journalStep) < 0.2, `Teaching touches or drifts from its entry: ${after}`);
        }
      } finally {
        await rendered.loadingTask.destroy();
      }
      assert.deepEqual(await readFile(path), savedLayout);
      assert.deepEqual(await readFile(textPath), original);
      console.log(content.lang, style, pdf.pageCount, 'PDF/SVG pages');
    }
  }
  // Check native contact filtering and project title destinations in both renderers.
  const slug = 'coastal-data-engineer';
  const { layout, content } = await readVariant(root, slug);
  const directory = join(root, 'variants', slug);
  const homepage = 'https://example.org/lin-tidemark/research';
  const work = 'https://example.org/replay';
  content.resume = { audience: 'campus', homepages: [homepage] };
  content.sections[1].items[0].url = work;
  const citation = { title: 'Tidal Dynamics in Estuary Monitoring Systems', label: 'Working paper 12', url: homepage + '/paper' };
  content.sections[2].items[0].citation = citation;
  const projects = ['ridge', 'stream'].map(id => ({ id, title: id, url: homepage + '/' + id, bullets: [] }));
  content.sections.push({ id: 'links', kind: 'links', title: 'Examples', items: projects });
  await writeFile(join(directory, 'content.yaml'), JSON.stringify(content));
  for (const style of ['legacy', 'journal-ruled']) {
    await writeFile(join(directory, 'layout.yaml'), JSON.stringify({ ...layout, theme: { style }, section_columns: { links: 2, projects: 2 } }));
    const pdf = await compilePdf(root, slug);
    const preview = await compilePreview(root, slug);
    assert.equal(pdf.pageCount, preview.pages.length);
    assert.ok(preview.telemetry.organization?.advisory);
    assert.ok(preview.pairs.includes('links'));
    const printed = (await extractText(pdf.pdf.slice(), { mergePages: true })).text.replace(/\s+/g, ' ');
    assert.ok(printed.includes(citation.title) && printed.includes(citation.label));
    const article = content.sections[2].items[0];
    assert.ok(printed.indexOf(article.title) >= 0 && printed.indexOf(article.title) < printed.indexOf(citation.title));
    assert.ok(printed.indexOf(citation.title) < printed.indexOf(citation.label));
    assert.ok(printed.indexOf(citation.label) < printed.indexOf('The replay protocol'));
    const frozen = JSON.parse(pdf.sources.find(([file]) => file === 'data.json')![1]);
    assert.equal(frozen.layout.theme.style, style);
    assert.equal(frozen.profile.email, undefined);
    const document = await getDocumentProxy(pdf.pdf.slice());
    try {
      const annotations = await (await document.getPage(1)).getAnnotations();
      const links = new Set(annotations.map(link => link.url).filter(Boolean));
      assert.deepEqual(links, new Set([work, homepage, citation.url, ...projects.map(p => p.url)]));
    } finally {
      await document.loadingTask.destroy();
    }
    console.log(style, 'selected homepage, item link and frozen theme passed');
  }
} finally {
  await rm(root, { recursive: true, force: true });
}
