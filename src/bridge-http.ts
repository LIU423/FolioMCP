import { randomBytes } from 'node:crypto';
import { createServer } from 'node:http';
import type { IncomingMessage, ServerResponse } from 'node:http';
import { once } from 'node:events';
import { readFile } from 'node:fs/promises';
import { WebSocket, WebSocketServer } from 'ws';
import { exportVariant } from './export.js';
import { createLibrary } from './library.js';
import { materialLimit } from './library-materials.js';
import { slugSchema } from './studio.js';
import type { Studio } from './studio.js';

export const studioUri = 'ui://folio-studio/index.html';
export const browserPreviewAccess = {
  network: 'loopback',
  lifetime: 'server-process',
} as const;
export const readStudioHtml = () => readFile(new URL('../dist/studio/index.html', import.meta.url), 'utf8');

function json(res: ServerResponse, status: number, data: unknown) {
  res.writeHead(status, { 'Content-Type': 'application/json; charset=utf-8' });
  res.end(JSON.stringify(data));
}

async function readBody(req: IncomingMessage) {
  let body = '';
  req.setEncoding('utf8');
  for await (const chunk of req) {
    body += chunk;
    if (body.length > 64_000) throw new Error('Request is too large');
  }
  return JSON.parse(body);
}

export async function startBridge(root: string, studio: Studio, library = createLibrary(root)) {
  const token = randomBytes(24).toString('base64url');
  let origin: string;
  let host: string;
  const http = createServer(async (req, res) => {
    res.setHeader('Cache-Control', 'no-store');
    res.setHeader('Referrer-Policy', 'no-referrer');
    res.setHeader('X-Content-Type-Options', 'nosniff');
    try {
      if (req.headers.host !== host || (req.headers.origin && req.headers.origin !== origin)) {
        json(res, 403, { error: 'Invalid origin' });
        return;
      }
      const url = new URL(req.url ?? '/', origin);
      if (req.method === 'GET' && url.pathname === '/') {
        const html = await readStudioHtml();
        res.writeHead(200, {
          'Content-Type': 'text/html; charset=utf-8',
          'Content-Security-Policy': "default-src 'none'; script-src 'unsafe-inline'; style-src 'unsafe-inline'; img-src blob: data:; connect-src 'self' ws://" + host + "; frame-ancestors 'none'; base-uri 'none'",
        });
        res.end(html);
        return;
      }
      if (req.headers.authorization !== `Bearer ${token}`) {
        json(res, 401, { error: 'Open the preview URL returned by folio_render.' });
        return;
      }
      if (req.method === 'GET' && url.pathname === '/api/library') {
        json(res, 200, await library.list());
      } else if (req.method === 'POST' && url.pathname === '/api/library/capability') {
        json(res, 200, await library.capability(await readBody(req)));
      } else if (req.method === 'POST' && url.pathname === '/api/library/private-assessments') {
        json(res, 200, await library.privateAssessments(await readBody(req)));
      } else if (req.method === 'POST' && url.pathname === '/api/library/facts') {
        json(res, 200, await library.facts(await readBody(req)));
      } else if (req.method === 'POST' && url.pathname === '/api/library/desk') {
        json(res, 200, await library.desk(await readBody(req)));
      } else if (req.method === 'POST' && url.pathname === '/api/library/save') {
        json(res, 200, await library.save(await readBody(req)));
      } else if (req.method === 'POST' && url.pathname === '/api/library/evidence') {
        const { source } = await readBody(req);
        json(res, 200, await library.material(source));
      } else if (req.method === 'POST' && url.pathname === '/api/library/preview') {
        const name = url.searchParams.get('name');
        if (name !== null) {
          const chunks: Buffer[] = [];
          let bytes = 0;
          for await (const chunk of req) {
            bytes += chunk.length;
            if (bytes > materialLimit) throw new Error('文件超过 20 MiB。');
            chunks.push(chunk);
          }
          json(res, 200, await library.preview(name, Buffer.concat(chunks)));
        } else {
          const { source } = await readBody(req);
          json(res, 200, await library.preview(source));
        }
      } else if (req.method === 'POST' && url.pathname === '/api/library/discard') {
        library.discard((await readBody(req)).ticket);
        json(res, 200, {});
      } else if (req.method === 'GET' && url.pathname === '/api/bundle') {
        json(res, 200, await studio.bundle(url.searchParams.get('slug') ?? undefined));
      } else if (req.method === 'POST' && url.pathname === '/api/patch') {
        const { slug, patch, edit } = await readBody(req);
        json(res, 200, await studio.patch(slugSchema.parse(slug), patch, edit));
      } else if (req.method === 'POST' && url.pathname === '/api/export') {
        const { slug } = await readBody(req);
        const outcome = await exportVariant(root, slugSchema.parse(slug));
        json(res, 'error' in outcome ? 409 : 200, outcome);
      } else {
        json(res, 404, { error: 'Unknown route' });
      }
    } catch (error) {
      if (!res.headersSent) json(res, 400, { error: (error as Error).message });
      else res.destroy();
    }
  });
  const sockets = new WebSocketServer({ noServer: true });
  http.on('upgrade', (req, socket, head) => {
    const url = URL.parse(req.url ?? '/', origin);
    if (!url || req.headers.host !== host || req.headers.origin !== origin ||
        url.pathname !== '/ws' || url.searchParams.get('token') !== token) {
      socket.destroy();
      return;
    }
    sockets.handleUpgrade(req, socket, head, (client) => sockets.emit('connection', client, req));
  });
  const announce = (slug: string) => {
    for (const client of sockets.clients) {
      if (client.readyState === WebSocket.OPEN) client.send(JSON.stringify({ slug }));
    }
  };
  studio.events.on('change', announce);
  const ready = once(http, 'listening');
  http.listen(0, '127.0.0.1');
  await ready;
  const address = http.address();
  if (!address || typeof address === 'string') throw new Error('Missing local bridge port');
  host = `127.0.0.1:${address.port}`;
  origin = `http://${host}`;
  return {
    libraryUrl: `${origin}/?view=library#token=${token}`,
    url(slug: string) { return `${origin}/?slug=${encodeURIComponent(slug)}#token=${token}`; },
    async close() {
      studio.events.off('change', announce);
      for (const client of sockets.clients) client.terminate();
      sockets.close();
      await new Promise<void>((done) => http.close(() => done()));
    },
  };
}
