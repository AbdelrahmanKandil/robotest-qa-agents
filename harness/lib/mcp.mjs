import { request } from './http.mjs';

// A minimal MCP client over Streamable HTTP: initialize, then tools/call. Enough to use a
// hosted MCP server from the harness, and small enough to read in one sitting.
//
// Auth: hosted servers use OAuth, which only the host (Claude Code, Codex, Cursor) can do
// interactively. When a bearer token is in the environment the harness can call the server
// directly; otherwise it reports that MCP needs the host's OAuth and the caller falls back
// to the API transport.
export class McpError extends Error {}

export function createMcpClient({ url, token, headers = {}, timeoutMs = 20000 }) {
  let sessionId = null;
  let nextId = 1;

  async function rpc(method, params) {
    const id = nextId++;
    const res = await request(url, {
      method: 'POST',
      headers: {
        'content-type': 'application/json',
        accept: 'application/json, text/event-stream',
        ...(token ? { authorization: `Bearer ${token}` } : {}),
        ...(sessionId ? { 'mcp-session-id': sessionId } : {}),
        ...headers,
      },
      body: { jsonrpc: '2.0', id, method, params },
      timeoutMs,
    });
    // Streamable HTTP may answer with JSON or with an SSE frame containing the JSON.
    const message = typeof res === 'string' && res.includes('data:')
      ? JSON.parse(res.split('\n').filter((l) => l.startsWith('data:')).map((l) => l.slice(5).trim()).join(''))
      : res;
    if (message?.error) throw new McpError(`${method}: ${message.error.message ?? JSON.stringify(message.error)}`);
    return message?.result;
  }

  return {
    async initialize() {
      const result = await rpc('initialize', {
        protocolVersion: '2025-06-18',
        capabilities: {},
        clientInfo: { name: 'robotest-qa-agents', version: '0.1.0' },
      });
      return result;
    },
    async callTool(name, args) {
      const result = await rpc('tools/call', { name, arguments: args });
      if (result?.isError) throw new McpError(`tool ${name} returned an error: ${JSON.stringify(result.content)}`);
      const text = (result?.content ?? []).filter((c) => c.type === 'text').map((c) => c.text).join('\n');
      try { return JSON.parse(text); } catch { return text; }
    },
  };
}
