import { existsSync, readFileSync, readdirSync } from 'node:fs';
import { expect, test } from 'vitest';
import { parse } from 'yaml';
import { applyVariantLayout, getPageBudget, resolveVariantLayout } from '../src/layout.js';
import { ProfileSchema, VariantContentSchema, VariantLayoutSchema } from '../src/schema.js';
import { parseCard } from '../src/cards.js';
import type { VariantContent } from '../src/schema.js';

const vault = new URL('../fixtures/sample-vault/', import.meta.url);
const industrySlug = 'coastal-data-engineer';
const academicSlug = 'estuary-research-cv';

function readYaml(url: URL): unknown {
  return parse(readFileSync(url, 'utf8'));
}

function readVariant(slug: string) {
  const directory = new URL(`variants/${slug}/`, vault);
  const layoutPath = new URL('layout.yaml', directory);
  return {
    content: VariantContentSchema.parse(readYaml(new URL('content.yaml', directory))),
    layout: existsSync(layoutPath) ? VariantLayoutSchema.parse(readYaml(layoutPath)) : undefined,
  };
}

function readCards() {
  const directory = new URL('cards/', vault);
  return readdirSync(directory).filter((name) => name.endsWith('.md')).map((name) => {
    const contents = readFileSync(new URL(name, directory), 'utf8');
    const card = parseCard(contents);
    if (!card) throw new Error(`Missing frontmatter: ${name}`);
    return card;
  });
}

function assertSources(content: VariantContent, cards: ReturnType<typeof readCards>) {
  const cardIds = new Set(cards.map((card) => card.id));
  for (const item of content.sections.flatMap((section) => section.items)) {
    if (item.card_id !== undefined) {
      expect(cardIds.has(item.card_id), item.card_id).toBe(true);
    }
    for (const { source_ref } of item.bullets) {
      if (source_ref !== undefined) {
        expect(existsSync(new URL(source_ref, vault)), source_ref).toBe(true);
      }
    }
  }
}

function nodePaths(content: VariantContent): string[] {
  return content.sections.flatMap((section) => [
    section.id,
    ...section.items.flatMap((item) => [
      `${section.id}/${item.id}`,
      ...item.bullets.map(({ id }) => `${section.id}/${item.id}/${id}`),
    ]),
  ]);
}

test('validates the sample profile, four cards, and their synthetic raw material', () => {
  const profile = ProfileSchema.parse(readYaml(new URL('profile.yaml', vault)));
  expect(profile.name).toEqual({ en: 'Lin Tidemark', zh: '林汐衡' });

  const cards = readCards();
  expect(cards).toHaveLength(4);
  expect(new Set(cards.map((card) => card.id)).size).toBe(cards.length);
  const publications = cards.filter((card) => card.type === 'publication');
  expect(publications).toHaveLength(1);
  expect(publications[0].authors).toContain(`${profile.name.en}*`);
  expect(publications[0].authors.filter((author) => author.endsWith('*'))).toHaveLength(2);
  expect(publications[0].highlight_author).toBe(profile.name.en);

  const pdfDir = new URL('raw/papers/', vault);
  expect(readdirSync(pdfDir)).toEqual(['tidal-notes.pdf']);
  const pdf = readFileSync(new URL('tidal-notes.pdf', pdfDir), 'latin1');
  expect(pdf).toMatch(/^%PDF-1\./);
  expect(pdf).toMatch(/%%EOF\s*$/);
  for (const ref of cards.flatMap(({ raw_refs }) => raw_refs ?? [])) {
    expect(existsSync(new URL(ref, vault)), ref).toBe(true);
  }
});

test('validates the English industrial variant and applies its separate layout', () => {
  const { content, layout } = readVariant(industrySlug);
  expect(content).toMatchObject({ slug: industrySlug, mode: 'industry_resume', lang: 'en' });
  expect(layout).toBeDefined();
  expect(getPageBudget(content.mode)).toBe(1);
  assertSources(content, readCards());

  const { sections } = applyVariantLayout(content, layout);
  expect(sections.map(({ id }) => id)).toEqual(['experience', 'projects', 'education', 'skills']);
  expect(sections[1].items.map(({ id }) => id)).toEqual(['protocol', 'tidal']);
  expect(sections[1].items[1].bullets.map(({ id }) => id)).toEqual(['scenarios']);
});

test('validates the mixed-language academic variant and uses mode defaults', () => {
  expect(readdirSync(new URL('variants/', vault)).sort()).toEqual([industrySlug, academicSlug].sort());
  const { content, layout } = readVariant(academicSlug);
  expect(content).toMatchObject({ slug: academicSlug, mode: 'academic_cv', lang: 'zh' });
  expect(layout).toBeUndefined();
  expect(resolveVariantLayout(content.mode, layout).template).toBe('academic-cv');
  expect(getPageBudget(content.mode)).toBeNull();
  const cards = readCards();
  assertSources(content, cards);

  expect(content.sections[0].title).toBe('教育经历 / Education');
  const entry = content.sections.find(({ kind }) => kind === 'publications')?.items[0];
  const paper = cards.find((card) => card.type === 'publication');
  expect(entry?.publication).toMatchObject({
    authors: paper?.authors,
    highlight_author: paper?.highlight_author,
    status: paper?.status,
    venue: paper?.venue,
  });
});

test('validates the M1 overflow replacement against the existing industrial layout and source cards', () => {
  const overflow = VariantContentSchema.parse(readYaml(new URL('../fixtures/m1/industry-overflow/content.yaml', import.meta.url)));
  const { content, layout } = readVariant(industrySlug);
  expect(overflow).toMatchObject({ slug: content.slug, mode: content.mode, lang: content.lang, target: content.target });
  assertSources(overflow, readCards());
  expect(nodePaths(overflow)).toEqual(expect.arrayContaining(nodePaths(content)));
  expect(nodePaths(applyVariantLayout(overflow, layout))).not.toContain('projects/tidal/internal');
  expect(nodePaths(applyVariantLayout(overflow, layout)).length).toBeGreaterThan(nodePaths(content).length);
});
