import { expect, test } from 'vitest';
import { contrastOnPaper, documentHasCjk, readingPreset, resolveDesign } from '../src/design.js';
import { VariantLayoutSchema } from '../src/schema.js';
import { layoutPatchSchema } from '../src/studio.js';

test('legacy layouts are not restyled or assigned a theme on read', () => {
  const layout = { template: 'industry-minimal', font_size_pt: 10, line_leading_em: 0.6, margin_mm: 13, section_gap_pt: 10 };
  expect(VariantLayoutSchema.parse(layout)).toEqual(layout);
  expect(resolveDesign(undefined, 'en')).toBeUndefined();
  expect(resolveDesign({ style: 'legacy' }, 'zh')).toBeUndefined();
  expect(layoutPatchSchema.safeParse({ template: 'other' }).success).toBe(false);
  expect(layoutPatchSchema.safeParse({ template: '../industry-minimal' }).success).toBe(false);
  expect(layoutPatchSchema.safeParse({ template: 'industry-minimal' }).success).toBe(true);
  expect(layoutPatchSchema.safeParse({ template: 'academic-cv' }).success).toBe(true);
});

test('documentHasCjk detects Chinese variants and embedded CJK glyphs without flagging pure English', () => {
  const english = {
    lang: 'en' as const,
    sections: [{ id: 'projects', title: 'Projects', kind: 'project', items: [{
      id: 'demo', title: 'Sample Gallery', bullets: [{ id: 'b1', text: 'Sorted 12 sample images.' }],
    }] }],
  };
  expect(documentHasCjk(english)).toBe(false);
  expect(documentHasCjk(english, ['Sample Name'])).toBe(false);
  expect(documentHasCjk(english, ['示例姓名'])).toBe(true);
  expect(documentHasCjk({ ...english, lang: 'zh' })).toBe(true);
  expect(documentHasCjk({
    lang: 'en',
    sections: [{ id: 'projects', title: 'Projects', kind: 'project', items: [{
      id: 'jp', title: 'Sample Dictionary', bullets: [{ id: 'b1', text: 'Reviewed 日本語 definitions.' }],
    }] }],
  })).toBe(true);
});

test('Modern and Journal resolve language-specific body, title and fallback families', () => {
  const modern = resolveDesign({ style: 'modern' }, 'en')!;
  expect(modern).toMatchObject({ color: '#234f86', section_tracking: 0, body_tracking: 0, name_tracking: 0 });
  expect(modern.heading[0]).toBe('Segoe UI');
  const zh = resolveDesign({ style: 'journal', heading_cjk: 'LXGW WenKai', body_tracking: 0 }, 'zh')!;
  expect(zh).toMatchObject({ color: '#80364b', body_tracking: 0, section_tracking: 2, name_tracking: 3 });
  expect(zh.heading[0]).toBe('Constantia');
  expect(zh.heading).toContain('LXGW WenKai');
  expect(zh.heading).toContain('SimSun');
  expect(zh.body[0]).toBe('Calibri');
  expect(zh.body).toContain('Noto Sans SC');
  expect(contrastOnPaper(modern.color)).toBeGreaterThan(4.5);
  expect(contrastOnPaper(zh.color)).toBeGreaterThan(4.5);
  expect(contrastOnPaper('#FFFFFF')).toBe(1);
});

test('style density presets are opt-in and regional CJK families precede the last resort', () => {
  expect(readingPreset('modern', 'en')).toMatchObject({ margin_mm: 18, font_size_pt: 10.5 });
  expect(readingPreset('journal', 'zh')).toMatchObject({ margin_mm: 20, font_size_pt: 11 });
  const design = resolveDesign({ style: 'journal', body: 'Source Sans 3', heading: 'Source Serif 4',
    heading_cjk: 'Noto Serif TC', body_cjk: 'Noto Sans JP', item_gap_pt: 4, bullet_gap_pt: 0 }, 'zh')!;
  expect(design).toMatchObject({ body_tracking: 0, item_gap_pt: 4, bullet_gap_pt: 0 });
  expect(design.heading).toContain('Noto Serif CJK TC');
  expect(design.body).toContain('Noto Sans CJK JP');
  expect(design.heading.indexOf('Noto Serif TC')).toBeLessThan(design.heading.indexOf('Microsoft YaHei'));
  expect(design.body.indexOf('Noto Sans JP')).toBeLessThan(design.body.indexOf('Microsoft YaHei'));
  expect(design.body).not.toContain('Noto Sans SC');
});

test('style fields accept only known families, hex accents and bounded tracking', () => {
  for (const change of [{ heading: 'Arbitrary' }, { color: '#red' }, { body_tracking: -4 },
    { name_tracking: 19 }, { item_gap_pt: 15 }, { bullet_gap_pt: 9 }, { path: '/unknown' }]) {
    expect(layoutPatchSchema.safeParse({ theme: { style: 'journal', ...change } }).success).toBe(false);
  }
});
