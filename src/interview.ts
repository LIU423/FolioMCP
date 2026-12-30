import { randomUUID } from 'node:crypto';
import { readFile, unlink } from 'node:fs/promises';
import { join } from 'node:path';
import { z } from 'zod';
import { atomicWrite } from './storage.js';

const line = z.string().trim().min(1).max(400);
const items = z.array(line).max(32);
const summary = z.strictObject({
  topic: line.optional(), next: line.optional(), statements: items.optional(),
  pending: items.optional(), skipped: items.optional(), denied: items.optional(),
});
function removeClosedQuestions(progress: z.infer<typeof summary>) {
  const closed = new Set([...(progress.skipped ?? []), ...(progress.denied ?? [])]);
  if (progress.next && closed.has(progress.next)) delete progress.next;
  if (progress.pending) progress.pending = progress.pending.filter(item => !closed.has(item));
}

const record = z.strictObject({
  id: z.uuidv4(), revision: z.int().positive(),
  state: z.enum(['active', 'paused', 'ended', 'revoked']),
  scope: items, progress: summary, previous: summary.optional(),
});

const requestSchema = z.strictObject({
  action: z.enum(['create', 'read', 'save', 'pause', 'resume', 'end', 'exclude', 'undo', 'revoke', 'delete']),
  id: z.uuidv4().optional(), revision: z.int().positive().optional(),
  consent: z.boolean().optional(), scope: items.optional(), progress: summary.optional(),
});

type Session = z.infer<typeof record>;
type Request = z.infer<typeof requestSchema>;

// Keep discovery compact. Validate all fields against the strict schema before I/O.
export const interviewSchema = z.strictObject({
  action: z.enum([...requestSchema.shape.action.options, 'propose', 'apply', 'desk', 'capability']), changes: z.looseObject({}).optional(), id: z.string().optional(), revision: z.number().optional(),
  consent: z.boolean().optional(), scope: z.array(z.string()).optional(), progress: z.looseObject({}).optional(),
});

function view({ previous, ...session }: Session) {
  return { ...session, canUndo: !!previous };
}

function update(session: Session, { action, progress, consent }: Request) {
  if (action === 'exclude') {
    // Only allow removing entries. Never keep a backup containing excluded material.
    if (!progress) throw new Error('Provide the retained summary.');
    for (const [key, value] of Object.entries(progress)) {
      const old = session.progress[key as keyof typeof progress];
      if (Array.isArray(value) ? !Array.isArray(old) || value.some(item => !old.includes(item)) : value !== old)
        throw new Error('Exclusion can only remove existing entries.');
    }
    session.progress = progress;
    delete session.previous;
    return;
  }
  if (session.state === 'revoked') throw new Error('Progress consent revoked.');
  if (action === 'revoke' || action === 'end') {
    session.state = action === 'revoke' ? 'revoked' : 'ended';
    delete session.previous;
    return;
  }
  if (session.state === 'ended') throw new Error('Interview ended.');
  if (action === 'undo' && session.previous) {
    session.progress = session.previous;
    delete session.previous;
  } else if (action === 'resume' && consent) {
    session.state = 'active';
  } else if (action === 'pause' && session.state === 'active') {
    session.state = 'paused';
  } else if (action === 'save' && session.state === 'active' && progress && Object.keys(progress).length) {
    const old = session.progress;
    session.previous = old;
    session.progress = { ...old, ...progress };
    for (const key of ['skipped', 'denied'] as const) {
      if (progress[key]) session.progress[key] = items.parse([...new Set([...(old[key] ?? []), ...progress[key]])]);
    }
    removeClosedQuestions(session.progress);
  } else throw new Error('Check state, progress and consent before continuing.');
}

async function handle(root: string, request: Request) {
  const { action, id, revision, consent, scope, progress } = request;
  const file = (key: string) => join(root, '.folio', 'interviews', key + '.json');
  if (action === 'create') {
    if (id || revision) throw new Error('Create assigns a new ID.');
    if (!consent) return { state: 'chat_only', saved: false };
    const session = record.parse({ id: randomUUID(), revision: 1, state: 'active', scope: scope ?? [], progress: progress ?? {} });
    removeClosedQuestions(session.progress);
    await atomicWrite(file(session.id), JSON.stringify(session));
    return view(session);
  }
  if (!id || scope || (progress && action !== 'save' && action !== 'exclude'))
    throw new Error('Supply the session ID. Scope is fixed and only save/exclude accept progress.');
  if (consent === false || (['read', 'resume', 'delete'].includes(action) && !consent))
    throw new Error('Explicit permission required.');
  const path = file(id);
  let session: Session;
  try {
    session = record.parse(JSON.parse(await readFile(path, 'utf8')));
  } catch {
    throw new Error('Private session unavailable.');
  }
  if (session.id !== id) throw new Error('Session ID mismatch.');
  if (action === 'read') return view(session);
  if (revision !== session.revision) throw new Error('Current revision required.');
  if (action === 'delete') {
    await unlink(path);
    return { id, state: 'deleted' };
  }
  update(session, request);
  session.revision++;
  await atomicWrite(path, JSON.stringify(session));
  return action === 'resume' ? view(session) : { id, revision: session.revision, state: session.state };
}

// Serialize revision checks and writes for calls on this server.
export function createInterviewHandler(root: string) {
  let queue = Promise.resolve();
  return (input: unknown) => {
    const request = requestSchema.parse(input);
    const result = queue.then(() => handle(root, request));
    queue = result.then(() => {}, () => {});
    return result;
  };
}
