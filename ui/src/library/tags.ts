import type { LibraryCard } from '../../../src/library.js';

// The index exists only while Library is open. Don't infer a tag from a claim,
// title or unstructured note, and never treat a free-form raw_ref as a URL.
export function tagIndex(cards: LibraryCard[]) {
  const result = new Map<string, Set<string>>();
  for (const { file, card, issue } of cards) {
    if (issue || !card) continue;
    for (const raw of card.tags ?? []) {
      const tag = raw.trim();
      if (!tag) continue;
      if (!result.has(tag)) result.set(tag, new Set());
      result.get(tag)!.add(file);
    }
  }
  return new Map([...result].sort(([a, x], [b, y]) => y.size - x.size || a.localeCompare(b, 'zh')));
}

export function linkedSources(row: LibraryCard, available: Set<string>) {
  const sources = new Map<string, Set<number>>();
  let unavailable = false;
  function add(source: string, page?: number) {
    if (!available.has(source)) { unavailable = true; return; }
    if (!sources.has(source)) sources.set(source, new Set());
    if (page) sources.get(source)!.add(page);
  }
  if (!row.issue && row.card) {
    for (const source of row.card.raw_refs ?? []) add(source);
    for (const claim of row.card.claims ?? []) {
      for (const ref of claim.evidence ?? []) add(ref.source, ref.page);
    }
  }
  return { sources: [...sources].map(([source, pages]) => ({ source, pages: [...pages].sort((a, b) => a - b) })), unavailable };
}
