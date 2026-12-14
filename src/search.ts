import { checkEvidence } from './cards.js';
import { semanticScores } from './semantic.js';
import { z } from 'zod';
import { fold, withIndex } from './card-index.js';
import { ClaimSchema } from './schema.js';

const filter = z.string().trim().min(1).max(128).optional();
export const searchSchema = z.strictObject({
  query: z.string().trim().min(1).max(256).optional(),
  semantic: z.boolean().optional().describe('Verified claims, default self. Opt-in local Granite or lexical fallback.'),
  cards: z.array(z.string().min(1).max(255)).min(1).max(24).optional().describe('Exact selected .md filenames. Claims only; no other cards.'),
  sources: z.array(z.string().min(1).max(512)).min(1).max(48).optional().describe('Allowed raw references for scoped semantic checks only.'),
  type: filter, tag: filter, date: filter,
  subject: ClaimSchema.shape.subject.optional(),
  verification: ClaimSchema.shape.verification.removeDefault().optional(),
  limit: z.int().min(1).max(10).optional(), offset: z.int().nonnegative().optional(),
});

function snippet(text: string, terms: string[]) {
  const clean = text.replace(/\s+/g, ' ').trim();
  if (clean.length <= 180) return clean;
  const normalized = fold(clean);
  const hits = terms.map(term => normalized.indexOf(term)).filter(i => i >= 0);
  const from = hits.length ? Math.max(0, Math.min(...hits, clean.length - 140) - 40) : 0;
  return (from ? '…' : '') + clean.slice(from, from + 180) + (from + 180 < clean.length ? '…' : '');
}

export async function searchCards(root: string, input: unknown) {
  const options = searchSchema.parse(input);
  const { cards, sources, semantic, query, type, tag, date, subject, verification, limit = 5, offset = 0 } = options;
  if (sources && !(cards && semantic)) throw new Error('Source permissions require selected cards and semantic search.');
  if (cards && semantic && !sources) throw new Error('Scoped semantic checks require approved sources. Use exact search to see cited references first.');
  if (!cards && !query && !type && !tag && !date && !subject && !verification) {
    throw new Error('Provide a search query or filter.');
  }
  if (semantic && !query) throw new Error('Provide a query for semantic search.');
  const terms = query ? [...new Set(fold(query).split(/\s+/))] : [];
  if (terms.length > 12) throw new Error('Use at most 12 search terms.');
  const where: string[] = [];
  const params: string[] = [];
  function requireMatch(condition: string, value: string) {
    where.push(condition);
    params.push(value);
  }
  // FTS5 trigram cannot match 1-2 characters. Quote every longer token as a
  // literal, not an FTS operator. All terms must match the same note or claim.
  const longer = terms.filter(term => [...term].length >= 3);
  if (longer.length) requireMatch('words MATCH ?', longer.map(term => '"' + term.replaceAll('"', '""') + '"').join(' AND '));
  for (const term of terms) {
    if ([...term].length < 3) requireMatch('instr(words.content, ?) > 0', term);
  }
  const termConditions = where.length;
  const termValues = params.length;
  if (cards) where.push("e.claim_id IS NOT NULL");
  if (semantic) {
    if (!subject) requireMatch('e.subject = ?', 'self');
    where.push("e.verification IN ('user_confirmed','source_supported')",
      "(m.valid_until IS NULL OR m.valid_until >= date('now'))",
      'EXISTS (SELECT 1 FROM evidence v WHERE v.entry=e.row_id)');
  }
  if (type) requireMatch('c.type = ?', type);
  if (tag) requireMatch('EXISTS (SELECT 1 FROM json_each(c.tags) WHERE value = ?)', fold(tag));
  if (date) requireMatch('instr(c.date, ?) > 0', date);
  if (subject) requireMatch('e.subject = ?', subject);
  if (verification) requireMatch('e.verification = ?', verification);
  else where.push("(e.verification IS NULL OR e.verification != 'rejected')");

  const { result, recovered } = await withIndex(root, false, db => {
    const select = `
      SELECT c.file, c.id, c.title, c.type, c.date, e.row_id, e.claim_id, e.text, e.subject, e.verification,
        m.valid_until, m.valid_until < date('now') expired,
        EXISTS(SELECT 1 FROM relationships r WHERE r.kind='conflicts_with' AND
          ((r.file=e.file AND r.claim=e.claim_id) OR (r.target=c.id AND r.target_claim=e.claim_id))) disputed
      FROM words JOIN entries e ON e.row_id = words.rowid JOIN cards c ON c.file = e.file
      LEFT JOIN claim_metadata m ON m.entry = e.row_id
      WHERE `;
    const maxCandidates = 500;
    const order = ` ORDER BY ${longer.length ? 'words.rank,' : ''} c.file,e.claim_id`;
    const lexical = db.prepare(select + where.join(' AND ') + order + ' LIMIT ? OFFSET ?')
      .all(...params, semantic ? maxCandidates + 1 : limit + 1, semantic ? 0 : offset);
    const refs = db.prepare('SELECT source,page FROM evidence WHERE entry=? ORDER BY rowid');
    const hydrate = (row: typeof lexical[number]) => Object.assign(row, {
      evidence: row.claim_id ? refs.all(row.row_id) : [],
    });
    if (!semantic) return { rows: lexical.map(hydrate), ids: [], overflow: false };
    const pool = db.prepare(select + where.slice(termConditions).join(' AND ') +
      ' ORDER BY c.file,e.claim_id LIMIT ?').all(...params.slice(termValues), maxCandidates + 1);
    const overflow = pool.length > maxCandidates;
    return { rows: (overflow ? lexical : pool).slice(0, maxCandidates).filter(r => !r.disputed).map(hydrate),
      ids: lexical.map(row => row.row_id), overflow };
  }, cards);
  let rows = result.rows;
  let mode: string | undefined;
  const order = new Map(result.ids.map((id, i) => [id, i]));
  if (semantic) {
    // Validate actual paths/pages before ranking. A score is never proof of contribution.
    const counts = new Map<string, number>();
    const eligible = [];
    for (const row of rows) {
      if (sources && !row.evidence.every(ref => sources.includes(String(ref.source)))) continue;
      try {
        for (const ref of row.evidence) await checkEvidence(root,
          { source: String(ref.source), ...(ref.page !== null && { page: Number(ref.page) }) }, counts);
        eligible.push(row);
      } catch { /* Missing or invalid sources are not eligible for either channel. */ }
    }
    const lexical = eligible.filter(r => order.has(r.row_id))
      .sort((a, b) => order.get(a.row_id)! - order.get(b.row_id)!);
    const pool = eligible.filter(r => !order.has(r.row_id));
    rows = lexical;
    mode = result.overflow ? 'lexical_candidate_limit' : 'lexical_only';
    if (!result.overflow && pool.length) {
      try {
        const scores = await semanticScores(root, query!, pool.map(r => String(r.text).slice(0, 4096)));
        // Exact hits take precedence. Cutoff calibrated on a separate synthetic query set.
        const extra = pool.map((row, i) => ({ row, score: scores[i] }))
          .filter(hit => hit.score >= 0.775).sort((a, b) => b.score - a.score);
        rows = [...lexical, ...extra.map(hit => hit.row)];
        mode = 'granite_cpu';
      } catch { mode = 'lexical_fallback'; }
    }
    rows = rows.slice(offset);
  }
  const results = [];
  let bytes = 0;
  for (const row of rows.slice(0, limit)) {
    const { file, id, title, type, date, row_id, claim_id, text, subject, verification } = row;
    const evidence = row.evidence;
    const entry = {
      file, id, title: snippet(String(title), terms), type, date, snippet: snippet(String(text), terms),
      ...(semantic && { match: order.has(row_id) ? 'lexical' : 'semantic_candidate' }),
      ...(claim_id ? { claim_id, subject, verification, evidence: evidence.slice(0, 2),
        ...(row.disputed ? { explicit_conflict: true } : {}),
        ...(row.valid_until && { valid_until: row.valid_until, expired: Boolean(row.expired) }),
        ...(evidence.length > 2 && { more_evidence: true }) } : { kind: 'unverified_note' }),
    };
    bytes += Buffer.byteLength(JSON.stringify(entry)) + 1;
    if (bytes > 3400) {
      if (!results.length) throw new Error('Search hit metadata is too large; inspect the source card locally.');
      break;
    }
    results.push(entry);
  }
  const more = rows.length > results.length;
  return { results, more, ...(cards && { scope: 'selected_cards_only' }), ...(more && { next_offset: offset + results.length }),
    ...(mode && { mode }), ...(recovered && { cache_rebuilt: true }) };
}
