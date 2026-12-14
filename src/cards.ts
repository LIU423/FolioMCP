import { readFile } from 'node:fs/promises';
import { join } from 'node:path';
import { getDocumentProxy } from 'unpdf';
import { parseDocument } from 'yaml';
import { resolveRawFile } from './raw-extract.js';
import { CardFrontmatterSchema } from './schema.js';
import type { Evidence } from './schema.js';
import { cardFiles, cardParts } from './workspace.js';

export function parseCard(markdown: string) {
  const { header, incomplete } = cardParts(markdown);
  if (incomplete) throw new Error('Missing closing --- for card frontmatter');
  if (header === undefined) return undefined;
  const doc = parseDocument(header, { prettyErrors: false });
  if (doc.errors.length) throw doc.errors[0];
  const result = CardFrontmatterSchema.safeParse(doc.toJS());
  if (!result.success) {
    throw new Error(result.error.issues.map(({ path, message }) => `${path.join('.') || 'card'}: ${message}`).join('; '));
  }
  return result.data;
}

export async function checkEvidence(root: string, { source, page }: Evidence, counts: Map<string, number>) {
  const { path, extension } = await resolveRawFile(root, source);
  if (page === undefined) return;
  if (extension !== '.pdf') throw new Error('Page references require a PDF');
  let count = counts.get(path);
  if (count === undefined) {
    const pdf = await getDocumentProxy(new Uint8Array(await readFile(path)));
    try {
      count = pdf.numPages;
      counts.set(path, count);
    } finally {
      await pdf.loadingTask.destroy();
    }
  }
  if (page > count) throw new Error(`Page ${page} is out of range (last page: ${count})`);
}

// Explicit, read-only validation. Normal inspection and rendering never scan source files.
export async function checkCards(root: string) {
  const ids = new Map<string, string>();
  const counts = new Map<string, number>();
  const errors: string[] = [];
  const review: string[] = [];
  let claims = 0;
  let unstructured = 0;
  const files = await cardFiles(root);
  for (const file of files) {
    try {
      const card = parseCard(await readFile(join(root, 'cards', file), 'utf8'));
      if (!card) {
        unstructured++;
        continue;
      }
      const first = ids.get(card.id);
      if (first) errors.push(`${file}: duplicate card ID ${card.id} in ${first}`);
      else ids.set(card.id, file);
      for (const claim of card.claims ?? []) {
        claims++;
        const label = `${file}#${claim.id}`;
        if (['pending', 'conflicting', 'outdated'].includes(claim.verification)) {
          review.push(`${label}: ${claim.verification}`);
        }
        if (claim.valid_until && claim.valid_until < new Date().toISOString().slice(0, 10)) {
          review.push(`${label}: expired on ${claim.valid_until}`);
        }
        for (const ref of claim.evidence ?? []) {
          try {
            await checkEvidence(root, ref, counts);
          } catch (error) {
            errors.push(`${label}: ${ref.source}: ${(error as Error).message}`);
          }
        }
      }
    } catch (error) {
      errors.push(`${file}: ${(error as Error).message}`);
    }
  }
  return { files: files.length, unstructured, claims, review, errors };
}
