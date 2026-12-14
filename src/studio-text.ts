import { lstat, readFile } from 'node:fs/promises';
import { join } from 'node:path';
import { parseDocument } from 'yaml';
import { z } from 'zod';
import { VariantContentSchema, type VariantContent } from './schema.js';
import { atomicWrite } from './storage.js';
import { layoutDigest, layoutStamp } from './workspace.js';

export const textEditSchema = z.strictObject({
  id: z.string().min(1).max(1024),
  before: z.string().min(1),
  value: z.string().trim().min(1).max(12000),
  stamp: z.string().regex(/^[a-f0-9]{64}$/),
});
export type TextChange = z.infer<typeof textEditSchema>;
export type TextSnapshot = { previous: string; expected: string };

const conflict = 'Draft changed outside Studio. Review the current text before saving.';
const blocked = 'This field is not editable in this draft.';

// Only known variant leaf fields can be edited. IDs are never filesystem paths,
// array offsets from the browser, URLs, profile fields or claim references.
function locate(doc: VariantContent, id: string): (string | number)[] {
  const sep = id.indexOf(':');
  const role = id.slice(0, sep);
  const parts = id.slice(sep + 1).split('/');
  const si = doc.sections.findIndex(s => s.id === parts[0]);
  const section = doc.sections[si];
  const base = ['sections', si];
  if (!section || sep < 1) throw new Error(blocked);
  if (role === 'section' && parts.length === 1) return [...base, 'title'];
  const ii = section.items.findIndex(i => i.id === parts[1]);
  const item = section.items[ii];
  if (!item) throw new Error(blocked);
  base.push('items', ii);
  if (role === 'bullet' && parts.length === 3) {
    const bi = item.bullets.findIndex(b => b.id === parts[2]);
    if (bi !== -1) return [...base, 'bullets', bi, 'text'];
  }
  if (parts.length !== 2) throw new Error(blocked);
  if (role === 'title' || role === 'date' || role === 'subtitle') return [...base, role];
  if (role === 'citation_title' && doc.mode === 'academic_cv' && item.publication) return [...base, 'title'];
  if (item.citation && (role === 'citation_title' || role === 'citation_label')) {
    return [...base, 'citation', role === 'citation_title' ? 'title' : 'label'];
  }
  throw new Error(blocked);
}

export async function draftSource(root: string, slug: string) {
  const folder = join(root, 'variants');
  const file = join(folder, slug, 'content.yaml');
  if (!(await lstat(folder)).isDirectory() || !(await lstat(join(folder, slug))).isDirectory() ||
    !(await lstat(file)).isFile()) throw new Error(blocked);
  const raw = await readFile(file, 'utf8');
  return { file, raw, stamp: layoutDigest(raw) };
}

export async function saveDraftText(root: string, slug: string, base: string, change: TextChange | TextSnapshot) {
  const source = await draftSource(root, slug);
  let next: string;
  if ('previous' in change) {
    if (source.stamp !== change.expected) throw new Error(conflict);
    next = change.previous;
  } else {
    if (source.stamp !== change.stamp) throw new Error(conflict);
    const yaml = parseDocument(source.raw);
    if (yaml.errors.length) throw new Error(blocked);
    const doc = VariantContentSchema.parse(yaml.toJS());
    if (doc.slug !== slug) throw new Error(blocked);
    const path = locate(doc, change.id);
    if (yaml.getIn(path) !== change.before) throw new Error(conflict);
    yaml.setIn(path, change.value);
    next = yaml.toString({ lineWidth: 0 });
    // Avoid editing aliases or anchors that implicitly modify a second field.
    const expected = structuredClone(doc);
    let target: any = expected;
    for (const key of path.slice(0, -1)) target = target[key];
    target[path.at(-1)!] = change.value;
    if (JSON.stringify(VariantContentSchema.parse(parseDocument(next).toJS())) !== JSON.stringify(expected))
      throw new Error(blocked);
  }
  if (base !== await layoutStamp(root, slug) || (await draftSource(root, slug)).stamp !== source.stamp)
    throw new Error(conflict);
  await atomicWrite(source.file, next);
  return { previous: source.raw, expected: layoutDigest(next) };
}
