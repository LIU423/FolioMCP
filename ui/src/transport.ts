import { App } from '@modelcontextprotocol/ext-apps';
import type { Bundle, Edit, LayoutPatch } from '../../src/studio.js';

type ExportResult = { pdf: string; typ: string };
type Transport = {
  bundle(slug?: string, seen?: number): Promise<Bundle>;
  patch(slug: string, patch: LayoutPatch, edit: Edit): Promise<void>;
  exportPdf(slug: string): Promise<ExportResult>;
  subscribe(callback: (slug?: string) => void): () => void;
  context?: (text: string) => Promise<void>;
};

const token = new URLSearchParams(location.hash.slice(1)).get('token');
export async function request<T>(path: string, data?: unknown): Promise<T> {
  const response = await fetch(path, {
    method: data === undefined ? 'GET' : 'POST',
    headers: { Authorization: `Bearer ${token ?? ''}`,
      'Content-Type': data instanceof Blob ? 'application/octet-stream' : 'application/json' },
    body: data instanceof Blob ? data : data === undefined ? undefined : JSON.stringify(data),
  });
  const result = await response.json();
  if (!response.ok) throw new Error(result.error);
  return result;
}

function browserTransport(): Transport {
  return {
    bundle: (slug) => request(`/api/bundle${slug ? `?slug=${encodeURIComponent(slug)}` : ''}`),
    async patch(slug, patch, edit) { await request('/api/patch', { slug, patch, edit }); },
    exportPdf: (slug) => request('/api/export', { slug }),
    subscribe(callback) {
      let socket: WebSocket;
      let stopped = false;
      let retry: ReturnType<typeof setTimeout>;
      function connect() {
        const url = new URL('/ws', location.href);
        url.protocol = 'ws:';
        url.searchParams.set('token', token ?? '');
        socket = new WebSocket(url);
        socket.onopen = () => callback();
        socket.onmessage = (event) => callback(JSON.parse(event.data).slug);
        socket.onclose = () => { if (!stopped) retry = setTimeout(connect, 750); };
      }
      connect();
      return () => { stopped = true; clearTimeout(retry); socket.close(); };
    },
  };
}

async function appTransport(): Promise<Transport> {
  const app = new App({ name: 'Folio Studio', version: '0.1.0' });
  let initialSlug: string | undefined;
  let listener: ((slug?: string) => void) | undefined;
  app.ontoolinput = ({ arguments: args }) => {
    if (typeof args?.slug === 'string') {
      initialSlug = args.slug;
      listener?.();
    }
  };
  await app.connect();
  async function call(name: string, args: Record<string, unknown>) {
    const result = await app.callServerTool({ name, arguments: args });
    if (result.isError) {
      const message = result.content.find((entry) => entry.type === 'text')?.text;
      throw new Error(message ?? 'The host rejected the tool call.');
    }
    return result;
  }
  return {
    async bundle(slug, seen) {
      const result = await call('folio_ui_get_bundle', { slug: slug ?? initialSlug, seen });
      if (!result._meta?.bundle) throw new Error('The host did not forward the Folio bundle.');
      return result._meta.bundle as Bundle;
    },
    async patch(slug, patch, edit) { await call('folio_ui_patch_layout', { slug, patch, edit }); },
    async exportPdf(slug) {
      const result = await call('folio_export', { slug });
      const text = result.content.find((entry) => entry.type === 'text')?.text;
      if (!text) throw new Error('No export path returned.');
      return JSON.parse(text);
    },
    subscribe(callback) {
      listener = callback;
      const timer = setInterval(callback, 1200);
      return () => { listener = undefined; clearInterval(timer); };
    },
    context: app.getHostCapabilities()?.updateModelContext ? async (text) => {
      await app.updateModelContext({ content: [{ type: 'text', text }] });
    } : undefined,
  };
}

export function connectTransport(): Promise<Transport> {
  return window.parent === window ? Promise.resolve(browserTransport()) : appTransport();
}
export type { Transport };
