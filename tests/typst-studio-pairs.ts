// node --import tsx tests/typst-studio-pairs.ts (local Typst, synthetic data only).
import assert from 'node:assert/strict';
import { mkdir, mkdtemp, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { getDocumentProxy } from 'unpdf';
import { compilePdf, compilePreview } from '../src/typst.js';
import type { VariantContent, VariantLayout } from '../src/schema.js';

const root = await mkdtemp(join(tmpdir(), 'folio-studio-pairs-'));
const slug = 'pairs', folder = join(root, 'variants', slug);
const item = (id: string) => ({
  id, title: id + ' / 观测站', date: '2023–2026',
  citation: { title: 'Test data in near-shore observations', label: 'Preprint 2026', url: 'https://example.org/paper' },
  bullets: ['Analyzed synthetic sensor records in Python.', '潮汐記錄をまとめる', '为沿海测站设计质量控制流程，识别缺失、迟报与时钟异常。', 'Validated drift.']
    .map((text, i) => ({ id: 'b' + i, text })),
});
const doc: VariantContent = { slug, mode: 'industry_resume', lang: 'zh', target: { org: 'Demo', role: 'Analyst' },
  sections: [{ id: 'work', kind: 'project', title: 'Projects', items: ['East', 'West', 'Other'].map(item) }] };
const layout: VariantLayout = { template: 'industry-minimal', theme: { style: 'modern' }, font_size_pt: 10.5,
  line_leading_em: .7, margin_mm: 18, section_gap_pt: 10, section_columns: { work: 2 },
  typography: { bullet: { zh_hans: 'LXGW Neo XiHei Plus', zh_hant: 'Noto Sans TC', ja: 'Noto Sans JP', en: 'Source Sans 3' } } };
async function write() {
  await writeFile(join(folder, 'content.yaml'), JSON.stringify(doc));
  await writeFile(join(folder, 'layout.yaml'), JSON.stringify(layout));
}
try {
  await mkdir(folder, { recursive: true });
  await writeFile(join(root, 'profile.yaml'), JSON.stringify({ name: { zh: '测试' } }));
  await write();
  const prior = await compilePreview(root, slug);
  assert.equal(prior.pairs.length, 0);
  layout.section_pairing = { work: 'expanded' };
  for (const region of ['zh-Hans', 'zh-Hant', 'ja'] as const) {
    layout.cjk_region = region;
    await write();
    const [svg, pdf] = await Promise.all([compilePreview(root, slug), compilePdf(root, slug)]);
    assert.equal(svg.pages.length, pdf.pageCount);
    assert.deepEqual(svg.columnDiagnostics[0].rows.map(r => r.reason), ['paired', 'alone']);
    const left = svg.roleRegions.find(r => r.id === 'title:work/East')!;
    const right = svg.roleRegions.find(r => r.id === 'title:work/West')!;
    assert.ok(left.rightInset! > 50 && right.inset > 50 && Math.abs(left.top - right.top) < .1);
    const document = await getDocumentProxy(pdf.pdf.slice());
    try {
      const page = await document.getPage(1);
      const spans = (await page.getTextContent()).items.flatMap(it => 'str' in it ? [it] : []);
      const text = spans.map(s => s.str).join('').replace(/\s/g, '');
      assert.match(text, /East.*Validateddrift.*West.*Validateddrift.*Other/);
      assert.ok((await page.getAnnotations()).some(a => a.url === 'https://example.org/paper'));
      const [x1, x2] = ['East', 'West'].map(word => spans.find(it => it.str.includes(word))!.transform[4]);
      assert.ok(x2 - x1 > 200);
      console.log(region, svg.roleStyles.bullet.cjk, 'X:', x1, x2, 'pages:', pdf.pageCount);
    } finally { await document.loadingTask.destroy(); }
  }
  layout.single_column = true;
  await write();
  assert.deepEqual((await compilePreview(root, slug)).pairs, []);
  layout.single_column = false;
  doc.sections[0].items = Array.from({ length: 12 }, (_, i) => item('Project' + i));
  await write();
  const [svg, pdf] = await Promise.all([compilePreview(root, slug), compilePdf(root, slug)]);
  assert.ok(pdf.pageCount > 1 && svg.pages.length === pdf.pageCount && svg.pairs.length === 6);
  for (let i = 0; i < 12; i += 2) {
    const pages = new Set(svg.roleRegions.filter(r => r.node && ['work/Project' + i, 'work/Project' + (i + 1)]
      .includes(r.node.split('/').slice(0, 2).join('/'))).map(r => r.page));
    assert.equal(pages.size, 1);
  }
  console.log('Pagination OK:', pdf.pageCount, 'pages');
} finally { await rm(root, { recursive: true, force: true }); }
