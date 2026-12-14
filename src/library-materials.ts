import { createHash, randomUUID } from 'node:crypto';
import { lstat, readFile, readdir, stat, writeFile } from 'node:fs/promises';
import { extname, join } from 'node:path';
import { documentPages, resolveRawFile } from './raw-extract.js';
import { EvidenceSchema } from './schema.js';

export const materialLimit = 20 * 1024 * 1024;
export const digest = (data: string | Buffer) => createHash('sha256').update(data).digest('hex');

export async function localFolder(root: string, name: 'cards' | 'raw') {
  const here = join(root, name);
  if (!(await lstat(here)).isDirectory()) throw new Error(`Expected a local ${name}/ directory`);
  return here;
}

export async function rawFiles(root: string) {
  const paths: string[] = [];
  async function walk(dir: string) {
    for (const entry of await readdir(join(root, dir), { withFileTypes: true })) {
      const path = `${dir}/${entry.name}`;
      if (entry.isDirectory()) await walk(path);
      else if (entry.isFile() && EvidenceSchema.safeParse({ source: path }).success) paths.push(path);
    }
  }
  await localFolder(root, 'raw');
  await walk('raw');
  return paths.sort();
}

async function existing(root: string, source: string) {
  EvidenceSchema.parse({ source });
  const { path } = await resolveRawFile(root, source);
  if ((await stat(path)).size > materialLimit) throw new Error('文件超过 20 MiB，请先拆分。');
  return readFile(path);
}

export async function readMaterial(root: string, source: string) {
  return documentPages(await existing(root, source), extname(source).toLowerCase());
}

export type ImportPreview = {
  ticket: string; source: string; pages: string[]; reuse: boolean;
};

// At most one pending file per local workbench. No disk cache and no source writes during review.
export function createImporter(root: string) {
  let staged: { preview: ImportPreview; data: Buffer; expires: number } | undefined;

  let timer: NodeJS.Timeout | undefined;

  function discard(ticket: string) {
    if (staged?.preview.ticket !== ticket) return;
    clearTimeout(timer);
    staged = undefined;
  }

  async function preview(name: string, upload?: Buffer): Promise<ImportPreview> {
    if (upload && (!/^[^<>:"/\\|?*\x00-\x1f]+\.(pdf|docx)$/i.test(name) ||
      /^(con|prn|aux|nul|com\d|lpt\d)\./i.test(name) || name.length > 160)) {
      throw new Error('请使用普通 PDF 或 DOCX 文件名。');
    }
    const data = upload ?? await existing(root, name);
    if (!data.length || data.length > materialLimit) throw new Error('请提供 20 MiB 以内的非空文件。');
    let source = upload ? `raw/${name}` : name;
    let reuse = !upload;
    if (upload) {
      const hash = digest(data);
      const paths = await rawFiles(root);
      for (const file of paths) {
        if (extname(file).toLowerCase() !== extname(source).toLowerCase()) continue;
        if ((await stat(join(root, file))).size === data.length && digest(await existing(root, file)) === hash) {
          source = file;
          reuse = true;
          break;
        }
      }
      if (!reuse && paths.some(path => path.toLowerCase() === source.toLowerCase())) {
        throw new Error('已有同名文件，内容不同。请重命名后再导入，原件不会被覆盖。');
      }
    }
    const pages = await documentPages(data, extname(source).toLowerCase());
    if (!pages.some(page => page.trim())) throw new Error('没有可提取的文字。扫描件请先在本地完成文字识别。');
    const preview = { ticket: randomUUID(), source, pages, reuse };
    const ttl = 15 * 60_000;
    clearTimeout(timer);
    staged = { preview, data, expires: Date.now() + ttl };
    timer = setTimeout(discard, ttl, preview.ticket).unref();
    return preview;
  }

  function pending(ticket: string) {
    if (!staged || staged.preview.ticket !== ticket || staged.expires < Date.now()) {
      throw new Error('预览已失效，请重新选择材料。');
    }
    return staged;
  }

  async function persist(ticket: string) {
    const { data, preview: { reuse, source } } = pending(ticket);
    if (reuse) {
      if (digest(await existing(root, source)) !== digest(data)) throw new Error('材料已变更，请重新预览。');
    } else {
      await localFolder(root, 'raw');
      await writeFile(join(root, source), data, { flag: 'wx' });
    }
    discard(ticket);
  }

  return { preview, pending, persist, discard };
}
