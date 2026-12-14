import { expect, test } from 'vitest';
import type { LibraryCard } from '../src/library.js';
import { linkedSources, tagIndex } from '../ui/src/library/tags.js';

const paper = 'raw/study.pdf';
const row: LibraryCard = {
  title: 'Example', body: 'Not a tag', file: 'training.md', revision: '0',
  card: {
    id: 'training', type: 'project', tags: ['Python', 'Python', ' 海岸 '],
    raw_refs: [paper, 'raw/elsewhere.docx', 'other.md'],
    claims: [{ id: 'method', type: 'method', text: 'Review tide data.', subject: 'project',
      verification: 'pending', evidence: [{ source: paper, page: 3 }, { source: paper, page: 1 },
        { source: paper, page: 1 }, { source: 'raw/logs.docx' }] }],
  },
};

test('focus tags on explicit metadata and count each valid card once', () => {
  const index = tagIndex([row, { ...row, file: 'conflict.md', issue: 'duplicate' },
    { ...row, file: 'notes.md', card: undefined },
    { ...row, file: 'case.md', card: { id: 'case', type: 'project', tags: ['Python'] } }]);
  expect([...index.keys()]).toEqual(['Python', '海岸']);
  expect([...index.get('Python')!]).toEqual(['training.md', 'case.md']);
  expect(index.get('海岸')?.size).toBe(1);
});

test('deduplicate raw and evidence edges per card, preserving page references and skipping inaccessible sources', () => {
  const available = new Set([paper, 'raw/logs.docx', 'raw/unrelated.pdf']);
  expect(linkedSources(row, available)).toEqual({
    sources: [{ source: paper, pages: [1, 3] }, { source: 'raw/logs.docx', pages: [] }],
    unavailable: true,
  });
  expect(linkedSources({ ...row, issue: 'ambiguous' }, available).sources).toEqual([]);
});
