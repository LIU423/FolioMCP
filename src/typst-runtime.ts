import { execFile } from 'node:child_process';
import { createHash } from 'node:crypto';
import { readFileSync, statSync } from 'node:fs';
import { mkdir, mkdtemp, readFile, rename, rm, stat, writeFile } from 'node:fs/promises';
import { homedir, tmpdir } from 'node:os';
import { delimiter, isAbsolute, join, resolve } from 'node:path';
import { promisify } from 'node:util';
import { CacheStateSchema } from './schema.js';
import type { CacheState } from './schema.js';

export const exec = promisify(execFile);
const version = '0.15.1';
const assets: Record<string, [string, string]> = {
  'win32-x64': ['x86_64-pc-windows-msvc.zip', '19ce3551153c2fe7ee9fa2f95208310c8f4d3209fedb699e0333faf8913f6736'],
  'win32-arm64': ['aarch64-pc-windows-msvc.zip', '4ab28e1b71ec3184d38d580ab797f499b6770d952b6b19167be5cea5c2662e14'],
  'darwin-x64': ['x86_64-apple-darwin.tar.xz', '7f9fdd9584866245de9a79e0add8f9236fae6f40a8a45e2c4771ccc14db4e0fa'],
  'darwin-arm64': ['aarch64-apple-darwin.tar.xz', '48f62ed034aa3a7978309579ac6ca00045e2ef0da73114e8af27cfd8e74dc05a'],
  'linux-x64': ['x86_64-unknown-linux-musl.tar.xz', 'a6d077d0a95eed5a2eba715b2dae06be954f624ccbf85758a03f389ded33118c'],
  'linux-arm64': ['aarch64-unknown-linux-musl.tar.xz', '5aa8d74a3d906e60ea12a66ac2f37f8eef1b14cbad7182a745e393a10c23dcee'],
};
const binary = process.platform === 'win32' ? 'typst.exe' : 'typst';
const home = join(homedir(), '.folio-mcp');
const fontDir = join(home, 'fonts');
const installed = join(home, 'bin', binary);
const cjkFonts = /^(Microsoft YaHei|SimSun|PingFang SC|Songti SC|Noto Sans CJK SC|Noto Serif CJK SC|Source Han Sans SC|Source Han Serif SC)$/im;

export function readCache(root: string): CacheState {
  try {
    return CacheStateSchema.parse(JSON.parse(readFileSync(join(root, '.folio', 'cache.json'), 'utf8')));
  } catch (error) {
    if ((error as NodeJS.ErrnoException).code === 'ENOENT') return {};
    throw error;
  }
}

async function downloadTypst(): Promise<string> {
  const asset = assets[`${process.platform}-${process.arch}`];
  if (!asset) throw new Error('No bundled Typst download for this platform. Set FOLIO_TYPST_BIN.');
  const [name, digest] = asset;
  const filename = `typst-${name}`;
  console.error(`Downloading official Typst ${version} (${filename})`);
  const response = await fetch(`https://github.com/typst/typst/releases/download/v${version}/${filename}`, {
    signal: AbortSignal.timeout(120_000),
  });
  if (!response.ok) throw new Error(`Typst download failed (HTTP ${response.status})`);
  const bytes = Buffer.from(await response.arrayBuffer());
  if (createHash('sha256').update(bytes).digest('hex') !== digest) {
    throw new Error('Typst release SHA-256 mismatch');
  }
  const work = await mkdtemp(join(tmpdir(), 'folio-typst-'));
  try {
    const archive = join(work, filename);
    const member = `${filename.replace(/\.(zip|tar\.xz)$/, '')}/${binary}`;
    await writeFile(archive, bytes);
    await exec('tar', ['-xf', archive, '-C', work, member]);
    await mkdir(join(home, 'bin'), { recursive: true });
    const stage = await mkdtemp(join(home, 'bin', '.typst-'));
    try {
      const executable = join(stage, binary);
      await writeFile(executable, await readFile(join(work, member)), { mode: 0o755 });
      await rename(executable, installed);
    } finally {
      await rm(stage, { recursive: true, force: true });
    }
    console.error(`Installed SHA-256 verified Typst ${version}`);
    return installed;
  } finally {
    await rm(work, { recursive: true, force: true });
  }
}

async function fileInfo(path: string) {
  const info = await stat(path).catch((error: NodeJS.ErrnoException) => {
    if (error.code !== 'ENOENT' && error.code !== 'ENOTDIR') throw error;
  });
  return info?.isFile() ? info : undefined;
}

// Discovery must not execute binaries, download assets or write a global cache.
export async function localTypst() {
  const override = process.env.FOLIO_TYPST_BIN;
  let bin = override ? resolve(override) : undefined;
  if (bin && !(await fileInfo(bin))) throw new Error(`FOLIO_TYPST_BIN does not exist: ${bin}`);
  if (!bin) {
    const candidates = (process.env.PATH ?? '').split(delimiter)
      .map((path) => path.replace(/^"|"$/g, ''))
      .filter(isAbsolute).map((path) => join(path, binary));
    for (const path of [...candidates, installed]) {
      if (await fileInfo(path)) {
        bin = path;
        break;
      }
    }
  }
  return bin;
}

export async function probeTypst(root: string) {
  const override = process.env.FOLIO_TYPST_BIN;
  const cache = readCache(root);
  const previous = cache.typst;
  const fontArgs = ['--font-path', fontDir];
  if (previous && (!override || previous.typst_bin === resolve(override))) {
    const info = statSync(previous.typst_bin, { throwIfNoEntry: false });
    if (info?.isFile() && info.mtimeMs === previous.mtime_ms) {
      return { bin: previous.typst_bin, fontArgs, snapshot: previous, cacheHit: true };
    }
  }

  const bin = await localTypst() ?? await downloadTypst();
  await mkdir(fontDir, { recursive: true });
  const [runtime, fonts, info] = await Promise.all([
    exec(bin, ['--version'], { windowsHide: true }),
    exec(bin, ['fonts', ...fontArgs], { windowsHide: true }),
    stat(bin),
  ]);
  const snapshot = {
    typst_bin: bin, version: runtime.stdout.trim(), mtime_ms: info.mtimeMs,
    cjk_fonts_ready: cjkFonts.test(fonts.stdout),
  };
  const cacheDir = join(root, '.folio');
  await mkdir(cacheDir, { recursive: true });
  const stage = await mkdtemp(join(cacheDir, '.cache-'));
  try {
    const pending = join(stage, 'cache.json');
    await writeFile(pending, JSON.stringify({ ...readCache(root), typst: snapshot }));
    await rename(pending, join(cacheDir, 'cache.json'));
  } finally {
    await rm(stage, { recursive: true, force: true });
  }
  return { bin, fontArgs, snapshot, cacheHit: false };
}
