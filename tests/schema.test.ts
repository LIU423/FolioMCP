import { describe, expect, test } from 'vitest';
import { applyVariantLayout, getPageBudget, resolveVariantLayout } from '../src/layout.js';
import {
  CacheStateSchema,
  CardFrontmatterSchema,
  ProfileSchema,
  TelemetrySchema,
  VariantContentSchema,
  VariantLayoutSchema,
} from '../src/schema.js';
import type { Mode, VariantContent } from '../src/schema.js';

const modes = ['industry_resume', 'academic_cv'] as const;

function sampleContent(mode: Mode = 'industry_resume'): VariantContent {
  return {
    slug: 'sample-variant',
    mode,
    lang: 'en',
    target: { org: 'Fictional Institute', role: 'Data Scientist' },
    sections: [
      {
        id: 'projects',
        title: 'Projects',
        kind: 'projects',
        items: [
          { id: 'one', title: 'First project', bullets: [{ id: 'b1', text: 'First point' }, { id: 'b2', text: 'Second point' }] },
          { id: 'two', title: 'Second project', bullets: [{ id: 'b1', text: 'Another point' }] },
          { id: 'three', title: 'Third project', bullets: [] },
        ],
      },
      {
        id: 'experience',
        title: 'Experience',
        kind: 'experience',
        items: [{ id: 'one', title: 'First role', bullets: [{ id: 'b1', text: 'Role point' }] }],
      },
      { id: 'education', title: 'Education', kind: 'education', items: [] },
      { id: 'skills', title: 'Skills', kind: 'skills', items: [] },
    ],
  };
}

describe('variant content', () => {
  test.each(modes)('validates the required fields for %s', (mode) => {
    const content = sampleContent(mode);
    expect(VariantContentSchema.parse(content)).toEqual(content);
    for (const field of ['slug', 'mode', 'lang', 'target', 'sections']) {
      const incomplete = { ...content, [field]: undefined };
      expect(VariantContentSchema.safeParse(incomplete).success, field).toBe(false);
    }
    expect(VariantContentSchema.safeParse({ ...content, target: { org: 'Example' } }).success).toBe(false);
  });

  test('keeps layout settings and page budget out of content', () => {
    for (const field of ['layout', 'template', 'page_budget']) {
      expect(VariantContentSchema.safeParse({ ...sampleContent(), [field]: 'invalid' }).success).toBe(false);
    }
  });

  test('rejects a slash in each level of stable ID', () => {
    const content = sampleContent();
    const section = content.sections[0];
    const item = section.items[0];
    const bullet = item.bullets[0];
    section.id = 'a/b';
    item.id = 'a/b';
    bullet.id = 'a/b';
    const result = VariantContentSchema.safeParse(content);
    expect(result.error?.issues.map((issue) => issue.path)).toEqual([
      ['sections', 0, 'id'],
      ['sections', 0, 'items', 0, 'id'],
      ['sections', 0, 'items', 0, 'bullets', 0, 'id'],
    ]);
  });

  test('reports duplicates at the section, item, and bullet sibling paths', () => {
    const content = sampleContent();
    const section = content.sections[0];
    const item = section.items[0];
    item.bullets[1].id = item.bullets[0].id;
    section.items[1].id = item.id;
    content.sections[1].id = section.id;
    const result = VariantContentSchema.safeParse(content);
    expect(result.error?.issues.map((issue) => issue.path)).toEqual([
      ['sections', 0, 'items', 0, 'bullets', 1, 'id'],
      ['sections', 0, 'items', 1, 'id'],
      ['sections', 1, 'id'],
    ]);
  });
});

describe('variant layout', () => {
  test.each([
    ['font_size_pt', 8.8, 11.5],
    ['line_leading_em', 0.45, 0.85],
    ['section_gap_pt', 6, 16],
    ['margin_mm', 9, 22],
  ])('validates the inclusive %s range', (field, min, max) => {
    const layout = resolveVariantLayout('industry_resume');
    for (const valid of [min, max]) {
      expect(VariantLayoutSchema.safeParse({ ...layout, [field]: valid }).success).toBe(true);
    }
    for (const invalid of [min - 0.01, max + 0.01, String(min)]) {
      expect(VariantLayoutSchema.safeParse({ ...layout, [field]: invalid }).success).toBe(false);
    }
  });

  test.each([
    ['industry_resume', 'industry-minimal', 1],
    ['academic_cv', 'academic-cv', null],
  ] as const)('uses the %s template and page budget when layout is absent', (mode, template, budget) => {
    const content = sampleContent(mode);
    expect(VariantLayoutSchema.parse(resolveVariantLayout(mode)).template).toBe(template);
    expect(getPageBudget(mode)).toBe(budget);
    expect(applyVariantLayout(content)).toEqual(content);
  });

  test('validates overrides by path shape and keeps the page budget outside layout', () => {
    const layout = resolveVariantLayout('industry_resume');
    expect(VariantLayoutSchema.safeParse({ ...layout, page_budget: 1 }).success).toBe(false);
    expect(VariantLayoutSchema.safeParse({ ...layout, sections: [] }).success).toBe(false);
    expect(VariantLayoutSchema.safeParse({ ...layout, visibility: { 'a//b': false } }).success).toBe(false);
    expect(VariantLayoutSchema.safeParse({ ...layout, visibility: { 'a/b/c/d': false } }).success).toBe(false);
    expect(VariantLayoutSchema.safeParse({ ...layout, order: { items: { projects: ['a/b'] } } }).success).toBe(false);
    expect(VariantLayoutSchema.safeParse({ ...layout, visibility: { 'removed/item/bullet': false } }).success).toBe(true);
    expect(VariantLayoutSchema.safeParse({
      ...layout, section_heading: 'sidebar', margin_rail_mm: 20, sidebar_width_mm: 54, sidebar_sections: ['education', 'skills'],
      sidebar_style: { background: '#f1f5f4', font: 'Source Sans 3', font_size_pt: 9.2, line_leading_em: 0.52, title_weight: 'semibold', body_weight: 'regular', item_gap_pt: 5, bullet_gap_pt: 1.5 },
    }).success).toBe(true);
    expect(VariantLayoutSchema.safeParse({ ...layout, sidebar_style: { font_size_pt: 6 } }).success).toBe(false);
    expect(VariantLayoutSchema.safeParse({ ...layout, sidebar_style: { background: 'red' } }).success).toBe(false);
    expect(VariantLayoutSchema.safeParse({ ...layout, margin_rail_mm: 12 }).success).toBe(false);
    expect(VariantLayoutSchema.safeParse({ ...layout, sidebar_width_mm: 80 }).success).toBe(false);
    expect(VariantLayoutSchema.safeParse({ ...layout, sidebar_sections: ['a/b'] }).success).toBe(false);
  });

  test('orders known siblings once and appends the remainder in content order', () => {
    const content = sampleContent();
    const original = structuredClone(content);
    const layout = VariantLayoutSchema.parse({
      ...resolveVariantLayout(content.mode),
      template: 'custom-template',
      order: {
        sections: ['skills', 'removed', 'skills'],
        items: { projects: ['three', 'removed', 'three'], removed: ['item'] },
      },
    });
    const result = applyVariantLayout(content, layout);
    expect(resolveVariantLayout(content.mode, layout)).toEqual(layout);
    expect(result.sections.map(({ id }) => id)).toEqual(['skills', 'projects', 'experience', 'education']);
    expect(result.sections[1].items.map(({ id }) => id)).toEqual(['three', 'one', 'two']);
    expect(result.sections[1].items[1].bullets.map(({ id }) => id)).toEqual(['b1', 'b2']);
    expect(content).toEqual(original);
  });

  test('cascades hidden parents and applies visible overrides to full paths', () => {
    const content = sampleContent();
    const layout = VariantLayoutSchema.parse({
      ...resolveVariantLayout(content.mode),
      visibility: {
        experience: false,
        'experience/one': true,
        'experience/one/b1': true,
        'projects/two': false,
        'projects/two/b1': true,
        'projects/one/b2': false,
        'deleted/one/b1': false,
      },
    });
    const result = applyVariantLayout(content, layout);
    expect(result.sections.map(({ id }) => id)).toEqual(['projects', 'education', 'skills']);
    expect(result.sections[0].items.map(({ id }) => id)).toEqual(['one', 'three']);
    expect(result.sections[0].items[0].bullets.map(({ id }) => id)).toEqual(['b1']);
  });

  test('resolves stable IDs that are also JavaScript object property names', () => {
    const content = sampleContent();
    content.sections[0].id = '__proto__';
    content.sections[1].id = 'constructor';
    const layout = VariantLayoutSchema.parse({
      ...resolveVariantLayout(content.mode),
      order: { items: { ['__proto__']: ['two'] } },
    });
    const visibility = VariantLayoutSchema.parse({ ...layout, visibility: { ['__proto__']: false } });
    expect(applyVariantLayout(content, layout).sections[0].items.map(({ id }) => id)).toEqual(['two', 'one', 'three']);
    expect(applyVariantLayout(content, visibility).sections.map(({ id }) => id)).toEqual(['constructor', 'education', 'skills']);
  });
});

describe('profile, cards, telemetry, and cache state', () => {
  test('accepts a monolingual name and validates contact information when supplied', () => {
    expect(ProfileSchema.safeParse({ name: { zh: '林汐衡' } }).success).toBe(true);
    expect(ProfileSchema.safeParse({ name: {} }).success).toBe(false);
    expect(ProfileSchema.safeParse({ name: { en: 'Lin Tidemark' }, email: 'invalid' }).success).toBe(false);
  });

  test('validates card types and accepts preprints with equal-contribution authors', () => {
    expect(CardFrontmatterSchema.safeParse({ id: 'one', type: 'project' }).success).toBe(true);
    expect(CardFrontmatterSchema.safeParse({ id: 'one', type: 'unknown' }).success).toBe(false);
    expect(CardFrontmatterSchema.safeParse({ id: 'one', type: 'publication', status: 'published' }).success).toBe(false);
    expect(CardFrontmatterSchema.safeParse({
      id: 'one', type: 'publication', status: 'preprint', authors: ['Noor Valewick*', 'Lin Tidemark*'],
    }).success).toBe(true);
  });

  test('accepts overflow telemetry with or without an estimate', () => {
    const overflow = { status: 'overflow', page_budget: 1, page_count: 2, last_page_fill_ratio: 0.25 };
    expect(TelemetrySchema.parse(overflow)).not.toHaveProperty('overflow_pt');
    expect(TelemetrySchema.parse({ ...overflow, overflow_pt: 180 }).overflow_pt).toBe(180);
    expect(TelemetrySchema.safeParse({ ...overflow, overflow_pt: -1 }).success).toBe(false);
  });

  test('checks the page budget, telemetry ranges, and overflow status', () => {
    const ok = { status: 'ok', page_count: 1, page_budget: 1, last_page_fill_ratio: 0.75 };
    expect(TelemetrySchema.safeParse(ok).success).toBe(true);
    expect(TelemetrySchema.safeParse({ ...ok, page_budget: null, page_count: 3 }).success).toBe(true);
    for (const invalid of [{ page_count: 2 }, { page_count: 0 }, { page_budget: 2 }, { last_page_fill_ratio: 1.01 }]) {
      expect(TelemetrySchema.safeParse({ ...ok, ...invalid }).success).toBe(false);
    }
  });

  test('accepts a cold cache and validates stored probes and resume context', () => {
    expect(CacheStateSchema.parse({})).toEqual({});
    expect(CacheStateSchema.safeParse({ typst: { typst_bin: 'typst' } }).success).toBe(false);
    expect(CacheStateSchema.safeParse({ last_active_variant: '../outside' }).success).toBe(false);
    const state = {
      typst: { typst_bin: 'C:/tools/typst.exe', version: '0.14.0', mtime_ms: 100.5, cjk_fonts_ready: true },
      raw_index: { 'raw/test.pdf': { mtime_ms: 100, size_bytes: 40, sha256: 'a'.repeat(64) } },
      last_active_variant: 'sample-variant',
      last_actor: 'codex',
      last_action_at: '2026-11-30T14:00:00+08:00',
    };
    expect(CacheStateSchema.parse(state)).toEqual(state);
  });
});
