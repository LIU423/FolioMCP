import { randomUUID } from 'node:crypto';
import { readFile } from 'node:fs/promises';
import { join } from 'node:path';
import { parse } from 'yaml';
import { z } from 'zod';
import { type factDiff, factRequest } from './fact-changes.js';
import { digest } from './library-materials.js';
import { VariantContentSchema } from './schema.js';
import { atomicWrite } from './storage.js';
import { slugSchema } from './studio.js';
import { draftSource, saveDraftText, textEditSchema } from './studio-text.js';
import { layoutStamp } from './workspace.js';

const label = z.string().trim().min(1).max(200);
const hash = z.string().regex(/^[a-f0-9]{64}$/);
const brief = z.strictObject({
  topic: label, findings: z.string().trim().min(1).max(16000), sources: z.string().trim().min(1).max(8000),
});
const proposal = factRequest.options[0].shape.changes.omit({ inspectReferences: true });
const wording = textEditSchema.extend({
  slug: slugSchema, basis: z.string().trim().min(1).max(800), id: z.string().regex(/^bullet:[^/]+\/[^/]+\/[^/]+$/),
});
const batch = z.strictObject({ ...proposal.shape, items: z.array(proposal.shape.items.element).max(32), wording: wording.optional() });
const meta = { id: z.uuidv4(), updated: z.string() };
const review = batch.extend({ ...meta, cardRevision: hash, accepted: z.boolean() });
const research = brief.extend(meta);
const key = { id: meta.id, version: hash };
const changes = z.discriminatedUnion('op', [
  z.strictObject({ op: z.literal('research'), id: meta.id.optional() }),
  z.strictObject({ op: z.literal('save'), brief, replace: z.strictObject(key).optional() }),
  z.strictObject({ op: z.literal('review'), card: label }),
  z.strictObject({ op: z.literal('stage'), batch, replace: z.strictObject(key).optional() }),
  z.strictObject({ op: z.literal('remove'), card: label, ...key }),
  z.strictObject({ op: z.literal('fact'), card: label, ...key, revision: hash, approval: hash }),
  z.strictObject({ op: z.literal('accept'), card: label, ...key, slug: slugSchema, bullet: wording.shape.id }),
]);
const request = z.strictObject({ action: z.literal('desk'), consent: z.literal(true), changes });
type Facts = (input: z.infer<typeof factRequest>) => Promise<{
  results: ReturnType<typeof factDiff>; revision: string; savedRevision: string;
}>;
const version = (row: unknown) => digest(JSON.stringify(row));
function current<T extends { id: string }>(rows: T[], ref: { id: string; version: string }) {
  const row = rows.find(r => r.id === ref.id);
  if (!row || version(row) !== ref.version) throw new Error('Review changed. Refresh before continuing.');
  return row;
}

async function readRows<T>(path: string, schema: z.ZodType<T>) {
  try { return schema.array().parse(JSON.parse(await readFile(path, 'utf8'))); }
  catch (error) {
    if ((error as NodeJS.ErrnoException).code === 'ENOENT') return [];
    throw error;
  }
}

// Only explicitly staged, closed topics go here. Never enumerate private progress.
export function createDesk(root: string, facts: Facts, enqueue: <T>(fn: () => Promise<T>) => Promise<T>) {
  const directory = join(root, '.folio', 'interview-desk');
  async function run(c: z.infer<typeof changes>) {
    const updated = new Date().toISOString();
    if (c.op === 'research' || c.op === 'save') {
      const path = join(directory, 'research.json');
      const rows = await readRows(path, research);
      if (c.op === 'save') {
        const row = c.replace ? current(rows, c.replace) : undefined;
        if (row) Object.assign(row, c.brief, { updated });
        else rows.unshift({ ...c.brief, id: randomUUID(), updated });
        await atomicWrite(path, JSON.stringify(rows));
      }
      const selected = c.op === 'research' && c.id ? rows.filter(row => row.id === c.id) : rows;
      return { briefs: selected.map(row => ({ ...row, version: version(row) })) };
    }

    const card = c.op === 'stage' ? c.batch.card : c.card;
    const path = join(directory, digest(card) + '.json');
    const rows = await readRows(path, review);
    if (rows.some(row => row.card !== card)) throw new Error('Card mismatch');
    const save = () => atomicWrite(path, JSON.stringify(rows));
    const diff = ({ file, topic, items }: z.infer<typeof batch>) => facts({
      action: 'propose', changes: { file, card, topic, items, inspectReferences: false },
    });
    if (c.op === 'stage') {
      const { wording: w, ...topic } = c.batch;
      if (!w && !topic.items.length) throw new Error('No changes supplied.');
      const { revision } = await diff(c.batch);
      const old = c.replace && current(rows, c.replace);
      if (rows.some(row => row !== old && row.topic === topic.topic))
        throw new Error('Replace the existing topic by ID and version.');
      if (w) {
        const source = await draftSource(root, w.slug);
        const doc = VariantContentSchema.parse(parse(source.raw));
        const [section, item, bullet] = w.id.slice(7).split('/');
        const entry = doc.sections.find(s => s.id === section)?.items.find(i => i.id === item);
        const line = entry?.bullets.find(b => b.id === bullet);
        if (source.stamp !== w.stamp || doc.slug !== w.slug || line?.text !== w.before || w.before === w.value ||
            !(entry?.card_id === card || line.fact_refs?.some(r => r.card === card)))
          throw new Error('Check selected draft, card and original sentence.');
      }
      const next = review.parse({ ...c.batch, id: old?.id ?? randomUUID(), updated, cardRevision: revision, accepted: false });
      if (old) rows.splice(rows.indexOf(old), 1);
      rows.unshift(next);
      await save();
    } else if (c.op !== 'review') {
      const row = current(rows, c);
      if (c.op === 'remove') {
        rows.splice(rows.indexOf(row), 1);
        await save();
      } else if (c.op === 'fact') {
        const result = await facts({ action: 'apply', changes: {
          file: row.file, card, topic: row.topic, items: row.items, inspectReferences: false,
          closed: true, writeCard: card, revision: c.revision, approved: [c.approval], autoAdd: false,
        } });
        const written = result.results.find(r => r.status === 'written');
        if (!written) throw new Error('Refresh and review the current facts.');
        // A correction or external edit invalidates wording based on the old record.
        if (row.wording && row.cardRevision === result.revision && written.action === 'add') {
          row.cardRevision = result.savedRevision;
          await save();
        }
      } else {
        const w = row.wording;
        if (!w || row.accepted || c.slug !== w.slug || c.bullet !== w.id) throw new Error('Check wording permission.');
        if ((await diff(row)).revision !== row.cardRevision) throw new Error('Review wording against the changed card.');
        await saveDraftText(root, w.slug, await layoutStamp(root, w.slug), w);
        row.accepted = true;
        await save();
      }
    }
    return { reviews: await Promise.all(rows.map(async row => {
      const { revision, results } = await diff(row);
      return { ...row, version: version(row), revision, results };
    })) };
  }
  return (input: unknown) => {
    const { changes } = request.parse(input);
    return enqueue(() => run(changes));
  };
}
export type DeskResult = Awaited<ReturnType<ReturnType<typeof createDesk>>>;
