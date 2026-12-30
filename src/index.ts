#!/usr/bin/env node
import { mkdir, writeFile } from 'node:fs/promises';
import { join, resolve } from 'node:path';
import { parseArgs } from 'node:util';
import { fileURLToPath } from 'node:url';
import { installCodex } from '../plugin/install.js';
import { browserPreviewAccess, startBridge } from './bridge-http.js';
import { localFolder } from './library-materials.js';
import { createStudio, slugSchema } from './studio.js';
import { connection, createDemo, quickstart, version } from './onboarding.js';
import { listCards, listVariants } from './workspace.js';
import { extractRaw } from './raw-extract.js';
import { compilePreview } from './typst.js';
import { exportVariant } from './export.js';
import { documents, forkVariant } from './documents.js';
import { withIndex } from './card-index.js';
import { checkCards } from './cards.js';
import { searchCards } from './search.js';
import { trace } from './trace.js';
import { runStdio } from './server.js';

const usage = `FolioMCP
  folio-mcp --version
  folio-mcp quickstart <demo_dir> [doctor|library|studio|stdio|codex|antigravity|claude|deepseek|workbuddy]
  folio-mcp demo <new_vault_dir>
  folio-mcp connect <vault_dir> [stdio|codex|antigravity|claude|deepseek|workbuddy]
  folio-mcp inspect <vault_dir>
  folio-mcp documents <vault_dir>
  folio-mcp fork <vault_dir> <source_slug> <new_slug>
  folio-mcp extract <vault_dir> <raw_file> [--pages RANGE] [--query TEXT]
  folio-mcp render <vault_dir> <slug>
  folio-mcp studio <vault_dir> <slug> [--json]
  folio-mcp export <vault_dir> <slug>
  folio-mcp init <vault_dir>
  folio-mcp library <vault_dir>
  folio-mcp check-cards <vault_dir>
  folio-mcp trace <vault_dir> [variant_slug]
  folio-mcp search <vault_dir> [query] [--card FILE ...] [--semantic] [--source REF ...] [--type T] [--date TEXT] [--tag TAG] [--subject S] [--verification V] [--limit N] [--offset N]
  folio-mcp reindex <vault_dir>
  folio-mcp serve [vault_dir]
  folio-mcp install --workspace <vault_dir>`;

async function writeIfMissing(path: string, contents: string) {
  try {
    await writeFile(path, contents, { flag: 'wx' });
  } catch (error) {
    if ((error as NodeJS.ErrnoException).code !== 'EEXIST') throw error;
  }
}

async function initVault(root: string) {
  await Promise.all(['cards', 'raw', 'variants', 'templates', 'exports'].map((name) =>
    mkdir(join(root, name), { recursive: true })));
  await Promise.all([
    writeIfMissing(join(root, 'profile.yaml'), 'name:\n  en: Your Name\n'),
    writeIfMissing(join(root, '.gitignore'), '.folio/\nexports/\n'),
  ]);
}

async function main(args: string[]) {
  const [command, ...flags] = args;
  if (!command || command === '--help' || command === '-h') {
    console.log(usage);
    return;
  }
  if (command === '--version' && !flags.length) {
    console.log(await version());
    return;
  }
  if (command === 'quickstart' && (flags.length === 1 || flags.length === 2)) {
    const next = await quickstart(resolve(flags[0]), flags[1]);
    if (next) await main(next);
    return;
  }
  if (command === 'demo' && flags.length === 1) {
    console.log(JSON.stringify(await createDemo(resolve(flags[0]))));
    return;
  }
  if (command === 'connect' && (flags.length === 1 || flags.length === 2)) {
    console.log(await connection(resolve(flags[0]), process.argv[1], flags[1]));
    return;
  }
  if (command === 'documents' && flags.length === 1) {
    console.log(JSON.stringify(await documents(resolve(flags[0])), null, 2));
    return;
  }
  if (command === 'fork' && flags.length === 3) {
    console.log(JSON.stringify(await forkVariant(resolve(flags[0]), flags[1], flags[2])));
    return;
  }
  if (command === 'inspect' && flags.length === 1) {
    const root = resolve(flags[0]);
    console.log(JSON.stringify({ cards: await listCards(root), variants: await listVariants(root) }));
    return;
  }
  if (command === 'extract' && flags.length >= 2) {
    const { values } = parseArgs({ args: flags.slice(2),
      options: { pages: { type: 'string' }, query: { type: 'string' } } });
    console.log(JSON.stringify({ text: await extractRaw(resolve(flags[0]), flags[1], values.query, values.pages) }));
    return;
  }
  if ((command === 'render' || command === 'export') && flags.length === 2) {
    const root = resolve(flags[0]);
    const slug = slugSchema.parse(flags[1]);
    const result = command === 'render' ? (await compilePreview(root, slug)).telemetry : await exportVariant(root, slug);
    console.log(JSON.stringify(result));
    if ('error' in result) process.exitCode = 1;
    return;
  }
  if (command === 'init' && flags.length === 1) {
    const path = resolve(flags[0]);
    await initVault(path);
    console.log(`Initialized Folio vault at ${path}`);
    return;
  }
  if ((command === 'library' && flags.length === 1) || (command === 'studio' && flags.length >= 2)) {
    const machineReadable = command === 'studio' && parseArgs({
      args: flags.slice(2), options: { json: { type: 'boolean' } },
    }).values.json;
    const root = resolve(flags[0]);
    const slug = command === 'studio' ? slugSchema.parse(flags[1]) : undefined;
    await Promise.all([localFolder(root, 'cards'), localFolder(root, 'raw')]);
    const studio = createStudio(root);
    try {
      await studio.ready;
      if (slug && !(await listVariants(root)).includes(slug)) throw new Error('Unknown variant');
      const bridge = await startBridge(root, studio);
      const url = slug ? bridge.url(slug) : bridge.libraryUrl;
      console.log(machineReadable
        ? JSON.stringify({ slug, url, transport: 'http', ...browserPreviewAccess })
        : url);
      await new Promise<void>(done => {
        process.once('SIGINT', done);
        process.once('SIGTERM', done);
      });
      await bridge.close();
    } finally {
      await studio.close();
    }
    return;
  }
  if (command === 'trace' && (flags.length === 1 || flags.length === 2)) {
    const report = await trace(resolve(flags[0]), flags[1]);
    console.log(JSON.stringify(report, null, 2));
    if (report.review.length) process.exitCode = 1;
    return;
  }
  if (command === 'check-cards' && flags.length === 1) {
    const report = await checkCards(resolve(flags[0]));
    console.log(JSON.stringify(report, null, 2));
    if (report.errors.length) process.exitCode = 1;
    return;
  }
  if (command === 'reindex' && flags.length === 1) {
    const { indexed, files, recovered } = await withIndex(resolve(flags[0]), true, () => null);
    console.log(JSON.stringify({ indexed, files, recovered }));
    return;
  }
  if (command === 'search' && flags.length) {
    const option = { type: 'string' } as const;
    const { values, positionals } = parseArgs({
      args: flags.slice(1), allowPositionals: true,
      options: { card: { ...option, multiple: true }, source: { ...option, multiple: true },
        semantic: { type: 'boolean' }, type: option, date: option, tag: option, subject: option, verification: option, limit: option, offset: option },
    });
    const { limit, offset, card: cards, source: sources, ...filters } = values;
    const query = positionals.join(' ') || undefined;
    console.log(JSON.stringify(await searchCards(resolve(flags[0]), {
      ...filters, cards, sources, query, limit: limit === undefined ? undefined : Number(limit),
      offset: offset === undefined ? undefined : Number(offset),
    }), null, 2));
    return;
  }
  if (command === 'serve' && flags.length <= 1) {
    await runStdio(resolve(flags[0] ?? process.cwd()));
    return;
  }
  if (command === 'install' && flags[0] === '--workspace' && flags.length === 2) {
    const path = resolve(flags[1]);
    await initVault(path);
    const skill = await installCodex(path, fileURLToPath(import.meta.url));
    console.log(`Installed Codex MCP server "folio" and skills folio-guided-interview and folio at ${skill}`);
    return;
  }
  throw new Error(usage);
}

try {
  await main(process.argv.slice(2));
} catch (error) {
  console.error((error as Error).message);
  process.exitCode = 1;
}
