import { z } from 'zod';
import { digest } from './library-materials.js';
import { ClaimSchema } from './schema.js';
import type { documentUses } from './trace.js';

const label = z.string().trim().min(1).max(200);
const candidate = z.strictObject({
  key: label, action: z.enum(['add', 'refine', 'deny', 'conflict']), target: label.optional(),
  text: z.string().trim().min(1).max(4000), basis: z.string().trim().min(1).max(800),
  actor: z.enum(['self', 'ai', 'colleague', 'team', 'unknown']),
  source: z.enum(['user', 'code', 'other']), confirmed: z.boolean(),
  independent: z.boolean(), sensitive: z.boolean(),
}).refine(c => (c.action === 'add') === !c.target, 'Only existing facts require a target');

const topic = {
  file: label, card: label, topic: label, inspectReferences: z.boolean().default(false),
  items: z.array(candidate).min(1).max(32),
};
export const factRequest = z.discriminatedUnion('action', [
  z.strictObject({ action: z.literal('propose'), changes: z.strictObject(topic) }),
  z.strictObject({ action: z.literal('apply'), changes: z.strictObject({
    ...topic, revision: z.string().regex(/^[a-f0-9]{64}$/), closed: z.literal(true),
    writeCard: label, autoAdd: z.boolean().default(false), approved: z.array(label).default([]),
  }) }),
]);

type Claim = z.infer<typeof ClaimSchema>;
type Uses = Awaited<ReturnType<typeof documentUses>>;
type Request = z.infer<typeof factRequest>;

export function factDiff(request: Request, revision: string, claims: Claim[], uses: Uses | null) {
  const { card, file, topic, items } = request.changes;
  const grant = request.action === 'apply' ? request.changes : undefined;
  if (grant && grant.writeCard !== card) throw new Error('Fact permission does not cover this card');
  const normalize = (s: string) => s.normalize('NFKC').toLowerCase().replace(/\s+/g, ' ').trim();
  // Keys survive in-topic corrections. Approvals bind the exact statement and card snapshot.
  const seen = new Set<string>();
  for (const item of items) {
    if (seen.has(item.key)) throw new Error('Replace superseded candidates before submitting');
    seen.add(item.key);
  }
  return items.map(item => {
    const { key, target, action, text, basis, actor, source, confirmed, independent, sensitive } = item;
    const change = digest(JSON.stringify([card, topic, item]));
    const approval = digest(JSON.stringify([file, revision, change]));
    const id = target ?? 'gi-' + digest(JSON.stringify([card, topic, key])).slice(0, 32);
    const before = claims.find(c => c.id === id);
    const match = claims.find(c => c.id !== id && normalize(c.text) === normalize(text));
    const references = uses?.filter(r => r.card === card && r.claim === id)
      .map(({ slug, path }) => ({ slug, path })) ?? null;
    const base = { ...item, id, change, before, references, approval };
    const stop = (status: string, reason: string) => ({ ...base, status, reason, after: undefined });
    if (before?.interview_history?.some(h => h.change === change)) return stop('unchanged', 'applied');
    if (grant && grant.revision !== revision) return stop('stale', 'propose_again');
    if (target && !before) return stop('pending', 'unknown_target');
    if (!target && before) return stop('review', 'existing_id');
    if (items.some(i => i !== item && (target && i.target === target || normalize(i.text) === normalize(text))))
      return stop('review', 'overlapping_candidates');
    if (action !== 'conflict' && (source !== 'user' || !confirmed || (actor !== 'self' && action !== 'deny')))
      return stop('pending', 'unverified_attribution');
    if (match && (action === 'add' || action === 'refine'))
      return { ...stop(match.subject === 'self' && match.verification === 'user_confirmed' ? 'unchanged' : 'review',
        'existing_text'), existing: match.id };
    if (action === 'refine' && (before?.subject !== 'self' || ['rejected', 'conflicting'].includes(before.verification)))
      return stop('review', 'resolve_attribution_or_dispute');
    if (action === 'refine' && before?.text === text && before.verification === 'user_confirmed')
      return stop('unchanged', 'existing_text');
    const contested = action === 'conflict' || action === 'deny';
    const after: Claim = {
      ...before, id, subject: before?.subject ?? 'self', text: contested ? before!.text : text,
      verification: action === 'deny' ? 'rejected' : action === 'conflict' ? 'conflicting' : 'user_confirmed',
      interview_history: [...(before?.interview_history ?? []),
        { change, action, actor, source, statement: text, basis, previous: before?.text }],
    };
    const automatic = action === 'add' && independent && !sensitive;
    const accepted = grant && (automatic && grant.autoAdd || grant.approved.includes(approval));
    return { ...base, after, status: accepted ? 'written' : automatic ? 'eligible' : 'review' };
  });
}
