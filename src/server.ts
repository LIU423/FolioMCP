import { fileURLToPath } from 'node:url';
import { join, resolve } from 'node:path';
import { RESOURCE_MIME_TYPE, registerAppResource, registerAppTool } from '@modelcontextprotocol/ext-apps/server';
import { McpServer } from '@modelcontextprotocol/sdk/server/mcp.js';
import { StdioServerTransport } from '@modelcontextprotocol/sdk/server/stdio.js';
import { z } from 'zod';
import { browserPreviewAccess, readStudioHtml, startBridge, studioUri } from './bridge-http.js';
import { exportVariant } from './export.js';
import { createInterviewHandler, interviewSchema } from './interview.js';
import { createLibrary } from './library.js';
import { extractRaw } from './raw-extract.js';
import { searchCards, searchSchema } from './search.js';
import { trace } from './trace.js';
import { atomicWrite } from './storage.js';
import { createStudio, editSchema, layoutPatchSchema, slugSchema } from './studio.js';
import { localTypst, readCache } from './typst-runtime.js';
import type { compilePreview } from './typst.js';
import { listCards, listVariants } from './workspace.js';

type Preview = Awaited<ReturnType<typeof compilePreview>>;

export async function createFolioServer(workspace: string, onPreview?: (slug: string, result: Preview | Error) => void) {
  const root = resolve(workspace);
  const server = new McpServer({ name: 'folio-mcp', version: '0.1.1' });
  const studio = createStudio(root, onPreview);
  await studio.ready;
  const library = createLibrary(root);
  const bridge = await startBridge(root, studio, library);

  let cacheWrite = Promise.resolve();
  function remember(slug: string) {
    const updated = cacheWrite.then(() => atomicWrite(join(root, '.folio', 'cache.json'), JSON.stringify({
      ...readCache(root), last_active_variant: slug, last_actor: process.env.FOLIO_ACTOR || 'mcp',
      last_action_at: new Date().toISOString(),
    })));
    cacheWrite = updated.catch(() => {});
    return updated;
  }

  function result(value: unknown, isError = false) {
    const text = (typeof value === 'string' ? value : JSON.stringify(value))
      .replace(/<\/?svg\b/gi, '[svg]').replace(/data:image\/[^\s"']+/gi, '[image omitted]');
    return { content: [{ type: 'text' as const, text }], ...(isError ? { isError: true } : {}) };
  }

  async function respond(action: () => Promise<unknown>) {
    try {
      const value = await action();
      return result(value, typeof value === 'object' && value !== null && 'error' in value);
    } catch (error) {
      const failure = error as Error & { stderr?: string };
      return result((failure.stderr || failure.message).slice(0, 800), true);
    }
  }

  // Validate slugs without repeating the regex in three discovery schemas.
  const slugInput = z.string().refine(value => slugSchema.safeParse(value).success, 'Invalid slug');
  const interview = createInterviewHandler(root);
  server.registerTool('folio_interview', {
    description: 'Consent required. Guided interview skill: progress, propose/apply facts, desk, research, capability Claim review.',
    inputSchema: interviewSchema,
  }, input => respond(async () => input.action === 'capability'
    ? library.capability(input.changes?.op === 'review' ? { ...input.changes, consent: input.consent } : input.changes)
    : input.action === 'desk' ? library.desk(input) : input.action === 'propose' || input.action === 'apply'
    ? library.facts(input) : interview(input)));

  server.registerTool('folio_inspect', {
    description: 'List cards/variants, search or trace stale references. Hits are not proof.',
    inputSchema: { search: searchSchema.optional(), trace: slugInput.optional() },
  }, ({ search, trace: slug }) => respond(async () => {
    if (slug) {
      if (search) throw new Error('Choose trace or search, not both.');
      const { documents, review } = await trace(root, slug);
      const first = review.slice(0, 6).map(({ location, reason }) => ({
        location: location.slice(0, 140), reason: reason.slice(0, 72),
      }));
      return { references: documents.length, alerts: review.length, review: first, more: first.length < review.length };
    }
    if (search) return searchCards(root, search);
    return {
      workspace_root: root, typst_ready: Boolean(await localTypst().catch(() => undefined)),
      last_active_variant: readCache(root).last_active_variant ?? null,
      cards: await listCards(root), variants: await listVariants(root),
    };
  }));
  server.registerTool('folio_extract_raw', {
    description: 'Local PDF/DOCX text, pages from 1.',
    inputSchema: { file_path: z.string(), query: z.string().optional(), pages: z.string().optional() },
  }, ({ file_path, query, pages }) => respond(() => extractRaw(root, file_path, query, pages)));
  registerAppTool(server, 'folio_render', {
    description: 'Render, paginate and open Studio.',
    inputSchema: { slug: slugInput },
    _meta: { ui: { resourceUri: studioUri } },
  }, ({ slug }) => respond(async () => {
    const { preview, error } = await studio.refresh(slug);
    if (error || !preview) throw new Error(error ?? 'No preview');
    await remember(slug);
    return {
      ...preview.telemetry,
      studio: { slug, resource_uri: studioUri, browser_fallback: browserPreviewAccess },
      preview_url: bridge.url(slug),
    };
  }));
  registerAppTool(server, 'folio_export', {
    description: 'Archive a PDF and its frozen source.',
    inputSchema: { slug: slugInput, jd_text: z.string().optional() },
    _meta: { ui: { resourceUri: studioUri } },
  }, ({ slug, jd_text }) => respond(() => exportVariant(root, slug, jd_text)));

  registerAppResource(server, 'Folio Studio', studioUri, {}, async () => {
    registerStudioTools();
    return { contents: [{ uri: studioUri, mimeType: RESOURCE_MIME_TYPE, text: await readStudioHtml() }] };
  });
  server.server.oninitialized = () => {
    const capabilities = server.server.getClientCapabilities() as { extensions?: Record<string, unknown> };
    if (capabilities?.extensions?.['io.modelcontextprotocol/ui']) registerStudioTools();
  };
  let studioToolsRegistered = false;
  function registerStudioTools() {
    if (studioToolsRegistered) return;
    studioToolsRegistered = true;
    const appOnly = { ui: { resourceUri: studioUri, visibility: ['app' as const] } };
    registerAppTool(server, 'folio_ui_get_bundle', {
      description: 'Load the Studio preview and outline.',
      inputSchema: { slug: slugSchema.optional(), seen: z.number().optional() }, _meta: appOnly,
    }, async ({ slug, seen }) => ({
      content: [], _meta: { bundle: await studio.bundle(slug ?? readCache(root).last_active_variant, seen) },
    }));
    registerAppTool(server, 'folio_ui_patch_layout', {
      description: 'Save Studio layout controls or one selected draft text field.',
      inputSchema: { slug: slugSchema, patch: layoutPatchSchema, edit: editSchema.optional() }, _meta: appOnly,
    }, async ({ slug, patch, edit }) => {
      await studio.patch(slug, patch, edit);
      return { content: [] };
    });
  }

  let closing: Promise<void> | undefined;
  function close() {
    return closing ??= (async () => {
      await Promise.all([studio.close(), bridge.close()]);
      await server.close();
    })();
  }
  return { server, close, previewUrl: bridge.url };
}

export async function runStdio(workspace: string) {
  const folio = await createFolioServer(workspace);
  const transport = new StdioServerTransport();
  transport.onclose = () => { void folio.close(); };
  await folio.server.connect(transport);
}

if (process.argv[1] && ['server.js', 'server.ts'].some((name) =>
  resolve(process.argv[1]) === fileURLToPath(new URL(name, import.meta.url)))) {
  await runStdio(process.argv[2] ?? process.cwd());
}
