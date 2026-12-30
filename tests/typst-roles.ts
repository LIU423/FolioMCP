// Explicit local smoke: node --import tsx tests/typst-roles.ts. No downloads or personal vault required.
import assert from 'node:assert/strict';
import { mkdtemp, mkdir, readFile, rm, writeFile } from 'node:fs/promises';
import { join } from 'node:path';
import { tmpdir } from 'node:os';
import { getDocumentProxy } from 'unpdf';
import { compilePdf, compilePreview } from '../src/typst.js';
import { createStudio } from '../src/studio.js';
import { exportVariant } from '../src/export.js';
import { localTypst } from '../src/typst-runtime.js';
import { textRoles } from '../src/design.js';
import type { VariantContent, Profile, VariantLayout } from '../src/schema.js';

assert.ok(await localTypst(), 'This smoke requires an installed local Typst.');
const root = await mkdtemp(join(tmpdir(), 'folio-role-proof-'));
const slug = 'mixed', folder = join(root, 'variants', slug);
const site = 'https://example.org/work', paper = 'https://example.org/paper', hidden = 'https://example.org/hidden';
const profile: Profile = { name: { zh: '林知潮 Lin Tidemark' }, email: 'lin@example.org', phone: '+1 1234567', location: 'Secret',
  links: [{ label: 'Work', url: site }, { label: 'Not selected', url: hidden }] };
const content: VariantContent = { slug, mode: 'industry_resume', lang: 'zh', target: { role: '测试', org: '湾区' },
  resume: { audience: 'campus', email: true, homepages: [site] },
  sections: [{ id: 'career', title: '研究经历 / Research', kind: 'project', items: [
    { id: 'tide', title: 'COAST 潮汐', subtitle: '潮汐观测站时序校准方法比较 Signal Study', date: '2024–2026', url: site,
      citation: { title: 'Recovering Signals in Coastal Sensor Networks', label: 'Coastal Systems · 2026', url: paper },
      bullets: [{ id: 'x', text: '为沿岸观测站设计传感器回放工具，模拟时间漂移和数据传输错误。Python.' }] },
    { id: 'school', title: '海湾理工大学', subtitle: '数据科学硕士', date: '2022–2024', bullets: [] },
    { id: 'skills', title: 'Python · Git · SQL', bullets: [] },
  ] }, { id: 'refs', title: '项目 / Examples', kind: 'project', items: ['x', 'y', 'z'].map(id => ({
    id, title: 'Project ' + id, bullets: [{ id: 'b', text: '这段中文虽然超过一个英文单词的长度但可以正常换行' }] })) }] };
const layout: VariantLayout = { template: 'industry-minimal', theme: { style: 'modern' }, font_size_pt: 11, margin_mm: 18,
  line_leading_em: 0.7, section_gap_pt: 10, section_columns: { refs: 2, career: 2 } };
const write = (path: string, value: unknown) => writeFile(path, JSON.stringify(value));
const patch = {
  header_layout: 'split', section_band: '#e9f0fa',
  typography: { name: { cjk: 'Microsoft YaHei', size_pt: 24 }, title: { latin: 'Times New Roman', size_pt: 12.5 },
    section: { size_pt: 15 }, subtitle: { cjk_size_pt: 14, latin_size_pt: 10 }, bullet: { latin: 'Arial', size_pt: 11 },
    date: { size_pt: 10 } },
} as const;
async function inspectPreview(tag: string) {
  const [svg, pdf] = await Promise.all([compilePreview(root, slug), compilePdf(root, slug)]);
  assert.equal(svg.pages.length, pdf.pageCount);
  const frozen = JSON.stringify(pdf.sources.find(([name]) => name === 'data.json'));
  for (const secret of [profile.phone!, hidden, profile.location!]) {
    assert.ok(!frozen.includes(secret) && !JSON.stringify(svg).includes(secret));
  }
  assert.ok(!svg.pages.join('').includes('folio.invalid'));
  assert.ok(svg.roleRegions.every(r => r.top >= 0 && r.top + r.height <= 100.00001 && r.inset + r.rightInset! < 100));
  const doc = await getDocumentProxy(pdf.pdf.slice());
  try {
    const first = await doc.getPage(1);
    const links = new Set((await first.getAnnotations()).map(a => a.url).filter(Boolean));
    const spans = (await first.getTextContent()).items.flatMap(it => 'str' in it && it.str.trim() ? [it] : []);
    const text = spans.map(s => s.str).join('').replace(/\s/g, '');
    assert.ok(!text.includes('\uFFFD') && !text.includes('folio.invalid'));
    assert.ok(text.startsWith(profile.name.zh!.replace(/\s/g, '')));
    if (content.resume?.email) {
      assert.ok(links.has('mailto:' + profile.email));
      assert.ok(links.has(site) && links.has(paper));
    } else assert.ok(!links.has('mailto:' + profile.email));
    console.log(tag, pdf.pageCount, svg.roleRegions.length, JSON.stringify(svg.columnDiagnostics.map(c => c.rows.map(r => r.reason))));
    return { svg, spans, text };
  } finally { await doc.loadingTask.destroy(); }
}
try {
  await mkdir(folder, { recursive: true });
  await write(join(root, 'profile.yaml'), profile);
  await write(join(folder, 'content.yaml'), content);
  await write(join(folder, 'layout.yaml'), layout);
  // Exercise the same stamp, merge and renderer path as Studio, not a
  // simulated view of CSS or an alternate PDF generator.
  const studio = createStudio(root);
  await studio.ready;
  try {
    const before = await studio.bundle(slug);
    await studio.patch(slug, patch, { owner: 'proof', base: before.stamp });
    const after = await studio.bundle(slug);
    assert.ok(!after.error, after.error);
    assert.ok(after.history?.undo);
    assert.ok(after.preview?.roleRegions.length);
    assert.deepEqual(new Set(before.preview?.roleRegions.map(r => r.id)), new Set(after.preview?.roleRegions.map(r => r.id)));
  } finally { await studio.close(); }
  const { svg, spans, text: firstText } = await inspectPreview('modern');
  assert.deepEqual(new Set(svg.roleRegions.map(r => r.role)), new Set(textRoles));
  assert.equal(svg.columnDiagnostics[0].rows[0].reason, 'citation');
  assert.deepEqual(svg.columnDiagnostics[1].rows.map(r => r.reason), ['paired', 'alone']);
  assert.ok(svg.roleRegions.every(r => r.node !== 'career/skills' || r.role !== 'subtitle'));
  for (const [key, expected] of [['COAST', 12.5], ['林知潮', 24], ['研究经历', 15], ['潮汐观测', 14],
    ['Signal Study', 10], ['为沿岸', 11], ['2024–2026', 10]] as const) {
    const span = spans.find(it => it.str.includes(key));
    assert.ok(span && Math.abs(span.height - expected) < 0.1, key + ' expected ' + expected + ' got ' + span?.height);
  }
  assert.ok(svg.roleRegions.find(r => r.id === 'title:refs/y')!.inset > 50);
  assert.ok(svg.roleRegions.find(r => r.id === 'title:refs/x')!.rightInset! > 50);
  const y = (label: string) => spans.find(s => s.str.includes(label))!.transform[5];
  assert.ok(Math.abs(y('COAST') - y('2024–2026')) < 0.1);
  assert.ok(svg.pages[0].toLowerCase().includes('#e9f0fa'));
  const first = await exportVariant(root, slug);
  assert.ok('pdf' in first);
  const original = await readFile(first.pdf);
  await write(join(folder, 'layout.yaml'), { ...layout, ...patch, single_column: true });
  const locked = await inspectPreview('locked');
  assert.ok(locked.svg.columnDiagnostics.every(d => d.rows.every(r => r.reason === 'global_single')));
  assert.equal(locked.svg.pairs.length, 0);
  assert.equal(locked.text, firstText);
  profile.email = 'firstnameofthisverylongaddress.lastnameofanotherlongaddress@example.org';
  profile.name.zh = 'Alexandra Tidemark Longshore Northumberland';
  await write(join(root, 'profile.yaml'), profile);
  content.sections[0].items[0].subtitle = 'Multiple words · 超过一行的副标题应当保持独立命中区域和同一标识。'.repeat(3);
  await write(join(folder, 'content.yaml'), content);
  await write(join(folder, 'layout.yaml'), { ...layout, ...patch, theme: { style: 'journal' } });
  const long = await inspectPreview('long');
  const wrapped = long.svg.roleRegions.filter(r => r.node === 'career/tide' && r.role === 'subtitle');
  assert.ok(wrapped.length > 1 && new Set(wrapped.map(r => r.id)).size === 1);
  const swissLayout: VariantLayout = {
    ...layout, ...patch, section_heading: 'margin', margin_rail_mm: 20,
    typography: { ...patch.typography, section: { ...patch.typography.section, en: 'Poppins', weight: 'semibold' } },
  };
  // Open the existing on-disk format through Studio and compare actual Typst geometry and glyphs.
  await write(join(folder, 'layout.yaml'), swissLayout);
  const swiss = await inspectPreview('Swiss');
  const swissStudio = createStudio(root);
  try {
    await swissStudio.ready;
    const bundled = await swissStudio.bundle(slug);
    assert.equal(bundled.error, undefined);
    assert.equal(bundled.preview?.layout.section_heading, 'margin');
    assert.equal(bundled.preview?.layout.margin_rail_mm, 20);
    assert.equal(bundled.preview?.layout.typography?.section?.weight, 'semibold');
  } finally { await swissStudio.close(); }
  const titleInset = (preview: typeof swiss.svg) => preview.roleRegions.find(r => r.id === 'title:career/tide')!.inset;
  await write(join(folder, 'layout.yaml'), { ...swissLayout, margin_rail_mm: 28 });
  const wideRail = await compilePreview(root, slug);
  // Crossing 22 mm also widens the rail gutter by 0.5 mm.
  const shift = titleInset(wideRail) - titleInset(swiss.svg);
  assert.ok(Math.abs(shift - 100 * 8.5 / 210) < 0.1, 'Measured rail shift: ' + shift);
  if (swiss.svg.availableFonts?.includes('Poppins')) {
    await write(join(folder, 'layout.yaml'), {
      ...swissLayout,
      typography: { ...swissLayout.typography, section: { ...swissLayout.typography!.section, weight: 'bold' } },
    });
    const bold = await compilePreview(root, slug);
    assert.notEqual(bold.pages[0], swiss.svg.pages[0], 'Typst uses the stored heading weight');
  }
  const region = (id: string) => swiss.svg.roleRegions.find(r => r.id === id)!;
  assert.ok(region('section:career').inset + 10 < region('title:career/tide').inset);
  assert.ok(region('subtitle:career/tide'));
  assert.ok(region('title:refs/y').inset > region('title:refs/x').inset);
  await write(join(folder, 'layout.yaml'), {
    ...layout, ...patch, section_heading: 'sidebar', sidebar_width_mm: 54, sidebar_sections: ['refs'],
    sidebar_style: { background: '#eef3f2', font: 'Arial', font_size_pt: 9.5, line_leading_em: 0.55, title_weight: 'semibold', body_weight: 'regular' },
  });
  const side = await inspectPreview('Sidebar');
  const sideRegion = (id: string) => side.svg.roleRegions.find(r => r.id === id)!;
  assert.ok(sideRegion('section:refs').inset < sideRegion('section:career').inset);
  assert.ok(sideRegion('title:refs/x').inset < sideRegion('title:career/tide').inset);
  assert.ok(side.svg.pages[0].toLowerCase().includes('#eef3f2'));
  await write(join(folder, 'layout.yaml'), { ...layout, ...patch, section_heading: 'margin' });
  const more = structuredClone(content);
  const entry = more.sections[0].items[0];
  more.sections[0].items = Array.from({ length: 18 }, (_, i) => ({
    ...entry, id: 'repeat-' + i, title: 'Swiss entry ' + i,
  }));
  await write(join(folder, 'content.yaml'), more);
  const multi = await compilePreview(root, slug);
  assert.ok(multi.pages.length > 1);
  for (const item of more.sections[0].items) {
    assert.ok(multi.roleRegions.find(r => r.id === 'title:career/' + item.id));
  }
  content.resume = { audience: 'campus' };
  await write(join(folder, 'content.yaml'), content);
  await write(join(folder, 'layout.yaml'), { ...layout, ...patch, theme: { style: 'legacy' } });
  const empty = await inspectPreview('empty');
  assert.ok(!empty.svg.roleRegions.some(r => ['contact', 'homepage'].includes(r.role)));
  assert.deepEqual(await readFile(first.pdf), original);

  const bad = content.sections[1];
  bad.items = [
    { id: 'normal', title: 'Short', bullets: [] },
    { id: 'cite', title: 'Paper', citation: { title: 'Text', label: 'Link', url: paper }, bullets: [] },
    { id: 'tall', title: 'Long', bullets: [{ id: 't', text: 'words repeat '.repeat(26) }] },
    { id: 'wide', title: 'W'.repeat(50), bullets: [] },
    { id: 'date', title: 'Title', date: '2026'.repeat(13), bullets: [] },
    { id: 'sub', title: 'Test', subtitle: 'L'.repeat(55), bullets: [] },
    { id: 'many', title: 'Many', bullets: ['a', 'b', 'c', 'd'].map(id => ({ id, text: 'entry' })) },
  ];
  await write(join(folder, 'content.yaml'), content);
  const diagnostic = (await compilePreview(root, slug)).columnDiagnostics[1];
  assert.equal(diagnostic.effective, 'single');
  assert.deepEqual(diagnostic.rows.map(r => r.reason), ['neighbor_incompatible', 'citation', 'too_tall',
    'unbreakable', 'unbreakable', 'unbreakable', 'too_many_bullets']);
  assert.deepEqual(diagnostic.rows.flatMap(r => r.field ? [r.field] : []), ['title', 'date', 'subtitle']);
  assert.deepEqual(diagnostic.rows.flatMap(r => r.items), bad.items.map(i => bad.id + '/' + i.id));
} finally { await rm(root, { recursive: true, force: true }); }
