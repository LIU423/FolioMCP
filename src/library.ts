import { randomUUID } from 'node:crypto';
import { readFile, writeFile } from 'node:fs/promises';
import { join } from 'node:path';
import { parseDocument, stringify } from 'yaml';
import { z } from 'zod';
import { createCapabilities } from './capabilities.js';
import { createDesk } from './interview-desk.js';
import { factDiff, factRequest } from './fact-changes.js';
import { parseCard } from './cards.js';
import { createImporter, digest, localFolder, rawFiles, readMaterial } from './library-materials.js';
import { CardFrontmatterSchema, ClaimSchema } from './schema.js';
import type { CardFrontmatter } from './schema.js';
import { documentUses } from './trace.js';
import { atomicWrite } from './storage.js';
import { cardFiles, cardParts, cardTitle } from './workspace.js';

const locator = { file: z.string(), revision: z.string() };
const proposal = z.strictObject({
  text: z.string().trim().min(1).max(4000),
  subject: ClaimSchema.shape.subject,
});
const changes = z.discriminatedUnion('action', [
  z.strictObject({ action: z.literal('create'), title: z.string().trim().min(1).max(160).regex(/^[^\r\n]+$/),
    type: z.string(), authors: z.array(z.string()).optional(), status: z.string().optional() }),
  z.strictObject({ action: z.literal('edit'), ...locator, body: z.string(), date: z.string(),
    tags: z.array(z.string().trim().min(1)), authors: z.array(z.string()).optional(), status: z.string().optional() }),
  z.strictObject({ action: z.literal('claim'), ...locator, ...proposal.shape, id: z.string().optional(),
    verification: z.enum(['pending', 'user_confirmed', 'conflicting', 'outdated', 'rejected']),
    valid_until: z.iso.date().nullable().optional() }),
  z.strictObject({ action: z.literal('import'), ...locator, ticket: z.string(),
    claims: z.array(proposal.extend({ page: z.int().positive() })).min(1).max(20) }),
]);
export type LibraryChange = z.infer<typeof changes>;

export type LibraryCard = {
  file: string; revision: string; title: string; body: string; card?: CardFrontmatter; issue?: string;
};

async function readCard(root: string, file: string): Promise<LibraryCard> {
  const md = await readFile(join(root, 'cards', file), 'utf8');
  const { body } = cardParts(md);
  const row = { file, revision: digest(md), title: cardTitle(body, file), body };
  try {
    return { ...row, card: parseCard(md) };
  } catch (error) {
    return { ...row, issue: (error as Error).message };
  }
}

async function list(root: string) {
  await localFolder(root, 'cards');
  const cards = await Promise.all((await cardFiles(root)).map(file => readCard(root, file)));
  const seen = new Map<string, LibraryCard>();
  for (const row of cards) {
    if (!row.card) continue;
    const first = seen.get(row.card.id);
    if (first) first.issue = row.issue = `重复的卡片 ID：${row.card.id}。请先在源文件中修正。`;
    seen.set(row.card.id, row);
  }
  return { cards, raw: await rawFiles(root) };
}

function key(text: string) {
  return text.normalize('NFKC').toLowerCase().replace(/\s+/g, ' ').trim();
}

function checkRevision(text: string, revision: string) {
  if (digest(text) !== revision) throw new Error('卡片已被修改，请刷新后核对。没有覆盖原文件。');
}

export function createLibrary(root: string) {
  const importer = createImporter(root);
  async function apply(change: LibraryChange) {
    const folder = await localFolder(root, 'cards');
    if (change.action === 'create') {
      const { type, authors, status, title } = change;
      const id = randomUUID();
      const card = CardFrontmatterSchema.parse({ id, type, ...(type === 'publication' && { authors, status }) });
      const file = `${id}.md`;
      await writeFile(join(folder, file), `---\n${stringify(card)}---\n\n# ${title}\n`, { flag: 'wx' });
      return { file };
    }

    const { file, revision } = change;
    const row = (await list(root)).cards.find(item => item.file === file);
    if (!row?.card || row.issue) throw new Error(row?.issue || '请选择结构有效的卡片。');
    const path = join(folder, file);
    const original = await readFile(path, 'utf8');
    checkRevision(original, revision);
    const card = parseCard(original)!;
    const parts = cardParts(original);
    const doc = parseDocument(parts.header!, { prettyErrors: false });
    let body = parts.body;
    let added = 0;
    function append(field: 'claims' | 'raw_refs', value: unknown) {
      if (doc.has(field)) doc.addIn([field], value);
      else doc.set(field, [value]);
    }
    if (change.action === 'edit') {
      body = change.body.replace(/\r\n/g, '\n');
      if (change.date.trim()) doc.set('date', change.date.trim());
      else doc.delete('date');
      if (change.tags.length) doc.set('tags', change.tags);
      else doc.delete('tags');
      if (card.type === 'publication') {
        if (change.authors) doc.set('authors', change.authors);
        if (change.status) doc.set('status', change.status);
      }
    } else if (change.action === 'claim') {
      const { id, text, subject, verification } = change;
      if (verification === 'user_confirmed' && subject !== 'self' && /^(我(?!们)|I\s)/i.test(text)) {
        throw new Error('这条描述用的是个人口吻，请先核对归属。');
      }
      if (id !== undefined) {
        const index = card.claims?.findIndex(claim => claim.id === id) ?? -1;
        if (index < 0) throw new Error('找不到原事实，请刷新。');
        for (const [field, value] of Object.entries({ text, subject, verification })) {
          doc.setIn(['claims', index, field], value);
        }
        if (change.valid_until === null) doc.deleteIn(['claims', index, 'valid_until']);
        else if (change.valid_until) doc.setIn(['claims', index, 'valid_until'], change.valid_until);
      } else {
        append('claims', { id: randomUUID(), text, subject, verification,
          ...(change.valid_until && { valid_until: change.valid_until }) });
      }
    } else {
      const { source, pages } = importer.pending(change.ticket).preview;
      const known = new Set(card.claims?.map(claim => key(claim.text)));
      for (const { text, subject, page } of change.claims) {
        if (page > pages.length) throw new Error('材料中不存在该页。');
        if (known.has(key(text))) continue;
        known.add(key(text));
        const ref = /\.pdf$/i.test(source) ? { source, page } : { source };
        append('claims', { id: randomUUID(), text, subject, verification: 'pending', evidence: [ref] });
        added++;
      }
      if (!added) throw new Error('所有事实均已存在，没有重复写入。');
      if (!card.raw_refs?.includes(source)) append('raw_refs', source);
    }

    await persist(path, original, revision, doc, body, change.action === 'import' ? change.ticket : undefined);
    return { file, added };
  }

  async function persist(path: string, original: string, revision: string, doc: ReturnType<typeof parseDocument>,
    body: string, ticket?: string) {
    // Keep comment-bearing YAML nodes, the stable IDs, the original body and the file's newline style.
    const bom = original.startsWith('\uFEFF') ? '\uFEFF' : '';
    const text = (bom + '---\n' + doc.toString({ lineWidth: 0 }) + '---\n' + body)
      .replace(/\n/g, original.includes('\r\n') ? '\r\n' : '\n');
    parseCard(text);
    checkRevision(await readFile(path, 'utf8'), revision);
    if (ticket) await importer.persist(ticket);
    checkRevision(await readFile(path, 'utf8'), revision);
    await atomicWrite(path, text);
    return digest(text);
  }

  async function facts(request: z.infer<typeof factRequest>) {
    const { file, card, inspectReferences } = request.changes;
    const folder = await localFolder(root, 'cards');
    if (!(await cardFiles(root)).includes(file)) throw new Error('Unknown card file');
    const path = join(folder, file);
    const original = await readFile(path, 'utf8');
    const current = parseCard(original);
    if (!current || current.id !== card) throw new Error('Card ID mismatch');
    const revision = digest(original);
    const claims = current.claims ?? [];
    const uses = inspectReferences ? await documentUses(root).catch(() => null) : null;
    const results = factDiff(request, revision, claims, uses);
    const writes = results.filter(item => item.status === 'written');
    let savedRevision = revision;
    if (writes.length) {
      const { header, body } = cardParts(original);
      const doc = parseDocument(header!, { prettyErrors: false });
      if (!doc.has('claims')) doc.set('claims', []);
      for (const { id, after } of writes) {
        const index = claims.findIndex(c => c.id === id);
        if (index === -1) doc.addIn(['claims'], after);
        else for (const field of ['text', 'verification', 'interview_history'] as const)
          doc.setIn(['claims', index, field], after![field]);
      }
      savedRevision = await persist(path, original, revision, doc, body);
    }
    return { file, card, revision, savedRevision, trackedReferencesChecked: uses !== null, results };
  }

  let queue = Promise.resolve();
  function enqueue<T>(task: () => Promise<T>) {
    const result = queue.then(task);
    queue = result.then(() => {}, () => {});
    return result;
  }
  return {
    ...createCapabilities(root, () => list(root)),
    desk: createDesk(root, facts, enqueue),
    list: async () => {
      const rows = await list(root);
      const uses = await documentUses(root).catch(() => null);
      return { ...rows, uses: uses?.map(({ card, claim, slug }) => ({ card, claim, slug })) ?? null };
    },
    material: (source: string) => readMaterial(root, source),
    preview: importer.preview,
    discard: importer.discard,
    async save(input: unknown) {
      const change = changes.parse(input);
      return enqueue(() => apply(change));
    },
    async facts(input: unknown) {
      const request = factRequest.parse(input);
      return enqueue(() => facts(request));
    },
  };
}
