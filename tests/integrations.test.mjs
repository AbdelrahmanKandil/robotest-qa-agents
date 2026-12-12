import test from 'node:test';
import assert from 'node:assert/strict';
import { createServer } from 'node:http';
import { getStory, search, check, describe, TRACKERS, IntegrationError } from '../harness/lib/integrations.mjs';
import { createMcpClient } from '../harness/lib/mcp.mjs';
import { figma } from '../harness/lib/providers/figma.mjs';
import { xray } from '../harness/lib/trackers/xray.mjs';

// A local stand-in for Jira and for an MCP server. The transports are real HTTP; the vendor
// is fake. That is the honest line: exercised against a mock, never against production.
function mockServer() {
  const calls = [];
  const server = createServer((req, res) => {
    let body = '';
    req.on('data', (d) => { body += d; });
    req.on('end', () => {
      calls.push({ method: req.method, url: req.url, auth: req.headers.authorization });
      const send = (code, obj) => { res.writeHead(code, { 'content-type': 'application/json' }); res.end(JSON.stringify(obj)); };
      if (req.url.startsWith('/rest/api/3/issue/') && req.method === 'GET') {
        return send(200, { key: 'PROJ-42', fields: { summary: 'Order total', description: { type: 'doc', content: [{ type: 'paragraph', content: [{ type: 'text', text: 'AC1 discount' }] }] }, status: { name: 'In Progress' }, issuetype: { name: 'Story' }, comment: { comments: [{ author: { displayName: 'PM' }, created: '2026-12-10', body: 'round half up' }] }, issuelinks: [] } });
      }
      if ((req.url.startsWith('/rest/api/3/issue') || req.url.startsWith('/rest/api/2/issue')) && req.method === 'POST') return send(201, { key: 'PROJ-101' });
      if (req.url.startsWith('/rest/api/3/search/jql')) return send(200, { issues: [{ key: 'PROJ-7', fields: { summary: 'Refund flow', status: { name: 'Done' } } }] });
      if (req.url === '/mcp' && req.method === 'POST') {
        const msg = JSON.parse(body);
        if (msg.method === 'initialize') return send(200, { jsonrpc: '2.0', id: msg.id, result: { protocolVersion: '2025-06-18', serverInfo: { name: 'mock' } } });
        if (msg.method === 'tools/call') {
          return send(200, { jsonrpc: '2.0', id: msg.id, result: { content: [{ type: 'text', text: JSON.stringify({ key: 'PROJ-42', title: 'Order total (via MCP)', description: 'from mcp' }) }] } });
        }
        return send(200, { jsonrpc: '2.0', id: msg.id, error: { message: 'unknown method' } });
      }
      send(404, { error: 'not found' });
    });
  });
  return new Promise((resolve) => server.listen(0, '127.0.0.1', () => resolve({ server, port: server.address().port, calls })));
}

const jiraEnv = (port) => ({ JIRA_BASE_URL: `http://127.0.0.1:${port}`, JIRA_EMAIL: 'qa@example.com', JIRA_API_TOKEN: 'tok' });

test('a story is fetched over the API transport', async () => {
  const { server, port, calls } = await mockServer();
  try {
    const story = await getStory('jira', 'PROJ-42', jiraEnv(port), { prefer: 'api' });
    assert.equal(story.transport, 'api');
    assert.equal(story.key, 'PROJ-42');
    assert.equal(story.title, 'Order total');
    assert.match(story.description, /AC1 discount/);
    assert.equal(story.comments[0].author, 'PM');
    assert.match(calls[0].auth, /^Basic /);
  } finally { server.close(); }
});

test('MCP answers first when it has a token, and the API is the fallback', async () => {
  const { server, port } = await mockServer();
  try {
    // Point the provider at the mock by hand: the real URL is Atlassian's.
    const provider = TRACKERS.jira;
    const original = provider.mcp.url;
    provider.mcp.url = `http://127.0.0.1:${port}/mcp`;
    const viaMcp = await getStory('jira', 'PROJ-42', { ...jiraEnv(port), MCP_JIRA_TOKEN: 't' });
    assert.equal(viaMcp.transport, 'mcp');
    assert.match(viaMcp.title, /via MCP/);
    const viaApi = await getStory('jira', 'PROJ-42', { ...jiraEnv(port), MCP_JIRA_TOKEN: 't' }, { prefer: 'api' });
    assert.equal(viaApi.transport, 'api');
    provider.mcp.url = original;
  } finally { server.close(); }
});

test('a failure names every transport it tried and what it needed', async () => {
  await assert.rejects(
    () => getStory('jira', 'PROJ-42', {}, { prefer: 'api' }),
    (err) => {
      assert.ok(err instanceof IntegrationError);
      assert.match(err.message, /no transport worked/);
      assert.match(err.message, /mcp:/);
      assert.match(err.message, /api: missing JIRA_BASE_URL, JIRA_EMAIL, JIRA_API_TOKEN/);
      assert.match(err.message, /\.env\.example/);
      return true;
    },
  );
});

test('the MCP client does a real initialize and tool call', async () => {
  const { server, port } = await mockServer();
  try {
    const client = createMcpClient({ url: `http://127.0.0.1:${port}/mcp`, token: 't' });
    const init = await client.initialize();
    assert.equal(init.protocolVersion, '2025-06-18');
    const result = await client.callTool('getJiraIssue', { issueKey: 'PROJ-42' });
    assert.equal(result.title, 'Order total (via MCP)');
  } finally { server.close(); }
});

test('search returns hits over the API', async () => {
  const { server, port } = await mockServer();
  try {
    const res = await search('jira', 'refund', jiraEnv(port), { prefer: 'api' });
    assert.equal(res.transport, 'api');
    assert.equal(res.results[0].key, 'PROJ-7');
  } finally { server.close(); }
});

test('a Figma frame becomes facts, not an image', () => {
  const node = { id: '12:34', name: 'Checkout / empty', type: 'FRAME', absoluteBoundingBox: { width: 390, height: 844 }, children: [
    { type: 'TEXT', characters: 'Your cart is empty' },
    { type: 'INSTANCE', name: 'Button/Primary', children: [{ type: 'TEXT', characters: 'Browse books' }] },
  ] };
  const facts = figma.factsFromNode(node);
  assert.equal(facts.frame, 'Checkout / empty');
  assert.deepEqual(facts.texts, ['Your cart is empty', 'Browse books']);
  assert.deepEqual(facts.controls, ['Button/Primary']);
  assert.equal(facts.size.w, 390);
});

test('the integrations check names the missing credential per provider', () => {
  const rows = check({ integrations: { tracker: { provider: 'jira' }, design: { provider: 'figma' } } }, {});
  const jira = rows.find((r) => r.role === 'tracker');
  assert.match(jira.status, /JIRA_BASE_URL/);
  const figmaRow = rows.find((r) => r.role === 'design');
  assert.match(figmaRow.status, /FIGMA_TOKEN/);
  assert.deepEqual(describe(TRACKERS.jira, jiraEnv(1)).missing, []);
});

test('Xray pushes a plan by creating Test issues, over real HTTP', async () => {
  const { server, port, calls } = await mockServer();
  try {
    const env = { ...jiraEnv(port), JIRA_PROJECT: 'PROJ', XRAY_CLIENT_ID: 'a', XRAY_CLIENT_SECRET: 'b' };
    const created = await xray.pushPlan(env, { story: 'PROJ-42', cases: [{ id: 'T-1', ac: 'AC1', given: 'g', when: 'w', then: 't', oracle: 'o' }] });
    assert.equal(created[0].key, 'PROJ-101');
    assert.equal(calls.at(-1).method, 'POST');
  } finally { server.close(); }
});

test('the browser fallback is opt-in and is the last resort', async () => {
  // disabled: the failure must name it as not enabled, after mcp and api were tried
  await assert.rejects(() => getStory('jira', 'PROJ-42', {}, { prefer: 'api', config: {} }), (err) => {
    assert.match(err.message, /api: missing/);
    assert.match(err.message, /browser: browser fallback is not enabled for tracker/);
    assert.ok(err.message.indexOf('api:') < err.message.indexOf('browser:'), 'api must be tried before the browser');
    return true;
  });
});

test('an enabled browser fallback says it needs playwright, not that it worked', async () => {
  const config = { integrations: { tracker: { provider: 'jira', browser: { enabled: true, url: 'https://example.atlassian.net' } } } };
  await assert.rejects(() => getStory('jira', 'PROJ-42', {}, { prefer: 'api', config }), (err) => {
    assert.match(err.message, /browser: browser fallback needs playwright installed/);
    return true;
  });
});

test('a UI write is only a success when it reads back', async () => {
  const { writeAndVerify } = await import('../harness/lib/browser.mjs');
  let written = false;
  const good = await writeAndVerify({ page: {}, write: async () => { written = true; }, readBack: async () => written, expect: (v) => v === true });
  assert.equal(good.verified, true);
  const bad = await writeAndVerify({ page: {}, write: async () => {}, readBack: async () => false, expect: (v) => v === true });
  assert.equal(bad.verified, false);
  assert.match(bad.note, /NOT verified/);
});
