// The local MCP server for AI Chat's Mail and messages tools (2026-12-15, bridge/ai-mail.mjs).
//
// One HTTP listener on 127.0.0.1 (a random port, never another interface), started on the first turn that needs it.
// Each turn registers its own tools and gets a fresh random secret; the CLI sends it as 'Authorization: Bearer
// <secret>'. A request without a registered secret gets 401. close() revokes the secret when the turn ends, so a
// secret is good for one turn only. The server speaks the MCP Streamable HTTP transport in its JSON-response form
// (POST /mcp, one JSON-RPC message per request; no SSE stream, no sessions): initialize, ping, tools/list and
// tools/call. It exposes only the turn's tools (search_mail, read_mail, search_chats, read_chat; save_attachment for
// Claude (workspace)). Browsers cannot use it: a request with an Origin header or a Host other than the loopback
// address and port is refused (DNS rebinding).
// Spec: https://modelcontextprotocol.io/specification/2025-06-18/basic/transports
import { createHash, randomBytes } from 'node:crypto';
import { createServer } from 'node:http';

const PROTOCOLS = ['2025-11-25', '2025-06-18', '2025-03-26', '2024-11-05'];
const MAX_BODY = 64 * 1024;
const SERVER_NAME = 'hud_mail';

const digest = secret => createHash('sha256').update(secret).digest('hex');

export function createMailMcp({ host = '127.0.0.1', version = '1' } = {}) {
  const turns = new Map(); // digest(secret) -> { tools, call }
  let listening = null;
  function start() {
    listening ??= new Promise((resolve, reject) => {
      const server = createServer((request, response) => { void handle(request, response, server); });
      server.on('error', reject);
      server.listen(0, host, () => {
        server.unref();
        resolve(server);
      });
    }).catch(error => { listening = null; throw error; });
    return listening;
  }
  const reply = (response, status, body) => {
    const data = body === undefined ? '' : JSON.stringify(body);
    response.writeHead(status, { 'content-type': 'application/json', 'cache-control': 'no-store',
      ...(data && { 'content-length': Buffer.byteLength(data) }) });
    response.end(data);
  };
  const rpcError = (id, code, message) => ({ jsonrpc: '2.0', id: id ?? null, error: { code, message } });
  async function handle(request, response, server) {
    try {
      const { port } = server.address();
      if (request.headers.origin !== undefined || ![`${host}:${port}`, `localhost:${port}`].includes(request.headers.host ?? '')) {
        return reply(response, 403, rpcError(null, -32000, 'forbidden'));
      }
      if (new URL(request.url ?? '/', 'http://local').pathname !== '/mcp') return reply(response, 404, rpcError(null, -32000, 'not found'));
      const auth = /^Bearer ([A-Za-z0-9_-]{32,128})$/.exec(request.headers.authorization ?? '');
      const turn = auth ? turns.get(digest(auth[1])) : undefined;
      if (!turn) return reply(response, 401, rpcError(null, -32001, 'unauthorized'));
      if (request.method !== 'POST') {
        response.writeHead(405, { allow: 'POST' });
        return response.end();
      }
      const chunks = [];
      let size = 0;
      for await (const chunk of request) {
        size += chunk.length;
        if (size > MAX_BODY) return reply(response, 413, rpcError(null, -32600, 'request too large'));
        chunks.push(chunk);
      }
      let message;
      try { message = JSON.parse(Buffer.concat(chunks).toString('utf8')); }
      catch { return reply(response, 400, rpcError(null, -32700, 'parse error')); }
      if (!message || typeof message !== 'object' || Array.isArray(message) || message.jsonrpc !== '2.0' || typeof message.method !== 'string') {
        // Responses from the client (none are expected) and batches are refused.
        return reply(response, 400, rpcError(message?.id, -32600, 'invalid request'));
      }
      // A notification (no id) is accepted with 202 and no body.
      if (message.id === undefined) return reply(response, 202);
      const { id, method, params } = message;
      if (method === 'initialize') {
        const asked = params?.protocolVersion;
        return reply(response, 200, { jsonrpc: '2.0', id, result: {
          protocolVersion: PROTOCOLS.includes(asked) ? asked : PROTOCOLS[1],
          capabilities: { tools: { listChanged: false } },
          serverInfo: { name: SERVER_NAME, version },
          instructions: 'Read-only access to the user\'s email and messaging chats for this one chat turn.',
        } });
      }
      if (method === 'ping') return reply(response, 200, { jsonrpc: '2.0', id, result: {} });
      if (method === 'tools/list') return reply(response, 200, { jsonrpc: '2.0', id, result: { tools: turn.tools } });
      if (method === 'tools/call') {
        const name = params?.name;
        if (typeof name !== 'string' || !turn.tools.some(tool => tool.name === name)) {
          return reply(response, 200, rpcError(id, -32602, 'unknown tool'));
        }
        const text = await turn.call(name, params?.arguments ?? {});
        return reply(response, 200, { jsonrpc: '2.0', id, result: { content: [{ type: 'text', text }],
          isError: /^Error: /.test(text) } });
      }
      return reply(response, 200, rpcError(id, -32601, 'method not found'));
    } catch {
      if (!response.headersSent) reply(response, 500, rpcError(null, -32603, 'internal error'));
      else response.destroy();
    }
  }
  // One turn's tools. Returns the URL, the secret and close() (revokes the secret).
  async function register(tools, call) {
    const server = await start();
    const secret = randomBytes(32).toString('base64url');
    const key = digest(secret);
    turns.set(key, { tools, call });
    const { port } = server.address();
    return { url: `http://${host}:${port}/mcp`, token: secret, name: SERVER_NAME, tools: tools.map(tool => tool.name),
      close: () => { turns.delete(key); } };
  }
  async function close() {
    turns.clear();
    const server = await listening?.catch(() => null);
    listening = null;
    await new Promise(resolve => server ? server.close(() => resolve()) : resolve());
  }
  return { register, close, active: () => turns.size };
}
