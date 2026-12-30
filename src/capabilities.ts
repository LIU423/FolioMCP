import { randomUUID } from 'node:crypto';
import { lstat, mkdir, readFile, readdir } from 'node:fs/promises';
import { join } from 'node:path';
import { z } from 'zod';
import type { LibraryCard } from './library.js';
import { digest } from './library-materials.js';
import { atomicWrite } from './storage.js';
import { auditClaims } from './trace.js';

const id = z.string().min(1).max(500);
const stamp = z.string().regex(/^[a-f0-9]{64}$/);
const item = { card: id, claim: id };
const contributionStage = z.enum(['organized_feedback', 'recommended', 'decided', 'other']);
const source = z.strictObject({ ...item, fingerprint: stamp, stage: contributionStage, use_as: z.enum(['support', 'context']) });
const review = z.strictObject({ fingerprint: stamp, sources: z.array(source).max(30) });
const capabilityRequest = z.discriminatedUnion('op', [
  z.strictObject({ op: z.literal('view'), ...item }),
  z.strictObject({ op: z.literal('review'), consent: z.literal(true), ...item, ...review.shape }),
]);
const assessment = z.strictObject({
  task: z.string().trim().min(1).max(2000),
  assistance: z.string().trim().min(1).max(2000),
  date: z.iso.date(),
});
const privateRequest = z.discriminatedUnion('op', [
  z.strictObject({ op: z.literal('list') }),
  z.strictObject({ op: z.literal('save'), consent: z.literal(true), ...assessment.shape }),
]);
const key = ({ card, claim }: { card: string; claim: string }) => JSON.stringify([card, claim]);

async function localDirectory(path: string) {
  await mkdir(path).catch(error => {
    if (error.code !== 'EEXIST') throw error;
  });
  if (!(await lstat(path)).isDirectory()) throw new Error('Expected a local directory');
}

async function readRecord<T>(path: string, schema: z.ZodType<T>) {
  try {
    if (!(await lstat(path)).isFile()) throw new Error('Expected a local record');
    return schema.parse(JSON.parse(await readFile(path, 'utf8')));
  } catch (error) {
    if ((error as NodeJS.ErrnoException).code === 'ENOENT') return undefined;
    throw error;
  }
}

export function createCapabilities(root: string, list: () => Promise<{ cards: LibraryCard[] }>) {
  async function directory(name: string) {
    const local = join(root, '.folio');
    await localDirectory(local);
    const path = join(local, name);
    await localDirectory(path);
    return path;
  }

  async function capability(input: unknown) {
    const request = capabilityRequest.parse(input);
    const rows = (await list()).cards.filter(row => row.card && !row.issue);
    const group = rows.find(row => row.card?.id === request.card && row.card.type === 'skill_group');
    const ability = group?.card?.claims?.find(claim => claim.id === request.claim);
    if (!ability) throw new Error('Capability claim not found');
    const fingerprint = digest(JSON.stringify(ability));
    const path = join(await directory('capability-reviews'), digest(key(request)) + '.json');
    const reviewed = await readRecord(path, review);
    const byCard = new Map(rows.map(row => [row.card!.id, row]));
    const { claims } = await auditClaims(root);
    const candidates = claims.flatMap(fact => {
      const row = byCard.get(fact.card);
      const claim = row?.card?.claims?.find(claim => claim.id === fact.claim);
      return row && claim && row.card?.type !== 'skill_group' ? [{
        card: fact.card, claim: fact.claim, file: row.file, title: row.title,
        text: claim.text, subject: claim.subject, issues: fact.issues, fingerprint: fact.fingerprint,
      }] : [];
    });
    const sourcesById = new Map(candidates.map(fact => [key(fact), fact]));
    const resolve = (ref: z.infer<typeof source>) => {
      const fact = sourcesById.get(key(ref));
      const issues = fact ? [...fact.issues] : ['missing_claim'];
      if (fact && fact.fingerprint !== ref.fingerprint) issues.push('source_changed');
      return { ...ref, fact, issues, supports: !issues.length && ref.use_as === 'support' && fact?.subject === ability.subject };
    };
    let current = reviewed;
    if (request.op === 'review') {
      if (request.fingerprint !== fingerprint) throw new Error('Capability changed. Refresh before reviewing.');
      if (new Set(request.sources.map(key)).size !== request.sources.length ||
          request.sources.some(ref => {
            const evidence = resolve(ref);
            return evidence.issues.length || (ref.use_as === 'support' && !evidence.supports);
          })) {
        throw new Error('Evidence is stale, duplicated or has different attribution. Refresh or record it as context.');
      }
      current = { fingerprint, sources: request.sources };
      await atomicWrite(path, JSON.stringify(current));
    }
    const invalidAbility = ['rejected', 'outdated', 'conflicting'].includes(ability.verification) ||
      Boolean(ability.valid_until && ability.valid_until < new Date().toISOString().slice(0, 10));
    const abilityNeedsReview = Boolean(current && current.fingerprint !== fingerprint) || invalidAbility;
    const sources = current?.sources.map(ref => {
      const evaluated = resolve(ref);
      return { ...evaluated, supports: !abilityNeedsReview && evaluated.supports };
    }) ?? [];
    const status: 'review_required' | 'supported' | 'insufficient' =
      abilityNeedsReview || sources.some(ref => ref.issues.length)
        ? 'review_required' : sources.some(ref => ref.supports) ? 'supported' : 'insufficient';
    return { fingerprint, status, sources, candidates: candidates.filter(fact => !fact.issues.length) };
  }

  async function privateAssessments(input: unknown) {
    const request = privateRequest.parse(input);
    const folder = await directory('private-assessments');
    if (request.op === 'save') {
      const record = assessment.parse({ task: request.task, assistance: request.assistance, date: request.date });
      await atomicWrite(join(folder, randomUUID() + '.json'), JSON.stringify(record));
      return { saved: true };
    }
    const files = await readdir(folder, { withFileTypes: true });
    const records = await Promise.all(files.filter(file => file.isFile() && file.name.endsWith('.json'))
      .map(file => readRecord(join(folder, file.name), assessment)));
    return records.filter(record => record !== undefined).sort((a, b) => b.date.localeCompare(a.date));
  }

  return { capability, privateAssessments };
}

export type CapabilityDetail = Awaited<ReturnType<ReturnType<typeof createCapabilities>['capability']>>;
export type PrivateAssessment = z.infer<typeof assessment>;
export type ContributionStage = z.infer<typeof contributionStage>;
