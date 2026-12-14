import { createHash } from 'node:crypto';
import { copyFile, mkdir, mkdtemp, rename, rm, stat } from 'node:fs/promises';
import { homedir } from 'node:os';
import { join } from 'node:path';

const families = [
  'arial.ttf', 'arialbd.ttf', 'arialbi.ttf', 'ariali.ttf',
  'times.ttf', 'timesbd.ttf', 'timesbi.ttf', 'timesi.ttf',
  'msyh.ttc', 'msyhbd.ttc', 'simsun.ttc',
];
let prepared: Promise<string | undefined> | undefined;

async function prepareWindowsFonts() {
  if (process.platform !== 'win32' || !process.env.WINDIR) return;
  const system = join(process.env.WINDIR, 'Fonts');
  const sources = families.map((file) => join(system, file));
  const cache = join(homedir(), '.folio-mcp', 'preview-fonts');
  try {
    const stats = await Promise.all(sources.map((file) => stat(file)));
    const version = createHash('sha256').update(JSON.stringify(stats.map(({ mtimeMs, size }) => [mtimeMs, size])))
      .digest('hex').slice(0, 16);
    const target = join(cache, version);
    if ((await stat(target).catch(() => undefined))?.isDirectory()) return target;
    await mkdir(cache, { recursive: true });
    const stage = await mkdtemp(join(cache, '.fonts-'));
    try {
      await Promise.all(sources.map((file, index) => copyFile(file, join(stage, families[index]))));
      try {
        await rename(stage, target);
      } catch (error) {
        if (!(await stat(target).catch(() => undefined))?.isDirectory()) throw error;
      }
    } finally {
      await rm(stage, { recursive: true, force: true });
    }
    return target;
  } catch {
    return undefined;
  }
}

export async function builtInFontArgs(args: string[]) {
  const folder = await (prepared ??= prepareWindowsFonts());
  return folder ? ['--ignore-system-fonts', '--font-path', folder, ...args] : args;
}
