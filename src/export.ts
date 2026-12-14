import { mkdir, mkdtemp, rename, rm, stat, writeFile } from 'node:fs/promises';
import { join } from 'node:path';
import { compilePdf } from './typst.js';

export async function exportVariant(root: string, slug: string, jd?: string) {
  const { pdf, pageCount, budget, sources, entry } = await compilePdf(root, slug);
  if (budget !== null && pageCount !== budget) {
    return { page_count: pageCount, error: 'Industrial resumes must be exactly one page.' };
  }
  const exportsDir = join(root, 'exports');
  const date = new Date().toISOString().slice(0, 10);
  await mkdir(exportsDir, { recursive: true });
  const stage = await mkdtemp(join(exportsDir, '.export-'));
  try {
    await writeFile(join(stage, 'resume.pdf'), pdf);
    for (const [file, source] of sources) await writeFile(join(stage, file), source);
    if (jd !== undefined) await writeFile(join(stage, 'jd.txt'), jd);
    for (let index = 1; ; index++) {
      const path = join(exportsDir, `${date}-${slug}${index === 1 ? '' : `-${index}`}`);
      try {
        await rename(stage, path);
        return { pdf: join(path, 'resume.pdf'), typ: join(path, entry),
          ...(jd === undefined ? {} : { jd: join(path, 'jd.txt') }) };
      } catch (error) {
        if (!['EEXIST', 'ENOTEMPTY', 'EPERM'].includes((error as NodeJS.ErrnoException).code ?? '')) throw error;
        if (!(await stat(path).catch(() => undefined))?.isDirectory()) throw error;
      }
    }
  } finally {
    await rm(stage, { recursive: true, force: true });
  }
}
