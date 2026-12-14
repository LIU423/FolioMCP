import { randomUUID } from 'node:crypto';
import { once } from 'node:events';
import { createServer } from 'node:http';
import { StreamableHTTPServerTransport } from '@modelcontextprotocol/sdk/server/streamableHttp.js';
import { createFolioServer } from '../src/server.js';

const [root, allowedOrigin] = process.argv.slice(2);
if (!/^http:\/\/(localhost|127\.0\.0\.1):\d+$/.test(allowedOrigin ?? '')) {
  throw new Error('Pass the reference host loopback origin.');
}
const folio = await createFolioServer(root);
const transport = new StreamableHTTPServerTransport({ sessionIdGenerator: randomUUID });
await folio.server.connect(transport);
const server = createServer((req, res) => {
  if (req.url !== '/mcp' || (req.headers.origin && req.headers.origin !== allowedOrigin)) {
    res.writeHead(403).end();
    return;
  }
  res.setHeader('Access-Control-Allow-Origin', allowedOrigin);
  res.setHeader('Access-Control-Allow-Headers', 'Content-Type, MCP-Session-Id, MCP-Protocol-Version, Last-Event-ID');
  res.setHeader('Access-Control-Expose-Headers', 'MCP-Session-Id');
  res.setHeader('Access-Control-Allow-Methods', 'GET, POST, DELETE, OPTIONS');
  if (req.method === 'OPTIONS') res.writeHead(204).end();
  else void transport.handleRequest(req, res);
});
server.listen(0, '127.0.0.1');
await once(server, 'listening');
const address = server.address();
if (!address || typeof address === 'string') throw new Error('Expected loopback address.');
console.log(`http://127.0.0.1:${address.port}/mcp`);
process.stdin.resume();
process.stdin.once('end', () => { void folio.close().finally(() => server.closeAllConnections()); server.close(); });
