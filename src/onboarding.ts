import { constants } from 'node:fs';
import { localTypst } from './typst-runtime.js';
import { copyFile, lstat, mkdir, readFile, writeFile } from 'node:fs/promises';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { stringify } from 'yaml';
import { z } from 'zod';

const packageRoot = fileURLToPath(new URL('../', import.meta.url));
const manifest = async () => JSON.parse(await readFile(join(packageRoot, 'package.json'), 'utf8')) as {
  version: string; files: string[];
};
export async function version() { return (await manifest()).version; }

// Never copy the whole examples directory: running local demos can leave caches,
// exports and drafts beside the tracked examples in a source checkout.
export async function createDemo(root: string) {
  const prefix = 'fixtures/sample-vault/';
  const files = (await manifest()).files.filter(name => name.startsWith(prefix));
  if (!files.length) throw new Error('This package has no sample vault.');
  for (const file of files) {
    if (/[:\\*?]/.test(file) || file.split('/').some(part => !part || part === '.' || part === '..') ||
      !(await lstat(join(packageRoot, file))).isFile()) throw new Error('Invalid sample manifest.');
  }
  try {
    await mkdir(root);
  } catch (error) {
    if ((error as NodeJS.ErrnoException).code === 'EEXIST') throw new Error('Choose a new demo directory; nothing overwritten.');
    throw error;
  }
  for (const file of files) {
    const path = join(root, file.slice(prefix.length));
    await mkdir(dirname(path), { recursive: true });
    await copyFile(join(packageRoot, file), path, constants.COPYFILE_EXCL);
  }
  await writeFile(join(root, '.gitignore'), '.folio/\nexports/\n', { flag: 'wx' });
  for (const dir of ['templates', 'exports']) await mkdir(join(root, dir), { recursive: true });
  return { vault: root, version: await version(), sample: 'coastal-data-engineer' };
}

const host = z.enum(['stdio', 'codex', 'antigravity', 'claude', 'deepseek', 'workbuddy']);

// One entry point for the portable launcher and the installed CLI. An unknown
// directory (even if it looks like a vault) must never become the demo.
export async function quickstart(root: string, mode?: string): Promise<string[] | undefined> {
  const requested = mode && !['doctor', 'library', 'studio'].includes(mode) ? host.parse(mode) : undefined;
  const bin = await localTypst().catch(() => undefined);
  if (process.env.FOLIO_TYPST_BIN && !bin && mode !== 'library')
    throw new Error('FOLIO_TYPST_BIN 不指向现有程序。请更正或清除此设置，或先使用 library。');
  if (mode === 'doctor') {
    console.log(JSON.stringify({ folio: await version(), node: process.version,
      typst: bin ? 'found' : 'not found; optional for Library', hosts: host.options }));
    return;
  }
  const marker = join(root, '.folio-demo');
  const id = 'folio-mcp/demo/' + await version();
  const existing = await lstat(root).catch((err: NodeJS.ErrnoException) => {
    if (err.code !== 'ENOENT') throw err;
  });
  if (!existing) {
    await createDemo(root);
    await writeFile(marker, id, { flag: 'wx' });
  } else if (!existing.isDirectory() || !(await lstat(marker).catch(() => undefined))?.isFile()
    || await readFile(marker, 'utf8') !== id) {
    throw new Error('示例目录已存在且无法确认来源，请换新目录。已有文件未修改。');
  }
  if (requested) return ['connect', root, requested];
  if (!bin && !mode)
    console.error('未检测到 Typst，先使用资料库。排版请运行 node setup.cjs studio（首次可能下载经校验的 Typst 0.15.1）。');
  console.error('打开下方本机链接，保持终端运行。按 Ctrl+C 退出。请勿转发链接。');
  return mode === 'library' || (!bin && !mode) ? ['library', root] : ['studio', root, 'coastal-data-engineer'];
}

// Configuration snippets only. No shell interpolation, registration or host writes.
export async function connection(root: string, entry: string, requested = 'stdio') {
  const target = host.parse(requested);
  for (const dir of ['cards', 'variants', 'raw']) {
    if (!(await lstat(join(root, dir))).isDirectory()) throw new Error(`Expected a local ${dir}/ directory`);
  }
  const command = process.execPath;
  const args = [resolve(entry), 'serve', resolve(root)];
  const env = process.env.FOLIO_TYPST_BIN ? { FOLIO_TYPST_BIN: resolve(process.env.FOLIO_TYPST_BIN) } : undefined;
  const server = { command, args, ...(env && { env }) };
  if (target === 'codex') {
    return ['[mcp_servers.folio]', `command = ${JSON.stringify(command)}`, `args = ${JSON.stringify(args)}`,
      ...(env ? ['[mcp_servers.folio.env]', `FOLIO_TYPST_BIN = ${JSON.stringify(env.FOLIO_TYPST_BIN)}`] : [])].join('\n');
  }
  if (target === 'deepseek') {
    return stringify([{ id: 'mcp-folio', name: '@deepseek-ai/dsh-mcp-client',
      config: { serverName: 'folio', transport: 'stdio', ...server } }]);
  }
  const fragment = target === 'stdio' ? server :
    { mcpServers: { folio: target === 'antigravity' ? server : { type: 'stdio', ...server } } };
  return JSON.stringify(fragment, null, 2);
}
