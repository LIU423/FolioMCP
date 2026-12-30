// Maintainer-only, works offline after the frozen source install. No publish step.
import { execFileSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import { copyFileSync, lstatSync, mkdirSync, mkdtempSync, readFileSync, readdirSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { zipSync } from 'fflate';

const root = fileURLToPath(new URL('../', import.meta.url));
const manifest = JSON.parse(readFileSync(join(root, 'package.json'), 'utf8'));
const pnpm = process.env.npm_execpath;
const dest = process.argv[2];
if (!dest || process.argv.length !== 3 || !pnpm || !process.env.npm_config_user_agent?.startsWith(manifest.packageManager.replace('@', '/') + ' '))
  throw Error('Use pnpm kit <new-directory> with the pnpm version from package.json');
const output = resolve(dest);
mkdirSync(output);
const stage = mkdtempSync(join(tmpdir(), 'folio-kit-'));
// Only remove the newly created, private staging directory, never user output.
process.once('exit', () => {
  if (dirname(resolve(stage)) !== resolve(tmpdir()) || !lstatSync(stage).isDirectory()) return;
  rmSync(stage, { recursive: true, force: true, maxRetries: 2 });
});
const run = (cwd, ...args) => execFileSync(process.execPath, [pnpm, ...args], { cwd, stdio: 'inherit', windowsHide: true });
const sha = bytes => createHash('sha256').update(bytes).digest('hex');
const safeName = manifest.name.replace(/^@/, '').replace(/\//g, '-');
const product = safeName + '-' + manifest.version;
const pkg = product + '.tgz';
const runtime = 'dependencies.tgz';
run(root, 'pack', '--pack-destination', output); // prepack builds a clean dist
const tar = process.platform === 'win32' ? join(process.env.SystemRoot, 'System32', 'tar.exe') : 'tar';
const names = execFileSync(tar, ['-tzf', join(output, pkg)], { encoding: 'utf8', windowsHide: true }).trim().split(/\r?\n/);
for (const name of names) {
  const leaf = name.slice('package/'.length);
  if (!name.startsWith('package/') || name.split('/').includes('..') ||
      !(['package.json', 'LICENSE', 'README.md', 'README.en.md', 'README.ja.md', 'README.zh-TW.md'].includes(leaf) || manifest.files.includes(leaf) ||
        /^dist\/(?:[\w.-]+\.(?:js|ts)|studio\/index\.html)$/.test(leaf)))
    throw Error('Unexpected product archive entry: ' + name);
}
for (const file of ['dist/index.js', 'dist/studio/index.html', 'plugin/QUICKSTART.md', 'plugin/SKILL.md', 'plugin/skills/folio-guided-interview/SKILL.md', 'fixtures/sample-vault/profile.yaml']) {
  if (!names.includes('package/' + file)) throw Error('Missing file: ' + file);
}
for (const name of ['package.json', 'pnpm-lock.yaml', 'pnpm-workspace.yaml'])
  copyFileSync(join(root, name), join(stage, name));
run(stage, 'install', '--prod', '--offline', '--frozen-lockfile', '--config.node-linker=hoisted', '--config.package-import-method=copy', '--ignore-scripts');
const modules = join(stage, 'node_modules');
// A hoisted, self-contained production tree. Keep upstream license files; exclude
// package manager stores, generated launchers and machine-specific metadata.
const top = readdirSync(modules).filter(name => !name.startsWith('.')).sort();
function audit(file) {
  const info = lstatSync(file);
  if (info.isDirectory()) {
    for (const name of readdirSync(file)) audit(join(file, name));
  } else if (!info.isFile() || /\.(node|exe|dll|dylib|so|npmrc|env|pem|key|pfx|p12)$/i.test(file))
    throw Error('Nonportable runtime entry: ' + file);
}
for (const name of top) audit(join(modules, name));
execFileSync(tar, ['-czf', join(output, runtime), '--exclude=*.d.ts', '--exclude=*.d.cts', '--exclude=*.map',
  '--exclude=node_modules/mammoth/test', '--exclude=node_modules/zod-to-json-schema/.github',
  ...top.map(name => 'node_modules/' + name)],
  { cwd: stage, windowsHide: true });
const kit = { name: manifest.name, version: manifest.version, files: {} };
const contents = {};
for (const name of [pkg, runtime]) {
  contents[name] = readFileSync(join(output, name));
  kit.files[name] = sha(contents[name]);
}
const source = readFileSync(join(root, 'plugin', 'setup.cjs'), 'utf8');
const setup = source.replace('null; // injected-by-kit', JSON.stringify(kit) + ';');
if (source === setup) throw Error('Cannot stamp the launcher.');
contents['setup.cjs'] = Buffer.from(setup);
contents['START.md'] = readFileSync(join(root, 'plugin', 'START.md'));
for (const name of ['setup.cjs', 'START.md']) writeFileSync(join(output, name), contents[name], { flag: 'wx' });
const zip = zipSync(contents, { level: 0 });
const filename = product + '-local.zip';
writeFileSync(join(output, filename), zip, { flag: 'wx' });
writeFileSync(join(output, filename + '.sha256'), sha(zip) + '  ' + filename + '\n', { flag: 'wx' });
console.log('Local kit:', join(output, filename), 'SHA-256:', sha(zip));
