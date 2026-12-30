import { createHash } from 'node:crypto';
import { createReadStream } from 'node:fs';
import { lstat } from 'node:fs/promises';
import { join } from 'node:path';
import type { DatabaseSync } from 'node:sqlite';
import { withIndex } from './card-index.js';
import { checkEvidence } from './cards.js';
import { resolveRawFile } from './raw-extract.js';
import type { Evidence, VariantContent } from './schema.js';
import { VariantContentSchema } from './schema.js';
import { readYaml } from './typst.js';
import { listVariants } from './workspace.js';

type Use = { slug: string; path: string; card: string; claim: string; subject: string; fingerprint?: string };
type Link = {
  card: string; kind: string; claim: string; target: string; target_claim: string;
  from_type: string; to_type: string | null; from_subject: string | null; to_subject: string | null;
};
type Fact = {
  card: string; claim: string; subject: string; verification: string; valid_until: string | null;
  kind: string | null; text: string; evidence: Evidence[];
};

function references({ slug, sections }: VariantContent) {
  const uses: Use[] = [];
  for (const section of sections) for (const item of section.items) for (const bullet of item.bullets) {
    const path = [section.id, item.id, bullet.id].join('/');
    for (const ref of bullet.fact_refs ?? []) uses.push({ slug, path, ...ref });
  }
  return uses;
}

// Entity and fact edges are durable in the source cards. Build the document join
// for this request only: removed variants never leave stale uses in the cache.
function graph(db: DatabaseSync, uses: Use[], selected: boolean) {
  db.exec(`CREATE TEMP TABLE uses(slug TEXT, path TEXT, card TEXT, claim TEXT,
    subject TEXT, fingerprint TEXT, PRIMARY KEY(slug, path, card, claim))`);
  const add = db.prepare('INSERT INTO uses VALUES(?,?,?,?,?,?)');
  for (const ref of uses) add.run(ref.slug, ref.path, ref.card, ref.claim, ref.subject, ref.fingerprint ?? null);
  db.exec('CREATE INDEX temp.used_facts ON uses(card, claim)');
  const links = db.prepare(`SELECT a.id card, r.kind, r.claim, r.target, r.target_claim,
    a.type from_type, b.type to_type, x.subject from_subject, y.subject to_subject
    FROM relationships r JOIN cards a ON a.file=r.file LEFT JOIN cards b ON b.id=r.target
    LEFT JOIN entries x ON x.file=a.file AND x.claim_id=r.claim
    LEFT JOIN entries y ON y.file=b.file AND y.claim_id=r.target_claim
    ${selected ? `WHERE EXISTS (SELECT 1 FROM uses u WHERE
        (a.id=u.card AND (r.claim='' OR u.claim=r.claim)) OR
        (b.id=u.card AND (r.target_claim='' OR u.claim=r.target_claim)))` : ''}
    ORDER BY a.id,r.kind,r.claim,r.target,r.target_claim`).all() as Link[];
  const rows = db.prepare(`SELECT c.id card, e.claim_id claim, e.subject,e.text,e.verification,
    m.kind,m.valid_until,e.row_id FROM claim_metadata m JOIN entries e ON e.row_id=m.entry
    JOIN cards c ON c.file=e.file
    ${selected ? 'WHERE EXISTS (SELECT 1 FROM uses u WHERE u.card=c.id AND u.claim=e.claim_id)' : ''}
    ORDER BY c.id,e.claim_id`).all();
  const refs = db.prepare('SELECT source,page FROM evidence WHERE entry=? ORDER BY rowid');
  const facts = rows.map(({ row_id, ...row }) => ({ ...row, evidence: refs.all(row_id)
    .map(({ source, page }) => ({ source, ...(page !== null && { page }) })) })) as Fact[];
  return { links, facts };
}

function linkIssue(link: Link) {
  const { card, target, from_type, to_type, from_subject, to_subject, claim, target_claim, kind } = link;
  if (!to_type) return 'missing_target';
  if (card === target && claim === target_claim) return 'self_reference';
  if (claim && (!from_subject || !to_subject)) return 'missing_claim';
  switch (kind) {
    case 'publication': return from_type === 'project' && to_type === 'publication' ? null : 'invalid_publication';
    case 'practiced_in': return from_type === 'skill_group' && ['experience', 'project', 'education'].includes(to_type)
      ? null : 'invalid_experience';
    case 'contributed_to': return from_subject === 'self' && to_subject === 'team' ? null : 'invalid_contribution';
    case 'conflicts_with': return 'explicit_conflict';
  }
}

async function checksum(path: string) {
  const hash = createHash('sha256');
  for await (const chunk of createReadStream(path)) hash.update(chunk);
  return hash.digest('hex');
}

const key = (card: string, claim: string) => JSON.stringify([card, claim]);

// Only document metadata is returned. Library can show uses even when source PDFs are offline.
export async function documentUses(root: string, slug?: string) {
  if (!(await lstat(join(root, 'variants'))).isDirectory()) throw new Error('Expected a local variants directory');
  const slugs = await listVariants(root);
  if (slug !== undefined && !slugs.includes(slug)) throw new Error('Unknown variant');
  const uses: Use[] = [];
  for (const name of slug === undefined ? slugs : [slug]) {
    if (!(await lstat(join(root, 'variants', name, 'content.yaml'))).isFile()) throw new Error('Expected a local content.yaml');
    const data = VariantContentSchema.parse(await readYaml(join(root, 'variants', name, 'content.yaml')));
    if (data.slug !== name) throw new Error(`Variant slug must match directory: ${name}`);
    uses.push(...references(data));
  }

  return uses;
}

// Explicit local audit only. Never rewrite the text, attribution or saved fingerprint.
export async function trace(root: string, slug?: string) {
  return auditClaims(root, await documentUses(root, slug), slug);
}

export async function auditClaims(root: string, uses: Use[] = [], slug?: string) {
  const { result: { links, facts } } = await withIndex(root, false, db => graph(db, uses, slug !== undefined));
  const review: { location: string; reason: string }[] = [];
  const conflicts = new Set<string>();
  for (const link of links) {
    const issue = linkIssue(link);
    if (!issue) continue;
    const { card, claim, kind, target, target_claim } = link;
    review.push({ location: `${card}/${claim} ${kind} ${target}/${target_claim}`, reason: issue });
    if (issue === 'explicit_conflict') {
      conflicts.add(key(card, claim));
      conflicts.add(key(target, target_claim));
    }
  }

  const counts = new Map<string, number>();
  const hashes = new Map<string, string>();
  const current = new Map<string, { fingerprint?: string; subject: string; issues: string[] }>();
  const claims = [];
  const today = new Date().toISOString().slice(0, 10);
  for (const fact of facts) {
    const { card, claim, subject, verification, valid_until, evidence } = fact;
    const issues: string[] = [];
    if (!['user_confirmed', 'source_supported'].includes(verification)) issues.push(verification);
    if (valid_until && valid_until < today) issues.push('expired');
    if (conflicts.has(key(card, claim))) issues.push('explicit_conflict');
    const files: string[] = [];
    for (const ref of evidence) {
      try {
        await checkEvidence(root, ref, counts);
        if (!hashes.has(ref.source)) {
          const { path } = await resolveRawFile(root, ref.source);
          hashes.set(ref.source, await checksum(path));
        }
        files.push(hashes.get(ref.source)!);
      } catch {
        issues.push(`invalid_evidence: ${ref.source}`);
      }
    }
    // Fixed field order, independent of YAML formatting, filenames of cards and SQLite row IDs.
    const fingerprint = files.length === evidence.length
      ? createHash('sha256').update(JSON.stringify([card, claim, subject, verification,
        valid_until, fact.kind, fact.text, evidence, files])).digest('hex') : undefined;
    current.set(key(card, claim), { fingerprint, subject, issues });
    claims.push({ card, claim, subject, verification, valid_until, evidence, fingerprint, issues });
    if (slug === undefined) {
      for (const reason of issues) if (reason !== 'rejected') review.push({ location: card + '/' + claim, reason });
    }
  }

  const documents = uses.map(({ slug, path, card, claim, subject, fingerprint }) => {
    const fact = current.get(key(card, claim));
    const issues = fact ? [...fact.issues] : ['missing_claim'];
    if (fact && fact.subject !== subject) issues.push('subject_changed');
    if (fact && !fingerprint) issues.push('not_reviewed');
    else if (fact?.fingerprint && fact.fingerprint !== fingerprint) issues.push('source_changed');
    for (const reason of issues) review.push({ location: `${slug}/${path} → ${card}/${claim}`, reason });
    return { slug, path, card, claim, subject, issues };
  });
  return { relationships: links, claims, documents, review };
}
