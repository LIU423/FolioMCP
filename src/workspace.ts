import { createHash } from 'node:crypto';
import { readdir, readFile } from 'node:fs/promises';
import { join, relative, sep } from 'node:path';
import { watch } from 'chokidar';
import { stringify } from 'yaml';
import { VariantLayoutSchema } from './schema.js';
import { atomicWrite } from './storage.js';
import { readVariant } from './typst.js';

export async function listVariants(root: string) {
  const entries = await readdir(join(root, 'variants'), { withFileTypes: true });
  return entries.filter((entry) => entry.isDirectory() && /^[a-zA-Z0-9][a-zA-Z0-9_-]*$/.test(entry.name))
    .map((entry) => entry.name).sort();
}

export async function cardFiles(root: string) {
  const entries = await readdir(join(root, 'cards'), { withFileTypes: true });
  return entries.filter((entry) => entry.isFile() && entry.name.endsWith('.md'))
    .map((entry) => entry.name).sort((a, b) => a.localeCompare(b));
}

export function cardParts(markdown: string) {
  const lines = markdown.replace(/^\uFEFF/, '').split(/\r?\n/);
  if (lines[0].trimEnd() !== '---') return { body: lines.join('\n') };
  const end = lines.findIndex((line, i) => i > 0 && line.trimEnd() === '---');
  if (end < 0) return { body: '', incomplete: true };
  return { header: lines.slice(1, end).join('\n'), body: lines.slice(end + 1).join('\n') };
}

export function cardTitle(body: string, file: string) {
  return body.match(/^#[ \t]+(.+)$/m)?.[1].trim() || file;
}

export async function listCards(root: string) {
  return Promise.all((await cardFiles(root)).map(async (file) => {
    const markdown = await readFile(join(root, 'cards', file), 'utf8');
    return { file, title: cardTitle(cardParts(markdown).body, file) };
  }));
}

export function layoutDigest(text: string) {
  return createHash('sha256').update(text).digest('hex');
}

// Guard even against a native edit that changes only comments or formatting.
export async function layoutStamp(root: string, slug: string) {
  try {
    return layoutDigest(await readFile(join(root, 'variants', slug, 'layout.yaml'), 'utf8'));
  } catch (error) {
    if ((error as NodeJS.ErrnoException).code === 'ENOENT') return 'missing';
    throw error;
  }
}

export async function saveLayout(root: string, slug: string, input: unknown, expected?: string) {
  const layout = VariantLayoutSchema.parse(input);
  await readVariant(root, slug);
  if (expected !== undefined && expected !== await layoutStamp(root, slug)) {
    throw new Error('Layout changed outside Studio. Review the refreshed preview before editing.');
  }
  await atomicWrite(join(root, 'variants', slug, 'layout.yaml'), stringify(layout));
  return layout;
}

export function watchWorkspace(root: string, changed: (slug?: string) => void) {
  return watch(root, {
    ignoreInitial: true,
    depth: 3,
    followSymlinks: false,
    ignored(path, stats) {
      const parts = relative(root, path).split(sep);
      if (!parts[0]) return false;
      if (parts[0] === 'profile.yaml' && parts.length === 1) return false;
      if (parts[0] === 'templates') return parts.length > 2 || (parts.length === 2 && !parts[1].endsWith('.typ'));
      if (parts[0] === 'variants') {
        if (parts.length < 3) return stats?.isFile() ?? false;
        return parts.length !== 3 || !['content.yaml', 'layout.yaml'].includes(parts[2]);
      }
      return true;
    },
  }).on('all', (event, path) => {
    if (['add', 'change', 'unlink'].includes(event)) {
      const [folder, slug] = relative(root, path).split(sep);
      changed(folder === 'variants' ? slug : undefined);
    }
  });
}
