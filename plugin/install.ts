import { access, readFile, readdir, stat } from 'node:fs/promises';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { atomicWrite } from '../src/storage.js';
import { exec } from '../src/typst-runtime.js';

async function codexCommand(): Promise<string[]> {
  if (process.env.FOLIO_CODEX_BIN) return [process.env.FOLIO_CODEX_BIN];
  if (process.platform !== 'win32') return ['codex'];
  const found = await exec('where.exe', ['codex'], { windowsHide: true }).catch(() => undefined);
  for (const candidate of found?.stdout.trim().split(/\r?\n/) ?? []) {
    if (candidate.toLowerCase().endsWith('.exe')) return [candidate];
    if (candidate.toLowerCase().endsWith('.cmd')) {
      const launcher = join(dirname(candidate), 'node_modules', '@openai', 'codex', 'bin', 'codex.js');
      if (await access(launcher).then(() => true, () => false)) return [process.execPath, launcher];
    }
  }

  if (process.env.LOCALAPPDATA) {
    const folder = join(process.env.LOCALAPPDATA, 'OpenAI', 'Codex', 'bin');
    const entries = await readdir(folder, { withFileTypes: true }).catch(() => []);
    const executables = await Promise.all(entries.filter((entry) => entry.isDirectory()).map(async (entry) => {
      const path = join(folder, entry.name, 'codex.exe');
      const info = await stat(path).catch(() => undefined);
      return { path, mtime: info?.mtimeMs ?? 0 };
    }));
    const newest = executables.filter(({ mtime }) => mtime > 0).sort((a, b) => b.mtime - a.mtime)[0];
    if (newest) return [newest.path];
  }
  return ['codex'];
}

export async function installCodex(workspace: string, entry: string) {
  const [codex, ...launcher] = await codexCommand();
  const args = ['mcp', 'add', 'folio', '--env', 'FOLIO_ACTOR=codex'];
  if (process.env.FOLIO_TYPST_BIN) args.push('--env', `FOLIO_TYPST_BIN=${process.env.FOLIO_TYPST_BIN}`);
  const interview = await readFile(fileURLToPath(new URL('../plugin/skills/folio-guided-interview/SKILL.md', import.meta.url)), 'utf8');
  const skill = await readFile(fileURLToPath(new URL('../plugin/SKILL.md', import.meta.url)), 'utf8');
  try {
    await exec(codex, [...launcher, ...args, '--', process.execPath, entry, 'serve', workspace], { windowsHide: true });
  } catch (error) {
    const failure = error as Error & { code?: string; stderr?: string };
    if (failure.code === 'ENOENT') throw new Error('Codex CLI is missing. Set FOLIO_CODEX_BIN to its executable.');
    throw new Error(failure.stderr?.trim() || failure.message);
  }
  const path = join(workspace, '.agents', 'skills', 'folio', 'SKILL.md');
  await atomicWrite(join(workspace, '.agents', 'skills', 'folio-guided-interview', 'SKILL.md'), interview);
  await atomicWrite(path, skill);
  return path;
}
