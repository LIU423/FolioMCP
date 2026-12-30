// node tests/kit-smoke.mjs <local ZIP> <absolute path to local Typst>
// Exercise the same setup.cjs a desktop user runs. No network installation, host writes, or user vaults.
import assert from 'node:assert/strict';
import { execFile, spawn } from 'node:child_process';
import { createHash } from 'node:crypto';
import { existsSync, mkdirSync, mkdtempSync, readFileSync, renameSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { basename, dirname, join, resolve } from 'node:path';
import { promisify } from 'node:util';
import { unzipSync } from 'fflate';
import { parse } from 'yaml';

const zip = resolve(process.argv[2]);
const typst = resolve(process.argv[3]);
const bytes = readFileSync(zip);
assert.equal(createHash('sha256').update(bytes).digest('hex'), readFileSync(zip + '.sha256', 'utf8').split(' ')[0]);
const archive = unzipSync(bytes);
const base = mkdtempSync(join(tmpdir(), 'folio-安装 smoke-'));
const env = {
  ...process.env, USERPROFILE: base, HOME: base, CODEX_HOME: join(base, 'codex'),
  NODE_PATH: '', FOLIO_TYPST_BIN: '', FOLIO_GRANITE_DIR: '', PATH: '',
};
const setup = join(base, 'setup.cjs');
const cli = (args, extra) => promisify(execFile)(process.execPath, [setup, ...args],
  { windowsHide: true, timeout: 310000, cwd: base, env: { ...env, ...extra } })
  .then(result => result.stdout.trim());
const get = async (args, extra) => JSON.parse(await cli(args, extra));

async function open(type, extra) {
  const child = spawn(process.execPath, [setup], { cwd: base, env: { ...env, ...extra },
    stdio: ['ignore', 'pipe', 'pipe'], windowsHide: true });
  let errors = '';
  child.stderr.on('data', b => errors += b);
  const timeout = setTimeout(() => child.kill(), 60000);
  try {
    const link = await new Promise((res, rej) => {
      child.stdout.once('data', b => res(new URL(String(b).trim())));
      child.once('exit', () => rej(new Error(errors || 'server stopped')));
    });
    assert.equal(link.hostname, '127.0.0.1');
    assert.equal((await fetch(link.origin)).status, 200);
    const token = new URLSearchParams(link.hash.slice(1)).get('token');
    const library = type === 'library';
    const path = library ? '/api/library' : '/api/bundle?slug=coastal-data-engineer';
    const result = await (await fetch(link.origin + path, { headers: { authorization: 'Bearer ' + token } })).json();
    if (library) {
      assert.equal(link.searchParams.get('view'), 'library');
      assert.equal(result.cards.length, 4);
    } else {
      assert.equal(link.searchParams.get('slug'), 'coastal-data-engineer');
      assert.equal(result.preview?.telemetry.page_count, 1, result.error);
    }
  } finally { clearTimeout(timeout); child.kill(); }
}

try {
  // tar must be present for first expansion. After that, PATH is intentionally
  // empty to simulate a desktop shell with no helpers, pnpm or global Typst.
  for (const [name, data] of Object.entries(archive)) {
    assert.equal(name, basename(name));
    writeFileSync(join(base, name), data, { flag: 'wx' });
  }
  const runtime = join(base, 'dependencies.tgz');
  writeFileSync(runtime, 'corrupt');
  await assert.rejects(cli(['doctor']), /校验失败/);
  assert(!existsSync(join(base, 'app')));
  writeFileSync(runtime, archive['dependencies.tgz']);
  const doctor = await get(['doctor'], { PATH: process.platform === 'win32' ? '' : '/bin:/usr/bin' });
  assert.match(doctor.typst, /not found/);
  await assert.rejects(cli(['doctor'], { FOLIO_TYPST_BIN: join(base, 'missing-typst') }), /FOLIO_TYPST_BIN/);
  await assert.rejects(cli(['not-a-host']), /node setup.cjs/);
  const demo = join(base, 'demo-vault');
  assert(!existsSync(demo));
  mkdirSync(demo);
  writeFileSync(join(demo, 'sentinel'), 'unrelated');
  await assert.rejects(cli(['stdio']), /未修改/);
  assert.equal(readFileSync(join(demo, 'sentinel'), 'utf8'), 'unrelated');
  renameSync(demo, join(base, 'existing'));
  await open('library');
  assert(!existsSync(join(base, '.folio-mcp')));
  // Reopening must not reset a user's edits to the sample.
  const note = join(demo, 'cards', 'proj-tidal.md');
  const modified = readFileSync(note, 'utf8') + '\nA synthetic note.\n';
  writeFileSync(note, modified);
  const config = await get(['stdio']);
  assert.equal(readFileSync(note, 'utf8'), modified);
  assert.equal(config.command, process.execPath);
  for (const file of ['plugin/SKILL.md', 'plugin/skills/folio-guided-interview/SKILL.md']) {
    assert.equal(readFileSync(join(base, 'app', 'package', file), 'utf8'), readFileSync(file, 'utf8'));
  }
  assert.deepEqual(config.args, [join(base, 'app', 'package', 'dist', 'index.js'), 'serve', demo]);
  for (const host of ['claude', 'workbuddy', 'antigravity'])
    assert.deepEqual((await get([host])).mcpServers.folio.args, config.args);
  assert.deepEqual(parse(await cli(['deepseek']))[0].config.args, config.args);
  assert.ok((await cli(['codex'])).includes('args = ' + JSON.stringify(config.args)));
  assert(!existsSync(env.CODEX_HOME));
  await open('studio', { FOLIO_TYPST_BIN: typst });
  assert.equal((await get(['stdio'], { FOLIO_TYPST_BIN: typst })).env.FOLIO_TYPST_BIN, typst);
  // Direct personal-vault CLI forwarding through setup.cjs (portable app mode, outside demo-vault).
  assert.match(await cli(['--version']), /^\d+\.\d+\.\d+/);
  const personal = join(base, 'my-personal-vault');
  await cli(['init', personal]);
  assert(existsSync(join(personal, 'profile.yaml')));
  const personalCfg = await get(['connect', personal, 'stdio']);
  assert.deepEqual(personalCfg.args, [join(base, 'app', 'package', 'dist', 'index.js'), 'serve', personal]);
  const personalCheck = await get(['check-cards', personal]);
  assert.deepEqual(personalCheck.errors, []);
  console.log('Local kit: ZIP, integrity refusal, collision, CLI config shapes, personal-vault CLI, Library without Typst, Studio 1 page OK.');
} finally {
  if (dirname(resolve(base)) === resolve(tmpdir())) rmSync(base, { recursive: true, force: true, maxRetries: 5 });
}
