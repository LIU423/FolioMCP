import { createHash } from 'node:crypto';
import { readFile, realpath, stat } from 'node:fs/promises';
import { extname, isAbsolute, join, relative, resolve, sep } from 'node:path';
import mammoth from 'mammoth';
import { extractText } from 'unpdf';
import { z } from 'zod';
import { atomicWrite } from './storage.js';

const pagesSchema = z.array(z.string());

export async function resolveRawFile(root: string, file: string) {
  const raw = join(await realpath(root), 'raw');
  const base = await realpath(raw);
  if (relative(raw, base)) throw new Error('raw/ must be inside the workspace');
  const path = await realpath(resolve(root, file));
  const rel = relative(base, path);
  if (!rel || rel === '..' || rel.startsWith(`..${sep}`) || isAbsolute(rel)) throw new Error('Choose a file under raw/');
  const extension = extname(path).toLowerCase();
  if (!['.pdf', '.docx'].includes(extension) || !(await stat(path)).isFile()) throw new Error('Expected a PDF or DOCX under raw/');
  return { path, extension };
}

export async function documentPages(input: Buffer, extension: string) {
  return extension === '.pdf'
    ? (await extractText(new Uint8Array(input), { mergePages: false })).text
    : [(await mammoth.extractRawText({ buffer: input })).value];
}

export async function extractRaw(root: string, file: string, query?: string, pages?: string, limit = 1900) {
  const { path, extension } = await resolveRawFile(root, file);
  const input = await readFile(path);
  const hash = createHash('sha256').update(input).digest('hex');
  const cached = join(root, '.folio', 'extracted', `${hash}.json`);
  let extracted = await readFile(cached, 'utf8').then((data) => pagesSchema.parse(JSON.parse(data)))
    .catch((error: NodeJS.ErrnoException) => { if (error.code !== 'ENOENT') throw error; });
  if (!extracted) {
    extracted = await documentPages(input, extension);
    await atomicWrite(cached, JSON.stringify(extracted));
  }
  if (pages && !/^\d+(?:-\d+)?$/.test(pages)) throw new Error('Use a page number or range such as 2-4');
  const [start, end = start] = pages ? pages.split('-').map(Number) : [1, extracted.length];
  if (start < 1 || end < start || end > extracted.length) throw new Error(`Page range must be within 1-${extracted.length}`);
  const selected = extracted.slice(start - 1, end).join('\n\n');
  if (!query) return selected.slice(0, limit);
  const find = query.toLowerCase();
  const source = selected.toLowerCase();
  const windows: string[] = [];
  let remaining = limit;
  let cursor = 0;
  while (remaining > 0) {
    const match = source.indexOf(find, cursor);
    if (match < 0) break;
    const before = Math.max(cursor, match - 100);
    const after = Math.min(source.length, match + find.length + 100);
    const snippet = selected.slice(before, after).slice(0, remaining);
    windows.push(snippet);
    remaining -= snippet.length + 2;
    cursor = after;
  }
  return windows.join('\n\n');
}
