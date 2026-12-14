// Portable FolioMCP launcher. "pnpm kit" pins the SHA-256 hashes of both LOCAL archives.
// Intentionally uses only built-in Node modules and the operating system's tar.
'use strict';
const fs = require('node:fs');
const path = require('node:path');
const { pathToFileURL } = require('node:url');
const { createHash } = require('node:crypto');
const { spawnSync } = require('node:child_process');

const kit = null; // injected-by-kit
const quickstartModes = ['studio', 'library', 'doctor', 'stdio', 'codex', 'antigravity', 'claude', 'deepseek', 'workbuddy'];
const vaultCommands = ['init', 'demo', 'connect', 'inspect', 'check-cards', 'search', 'reindex', 'trace', 'extract', 'render', 'export', 'documents', 'fork', 'library', 'studio', 'serve'];
const digest = data => createHash('sha256').update(data).digest('hex');
const here = name => path.join(__dirname, name);
function file(name) {
  if (!fs.lstatSync(name).isFile()) throw Error('需要普通本地文件：' + name);
  return fs.readFileSync(name);
}
function tar(args) {
  const tool = process.platform === 'win32' ? path.join(process.env.SystemRoot, 'System32', 'tar.exe') : 'tar';
  // Keep non-ASCII parent paths out of Windows tar's command-line arguments.
  const result = spawnSync(tool, args, { cwd: __dirname, windowsHide: true, encoding: 'utf8', timeout: 300000 });
  if (result.error || result.status !== 0)
    throw Error('无法使用系统 tar 解压。请检查 tar --version 和可写空间。' + (result.stderr || ''));
}
function printUsage() {
  console.error([
    'node setup.cjs [' + quickstartModes.join('|') + ']',
    'node setup.cjs --version',
    'node setup.cjs <init|library|studio|connect|serve|inspect|search|check-cards|trace|extract|render|export|fork|documents|reindex|demo> <vault_dir> [args...]',
  ].join('\n'));
}

async function start() {
  const [major, minor] = process.versions.node.split('.').map(Number);
  if (major < 22 || (major === 22 && minor < 22))
    throw Error('当前 Node.js ' + process.version + '；需要 22.22 以上，建议安装 Node.js 24 并重新打开终端。');
  if (!kit) throw Error('这是构建模板。请使用便携发布包中的 setup.cjs，或按开发说明构建。');
  const [mode, ...extra] = process.argv.slice(2);
  const isVersion = mode === '--version' && extra.length === 0;
  const isQuickstart = !mode || (extra.length === 0 && quickstartModes.includes(mode));
  const isDirectCli = Boolean(mode && extra.length >= 1 && vaultCommands.includes(mode));
  if (mode === '--help' || (!isVersion && !isQuickstart && !isDirectCli)) {
    printUsage();
    if (mode !== '--help') process.exitCode = 1;
    return;
  }
  const app = here('app');
  const stamp = path.join(app, '.folio-kit');
  const signature = digest(JSON.stringify(kit));
  for (const [name, hash] of Object.entries(kit.files)) {
    if (digest(file(here(name))) !== hash)
      throw Error('文件校验失败，请重新解压可信版本：' + name);
  }
  // mkdir without recursive intentionally refuses preexisting files, directories
  // and dangling links. Never repair over a previous or partial installation.
  if (!fs.existsSync(app)) {
    tar(['--version']);
    console.error('正在本地展开 FolioMCP，首次运行可能需要一两分钟…');
    fs.mkdirSync(app);
    for (const name of Object.keys(kit.files)) tar(['-xzf', name, '-C', 'app']);
    fs.writeFileSync(stamp, signature, { flag: 'wx' });
  }
  if (!fs.lstatSync(app).isDirectory() || !fs.existsSync(stamp) || file(stamp).toString() !== signature)
    throw Error('app 已存在且不属于此便携包。请在新目录解压，不覆盖原目录。');
  const pkg = path.join(app, 'package');
  const manifest = JSON.parse(file(path.join(pkg, 'package.json')));
  if (manifest.name !== kit.name || manifest.version !== kit.version)
    throw Error('版本与便携包不匹配。请换新目录重新解压。');
  const entry = path.join(pkg, 'dist', 'index.js');
  if (isVersion) {
    process.argv = [process.execPath, entry, '--version'];
  } else if (isDirectCli) {
    process.argv = [process.execPath, entry, mode, ...extra];
  } else {
    process.argv = [process.execPath, entry, 'quickstart', here('demo-vault'), ...(mode ? [mode] : [])];
  }
  await import(pathToFileURL(entry).href);
}
start().catch(error => { console.error('FolioMCP: ' + error.message); process.exitCode = 1; });
