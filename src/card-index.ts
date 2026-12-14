import { createHash, randomUUID } from 'node:crypto';
import { existsSync, lstatSync, mkdirSync, renameSync } from 'node:fs';
import { readFile } from 'node:fs/promises';
import { join } from 'node:path';
import type { DatabaseSync } from 'node:sqlite';
import { parseCard } from './cards.js';
import type { Claim } from './schema.js';
import { cardFiles, cardParts, cardTitle } from './workspace.js';

const application = 0x464f4c31; // FOL1, disposable cache only
const tables = `
  CREATE TABLE cards (
    file TEXT PRIMARY KEY, hash TEXT NOT NULL, id TEXT UNIQUE, title TEXT, type TEXT,
    date TEXT, tags TEXT NOT NULL
  );
  CREATE TABLE entries (
    row_id INTEGER PRIMARY KEY, file TEXT NOT NULL REFERENCES cards ON DELETE CASCADE,
    text TEXT, claim_id TEXT, subject TEXT, verification TEXT, UNIQUE(file, claim_id)
  );
  CREATE TABLE claim_metadata (
    entry INTEGER PRIMARY KEY REFERENCES entries ON DELETE CASCADE, kind TEXT, valid_until TEXT
  );
  CREATE TABLE relationships (
    file TEXT NOT NULL REFERENCES cards ON DELETE CASCADE, kind TEXT NOT NULL, claim TEXT NOT NULL,
    target TEXT NOT NULL, target_claim TEXT NOT NULL, PRIMARY KEY(file,kind,claim,target,target_claim)
  );
  CREATE INDEX by_target ON relationships(target, target_claim);
  CREATE TABLE evidence (
    entry INTEGER NOT NULL REFERENCES entries ON DELETE CASCADE, source TEXT NOT NULL, page INTEGER
  );
  CREATE INDEX by_entry ON evidence(entry);
  CREATE INDEX by_type ON cards(type);
  CREATE INDEX by_verification ON entries(verification);
  CREATE VIRTUAL TABLE words USING fts5(content, tokenize=trigram);
  CREATE TRIGGER forget AFTER DELETE ON entries BEGIN DELETE FROM words WHERE rowid = old.row_id; END;
  PRAGMA application_id = ${application};
  PRAGMA user_version = 1;
`;

export const fold = (text: string) => text.normalize('NFKC').toLowerCase();

async function readSources(root: string, selected?: string[]) {
  if (lstatSync(join(root, 'cards')).isSymbolicLink()) throw new Error('Expected a local cards directory');
  const sources = new Map<string, { hash: string; markdown: string }>();
  // A scoped request must not refresh the persistent, vault-wide index, read
  // other cards, or surface their parse errors. Match exact directory entries.
  const names = await cardFiles(root);
  const files = selected ? [...new Set(selected)] : names;
  for (const file of files) {
    if (selected) {
      if (!names.includes(file)) throw new Error('Selected card not found. Check the exact .md filename.');
      const stat = lstatSync(join(root, 'cards', file));
      if (!stat.isFile() || stat.nlink !== 1) throw new Error('Selected card must be a regular unlinked file.');
    }
    const markdown = await readFile(join(root, 'cards', file), 'utf8');
    sources.set(file, { markdown, hash: createHash('sha256').update(markdown).digest('hex') });
  }
  return sources;
}

function synchronize(db: DatabaseSync, sources: Awaited<ReturnType<typeof readSources>>) {
  const changed = new Map(sources);
  const remove = db.prepare('DELETE FROM cards WHERE file=?');
  // Remove old identities before inserting: two cards may exchange filenames.
  for (const row of db.prepare('SELECT file, hash FROM cards').all()) {
    const file = String(row.file);
    if (sources.get(file)?.hash === row.hash) changed.delete(file);
    else remove.run(file);
  }
  if (!changed.size) return 0;
  const addCard = db.prepare('INSERT INTO cards VALUES(?,?,?,?,?,?,?)');
  const addEntry = db.prepare('INSERT INTO entries(file,text,claim_id,subject,verification) VALUES(?,?,?,?,?)');
  const addMetadata = db.prepare('INSERT INTO claim_metadata VALUES(?,?,?)');
  const addRelation = db.prepare('INSERT INTO relationships VALUES(?,?,?,?,?)');
  const addRef = db.prepare('INSERT INTO evidence VALUES(?,?,?)');
  const addWords = db.prepare('INSERT INTO words(rowid,content) VALUES(?,?)');
  const duplicate = db.prepare('SELECT file FROM cards WHERE id=?');
  for (const [file, { hash, markdown }] of changed) {
    let card;
    try {
      card = parseCard(markdown);
    } catch (error) {
      throw new Error(`${file}: ${(error as Error).message}`);
    }
    if (card && duplicate.get(card.id)) throw new Error(`${file}: duplicate card ID ${card.id}`);
    const { body } = cardParts(markdown);
    const title = cardTitle(body, file);
    const tags = (card?.tags ?? []).map(fold);
    addCard.run(file, hash, card?.id ?? null, title, card?.type ?? null, card?.date ?? null, JSON.stringify(tags));
    for (const link of card?.relationships ?? []) {
      addRelation.run(file, link.kind, 'claim' in link ? link.claim : '', link.target,
        'target_claim' in link ? link.target_claim : '');
    }
    function add(text: string, keywords: string[], claim?: Claim) {
      const { lastInsertRowid } = addEntry.run(file, text, claim?.id ?? null,
        claim?.subject ?? null, claim?.verification ?? null);
      if (claim) addMetadata.run(lastInsertRowid, claim.type ?? null, claim.valid_until ?? null);
      for (const ref of claim?.evidence ?? []) {
        addRef.run(lastInsertRowid, ref.source, ref.page ?? null);
        keywords.push(ref.source);
      }
      addWords.run(lastInsertRowid, fold([text, ...keywords].join('\n')));
    }
    // A card note is not a claim. Never match a claim solely because its parent title matched.
    const publication = card?.type === 'publication' ? [...card.authors, card.venue ?? '', card.status] : [];
    add(body, [file, card?.id ?? '', ...tags, ...publication, ...(card?.raw_refs ?? [])]);
    for (const claim of card?.claims ?? []) add(claim.text, [claim.id, claim.type ?? ''], claim);
  }
  return changed.size;
}

class DamagedIndex extends Error {}

function prepareIndex(db: DatabaseSync, rebuild: boolean) {
  const owner = db.prepare('PRAGMA application_id').get()?.application_id;
  if (owner !== application) {
    if (owner !== 0 || db.prepare('SELECT 1 FROM sqlite_schema').get()) {
      throw new Error('Unrecognized SQLite database in the search cache; move it aside manually.');
    }
    db.exec(tables);
    return;
  }
  const version = db.prepare('PRAGMA user_version').get()?.user_version;
  if (version !== 0 && version !== 1) throw new Error('Newer search cache format; update FolioMCP.');
  if (rebuild || version === 0) {
    db.exec('DROP TABLE IF EXISTS relationships; DROP TABLE IF EXISTS claim_metadata; ' +
      'DROP TABLE IF EXISTS words; DROP TABLE IF EXISTS evidence; DROP TABLE IF EXISTS entries; DROP TABLE IF EXISTS cards;');
    db.exec(tables);
    return;
  }
  if (db.prepare('PRAGMA quick_check(1)').get()?.quick_check !== 'ok' ||
    db.prepare(`SELECT count(*) n FROM sqlite_schema WHERE type='table'
      AND name IN ('words','entries','cards','evidence','claim_metadata','relationships')`).get()?.n !== 6) {
    throw new DamagedIndex();
  }
  db.exec("INSERT INTO words(words) VALUES('integrity-check')");
}

function cachePath(root: string) {
  const dir = join(root, '.folio');
  mkdirSync(dir, { recursive: true });
  if (lstatSync(dir).isSymbolicLink()) throw new Error('Expected a local .folio directory');
  const path = join(dir, 'search-v1.sqlite');
  for (const suffix of ['', '-wal', '-shm', '-journal']) {
    const stat = lstatSync(path + suffix, { throwIfNoEntry: false });
    if (stat && (!stat.isFile() || stat.nlink !== 1)) throw new Error('Expected an unlinked local search cache');
  }
  return path;
}

// Reading and hashing catches same-size edits even under coarse timestamps. All DB
// work then runs synchronously inside one transaction; only changed cards are parsed.
export async function withIndex<T>(root: string, rebuild: boolean, query: (db: DatabaseSync) => T, selected?: string[]) {
  const { DatabaseSync } = await import('node:sqlite');
  const sources = await readSources(root, selected);
  const path = selected ? ':memory:' : cachePath(root);
  function run() {
    const db = new DatabaseSync(path);
    try {
      db.exec('PRAGMA foreign_keys=ON; PRAGMA busy_timeout=1500; BEGIN IMMEDIATE');
      prepareIndex(db, rebuild);
      const indexed = synchronize(db, sources);
      const result = query(db);
      db.exec('COMMIT');
      return { result, indexed, files: sources.size };
    } finally {
      db.close(); // Roll back on malformed or duplicate sources, never serve stale answers.
    }
  }
  try {
    return { ...run(), recovered: false };
  } catch (error) {
    if (selected) throw error;
    const code = (error as { errcode?: number }).errcode;
    // Only corruption or SQLITE_NOTADB. Never treat locking, permissions or source errors as damage.
    if (!(error instanceof DamagedIndex) && (code === undefined || ![11, 26].includes(code & 255))) throw error;
    if (['-wal', '-shm', '-journal'].some(suffix => existsSync(path + suffix))) {
      throw new Error('Search cache has recovery sidecars; close other clients and inspect .folio before retrying.');
    }
    renameSync(path, `${path}.damaged-${randomUUID()}`);
    return { ...run(), recovered: true };
  }
}
