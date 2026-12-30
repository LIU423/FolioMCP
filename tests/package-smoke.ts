// node --import tsx tests/package-smoke.ts <path to installed package's dist/index.js>
// Run against a fresh, local tarball installation, not the working tree.
import assert from 'node:assert/strict';
import { execFile } from 'node:child_process';
import { mkdtemp, readFile, readdir, rm, stat } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { dirname, join, resolve } from 'node:path';
import { promisify } from 'node:util';
import { Client } from '@modelcontextprotocol/sdk/client/index.js';
import { StdioClientTransport } from '@modelcontextprotocol/sdk/client/stdio.js';
import { parse } from 'yaml';

const entry = resolve(process.argv[2]);
const bin = process.execPath;
const run = promisify(execFile);
const project = await mkdtemp(join(tmpdir(), 'folio-本地 体验-'));
const vault = join(project, '示例 vault');
const slug = 'coastal-data-engineer';
const cli = (...args: string[]) => run(bin, [entry, ...args], {
  cwd: project, windowsHide: true, timeout: 45_000, shell: false,
}).then(result => result.stdout.trim());
const call = async (...args: string[]) => JSON.parse(await cli(...args));
const client = new Client({ name: 'folio-package-smoke', version: '1' });
try {
  const pkg = join(dirname(entry), '..');
  const version = JSON.parse(await readFile(join(pkg, 'package.json'), 'utf8')).version;
  assert.equal(await cli('--version'), version);
  for (const template of ['_anchors', '_i18n', '_resume', '_sections', '_styled', '_telemetry', 'academic-cv', 'industry-minimal']) {
    assert.ok((await stat(join(pkg, 'templates', template + '.typ'))).isFile(), template);
  }
  assert.ok((await stat(join(pkg, 'plugin', 'QUICKSTART.md'))).isFile());
  assert.equal((await call('demo', vault)).sample, slug);
  const profile = await readFile(join(vault, 'profile.yaml'));
  await assert.rejects(cli('demo', vault), /nothing overwritten/);
  assert.deepEqual(await readFile(join(vault, 'profile.yaml')), profile);
  assert.equal((await call('inspect', vault)).cards.length, 4);
  const server = await call('connect', vault);
  assert.deepEqual(server.args, [entry, 'serve', vault]);
  assert.equal(server.command, bin);
  assert.equal((await readdir(vault)).includes('.folio'), false);
  const scoped = await call('search', vault, '--card', 'proj-tidal.md', '--card', 'edu-estuary.md');
  assert.equal(scoped.scope, 'selected_cards_only');
  assert.ok(scoped.results.some((row: { subject: string }) => row.subject === 'project'));
  assert.deepEqual((await call('search', vault, 'drift', '--card', 'edu-estuary.md')).results, []);
  await assert.rejects(cli('search', vault, 'drift', '--card', 'invalid.md'));
  assert.equal((await readdir(vault)).includes('.folio'), false);
  await assert.rejects(cli('connect', vault, 'unknown'));
  for (const host of ['antigravity', 'claude', 'workbuddy']) {
    const config = (await call('connect', vault, host)).mcpServers.folio;
    assert.deepEqual(config.args, server.args);
    assert.equal(config.command, server.command);
  }
  const harness = parse(await cli('connect', vault, 'deepseek'))[0].config;
  assert.deepEqual(harness, { serverName: 'folio', transport: 'stdio', ...server });
  const toml = await cli('connect', vault, 'codex');
  assert.ok(toml.includes('args = ' + JSON.stringify(server.args)));
  assert.ok(toml.includes('command = ' + JSON.stringify(bin)));
  assert.deepEqual(await readdir(project), ['示例 vault']);
  console.log('Installed sample, version, no overwrite and all config shapes passed');

  assert.match((await call('extract', vault, 'raw/papers/tidal-notes.pdf', '--pages', '1')).text, /Tidal Notes/);
  assert.equal((await call('render', vault, slug)).page_count, 1);
  const archive = await call('export', vault, slug);
  assert.equal((await readFile(archive.pdf)).subarray(0, 4).toString(), '%PDF');
  console.log('Installed CLI extraction, pagination and export passed');

  await client.connect(new StdioClientTransport({
    ...server, env: { ...server.env, FOLIO_GRANITE_DIR: process.env.FOLIO_GRANITE_DIR ?? '' },
  }));
  assert.deepEqual((await client.listTools()).tools.map(t => t.name).sort(),
    ['folio_export', 'folio_extract_raw', 'folio_inspect', 'folio_interview', 'folio_render']);
  const invoke = async (name: string, args = {}) => {
    const res = await client.callTool({ name, arguments: args });
    assert.ok(!res.isError);
    return JSON.parse((res.content as { text: string }[])[0].text);
  };
  assert.equal((await invoke('folio_inspect')).cards.length, 4);
  if (process.env.FOLIO_GRANITE_DIR) {
    const query = '检测数据包丢失和时间戳漂移';
    const args = { subject: 'project', semantic: true };
    assert.equal((await call('search', vault, query, '--subject', 'project', '--semantic')).mode, 'granite_cpu');
    assert.deepEqual((await invoke('folio_inspect', { search: { query } })).results, []);
    assert.deepEqual((await invoke('folio_inspect', { search: { query, semantic: true } })).results, []);
    const hit = await invoke('folio_inspect', { search: { query, ...args } });
    const selected = { query, ...args, cards: ['proj-tidal.md'], sources: ['raw/papers/tidal-notes.pdf'] };
    const bounded = await invoke('folio_inspect', { search: selected });
    assert.equal(bounded.mode, 'granite_cpu');
    assert.deepEqual(bounded.results, hit.results);
    assert.deepEqual((await invoke('folio_inspect', { search: { ...selected, cards: ['edu-estuary.md'] } })).results, []);
    assert.equal(hit.mode, 'granite_cpu');
    assert.equal(hit.results[0].claim_id, 'replay-cases');
    assert.equal(hit.results[0].match, 'semantic_candidate');
    assert.equal(hit.results[0].subject, 'project');
    assert.equal(hit.results[0].evidence[0].page, 1);
    assert.deepEqual((await invoke('folio_inspect', { search: { query: '航空航天', ...args } })).results, []);
    console.log('Opt-in CPU CLI/stdio, Chinese-to-English, attribution and abstention passed');
  }
  assert.equal((await invoke('folio_render', { slug })).page_count, 1);
  const archived = await invoke('folio_export', { slug });
  assert.notEqual(archived.pdf, archive.pdf);
  assert.equal((await readFile(archived.pdf)).subarray(0, 4).toString(), '%PDF');
  const fork = await call('fork', vault, slug, 'follow-up');
  assert.equal(fork.target, 'inherited');
  await assert.rejects(cli('fork', vault, slug, 'follow-up'));
  const versions = await call('documents', vault);
  assert.ok(versions.variants.includes('follow-up'));
  assert.equal(versions.archives.filter((entry: { slug: string }) => entry.slug === slug).length, 2);
  assert.deepEqual(versions.review, []);
  console.log('Installed stdio initialize/list/inspect/render/export, independent fork and two separate archives passed');
} finally {
  await client.close();
  await rm(project, { recursive: true, force: true });
}
