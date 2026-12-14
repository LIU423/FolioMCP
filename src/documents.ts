import { lstat, mkdir, readdir, readFile, rmdir, unlink, writeFile } from 'node:fs/promises';
import { join } from 'node:path';
import { isScalar, parseDocument } from 'yaml';
import { VariantContentSchema, VariantLayoutSchema } from './schema.js';
import { listVariants } from './workspace.js';

const slugPattern = /^[a-zA-Z0-9][a-zA-Z0-9_-]*$/;
function validSlug(slug: string) {
  if (!slugPattern.test(slug) || /^(con|prn|aux|nul|com[1-9]|lpt[1-9])$/i.test(slug)) {
    throw new Error('Use a portable variant slug.');
  }
}

async function regular(path: string, optional = false) {
  const stat = await lstat(path).catch((error: NodeJS.ErrnoException) => {
    if (optional && error.code === 'ENOENT') return;
    throw error;
  });
  if (!stat) return;
  if (!stat.isFile()) throw new Error('Expected a regular local file.');
  return stat;
}

async function localDir(path: string) {
  if (!(await lstat(path)).isDirectory()) throw new Error('Expected a local directory.');
}

function docOf(source: string) {
  const doc = parseDocument(source);
  if (doc.errors.length) throw new Error('Invalid YAML in source variant.');
  return doc;
}

// Copy the editable source, never the export's filtered view: it omits hidden
// items, and its metadata can describe a different profile or older cards.
export async function forkVariant(root: string, from: string, to: string) {
  validSlug(from);
  validSlug(to);
  const variants = join(root, 'variants');
  const source = join(variants, from);
  const destination = join(variants, to);
  await localDir(variants);
  await localDir(source);
  const contentFile = join(source, 'content.yaml');
  const layoutFile = join(source, 'layout.yaml');
  await regular(contentFile);
  const raw = await readFile(contentFile, 'utf8');
  const doc = docOf(raw);
  const original = VariantContentSchema.parse(doc.toJS());
  if (original.slug !== from) throw new Error('Variant folder does not match its slug.');
  const slug = doc.get('slug', true);
  if (!isScalar(slug) || !slug.range || slug.anchor) throw new Error('Use a plain, unshared slug.');
  // Replace only the YAML scalar. Preserve comments, quoting elsewhere,
  // native line endings, and all source IDs and evidence verbatim.
  const content = raw.slice(0, slug.range[0]) + JSON.stringify(to) + raw.slice(slug.range[1]);
  const copy = VariantContentSchema.parse(docOf(content).toJS());
  if (copy.slug !== to) throw new Error('Could not preserve the source document.');
  const layout = await regular(layoutFile, true) ? await readFile(layoutFile) : undefined;
  if (layout) VariantLayoutSchema.parse(docOf(layout.toString('utf8')).toJS());

  // Reserve once. Never replace an existing directory, even an empty one.
  await mkdir(destination);
  const layoutCopy = join(destination, 'layout.yaml');
  let wroteLayout = false;
  try {
    if (layout) {
      await writeFile(layoutCopy, layout, { flag: 'wx' });
      wroteLayout = true;
    }
    await writeFile(join(destination, 'content.yaml'), content, { flag: 'wx' });
  } catch (error) {
    // A partial write or concurrent file belongs to the user until reviewed.
    if (wroteLayout && (await readFile(layoutCopy).catch(() => undefined))?.equals(layout!)) {
      await unlink(layoutCopy).catch(() => {});
    }
    await rmdir(destination).catch(() => {});
    throw error;
  }
  return { source: from, slug: to, layout: layout ? 'copied' : 'default', target: 'inherited' };
}

export async function documents(root: string) {
  await localDir(join(root, 'variants'));
  const variants = await listVariants(root);
  const folder = join(root, 'exports');
  const archives: { slug: string; folder: string; pdf_modified_at: string; jd: boolean }[] = [];
  const review: string[] = [];
  try {
    await localDir(folder);
  } catch (error) {
    if ((error as NodeJS.ErrnoException).code === 'ENOENT') return { variants, archives, review };
    throw error;
  }
  for (const dir of await readdir(folder, { withFileTypes: true })) {
    if (!dir.isDirectory() || !/^\d{4}-\d{2}-\d{2}-[a-zA-Z0-9][a-zA-Z0-9_-]*$/.test(dir.name)) continue;
    const base = join(folder, dir.name);
    try {
      // Slugs can legitimately end in "-2". Read the frozen identity instead
      // of stripping a numeric suffix or guessing from the directory name.
      const file = join(base, 'data.json');
      await regular(file);
      const slug = JSON.parse(await readFile(file, 'utf8'))?.content?.slug;
      if (typeof slug !== 'string') throw new Error('Missing slug.');
      validSlug(slug);
      const suffix = dir.name.slice(11);
      if (!(suffix === slug || (suffix.startsWith(slug + '-') && /^\d+$/.test(suffix.slice(slug.length + 1))))) {
        throw new Error('Mismatched folder.');
      }
      const pdf = await regular(join(base, 'resume.pdf'));
      if (!pdf?.size) throw new Error('No PDF.');
      archives.push({ slug, folder: dir.name, pdf_modified_at: pdf.mtime.toISOString(),
        jd: Boolean(await regular(join(base, 'jd.txt'), true)) });
    } catch {
      review.push(dir.name);
    }
  }
  archives.sort((a, b) => b.pdf_modified_at.localeCompare(a.pdf_modified_at) || b.folder.localeCompare(a.folder));
  return { variants, archives, review };
}
