import { jira } from './providers/jira.mjs';
import { azureDevOps } from './providers/azure-devops.mjs';
import { clickup as clickupTracker } from './providers/clickup.mjs';
import { linear } from './providers/linear.mjs';
import { github } from './providers/github.mjs';
import { figma } from './providers/figma.mjs';
import { xray } from './trackers/xray.mjs';
import { zephyr } from './trackers/zephyr.mjs';
import { azureTestPlans } from './trackers/azure-test-plans.mjs';
import { clickup as clickupTests } from './trackers/clickup.mjs';
import { createMcpClient } from './mcp.mjs';
import { browserTransport, BrowserUnavailable } from './browser.mjs';
import { missing } from './env.mjs';

// Two transports behind one adapter. MCP first when the host can authorise it, then the
// provider's REST API with credentials from .env. A failure names every transport tried
// and every credential it needed, because "integration failed" is not an error message.
export const TRACKERS = { jira, 'azure-devops': azureDevOps, clickup: clickupTracker, linear, github };
export const TEST_MANAGEMENT = { xray, zephyr, 'azure-test-plans': azureTestPlans, clickup: clickupTests };
export const DESIGN = { figma };

export const ALL = { ...TRACKERS, ...TEST_MANAGEMENT, ...DESIGN };

export class IntegrationError extends Error {}

const mcpTokenVar = (id) => `MCP_${id.toUpperCase().replace(/-/g, '_')}_TOKEN`;

export function describe(provider, env) {
  const gone = missing(env, provider.env ?? []);
  const mcp = provider.mcp ?? null;
  return {
    id: provider.id,
    role: provider.role,
    label: provider.label,
    login: provider.login,
    env: provider.env ?? [],
    missing: gone,
    api: { ready: gone.length === 0, missing: gone },
    mcp: mcp
      ? { url: mcp.url, oauth: !!mcp.oauth, requiresDesktop: !!mcp.requiresDesktop, tokenVar: mcpTokenVar(provider.id), ready: !!mcp.url && !mcp.requiresDesktop && (!mcp.oauth || !!env[mcpTokenVar(provider.id)]), requiresDesktop: !!mcp.requiresDesktop }
      : null,
    docs: provider.docs,
    proven: provider.proven === true,
  };
}

async function viaMcp(provider, env, call) {
  const spec = provider.mcp;
  if (!spec?.url) return { ok: false, reason: 'no MCP endpoint for this provider' };
  const token = env[mcpTokenVar(provider.id)];
  if (spec.oauth && !token) {
    return { ok: false, reason: `MCP needs OAuth in the host (or ${mcpTokenVar(provider.id)} in .env)` };
  }
  try {
    const client = createMcpClient({ url: spec.url, token, timeoutMs: 15000 });
    await client.initialize();
    return { ok: true, value: await call(client) };
  } catch (err) {
    return { ok: false, reason: `${spec.url}: ${err.message}` };
  }
}

// Fetch a story through whichever transport works, and say which one answered.
export async function getStory(providerId, key, env, { prefer = 'mcp', config = {}, cwd = process.cwd() } = {}) {
  const provider = TRACKERS[providerId];
  if (!provider) throw new IntegrationError(`unknown tracker "${providerId}". Known: ${Object.keys(TRACKERS).join(', ')}`);
  const attempts = [];
  // MCP, then API, then the browser as the last resort and only when it is switched on.
  const order = prefer === 'api' ? ['api', 'mcp', 'browser'] : ['mcp', 'api', 'browser'];

  for (const transport of order) {
    if (transport === 'mcp') {
      const res = await viaMcp(provider, env, async (client) => {
        const raw = await client.callTool(provider.mcp.tools.getStory, { issueKey: key, issueIdOrKey: key, id: key });
        return { key, title: raw?.summary ?? raw?.title, description: raw?.description ?? '', source: providerId, transport: 'mcp', fetched_at: new Date().toISOString(), raw };
      });
      if (res.ok) return res.value;
      attempts.push(`mcp: ${res.reason}`);
      continue;
    }
    if (transport === 'browser') {
      try {
        const res = await browserTransport({ provider, config, role: 'tracker', action: 'getStory', params: { key }, cwd });
        return { ...res.value, transport: 'browser', transport_note: res.note };
      } catch (err) {
        attempts.push(`browser: ${err.message}`);
        continue;
      }
    }
    const gone = missing(env, provider.env ?? []);
    if (gone.length) { attempts.push(`api: missing ${gone.join(', ')}`); continue; }
    try {
      const story = await provider.getStory(env, key);
      return { ...story, transport: 'api' };
    } catch (err) {
      attempts.push(`api: ${err.message}`);
    }
  }
  throw new IntegrationError(`${providerId}: no transport worked. ${attempts.join(' | ')}. See .env.example`);
}

export async function search(providerId, text, env, { prefer = 'mcp' } = {}) {
  const provider = TRACKERS[providerId];
  if (!provider) throw new IntegrationError(`unknown tracker "${providerId}"`);
  const attempts = [];
  if (prefer === 'mcp') {
    const res = await viaMcp(provider, env, (client) => client.callTool(provider.mcp.tools.search, { jql: text, query: text, term: text }));
    if (res.ok) return { transport: 'mcp', results: res.value };
    attempts.push(`mcp: ${res.reason}`);
  }
  const gone = missing(env, provider.env ?? []);
  if (gone.length) throw new IntegrationError(`${providerId}: missing ${gone.join(', ')}. ${attempts.join(' | ')}`);
  return { transport: 'api', results: await provider.search(env, text) };
}

export function check(config, env = process.env) {
  const rows = [];
  for (const role of ['tracker', 'testManagement', 'chat', 'design', 'git']) {
    const selected = config.integrations?.[role]?.provider ?? null;
    if (!selected) { rows.push({ role, provider: null, status: 'not configured', transports: [], missing: [] }); continue; }
    const provider = ALL[selected] ?? null;
    if (!provider) { rows.push({ role, provider: selected, status: 'unknown provider', transports: [], missing: [] }); continue; }
    const d = describe(provider, env);
    const transports = [];
    if (d.mcp?.ready) transports.push('mcp');
    if (d.api.ready) transports.push('api');
    rows.push({
      role,
      provider: selected,
      status: transports.length
        ? `ready (${transports.join(' -> ')})`
        : d.mcp?.requiresDesktop
          ? 'needs the Figma desktop app running, or FIGMA_TOKEN'
          : `needs credentials: ${d.missing.join(', ') || 'MCP authorisation'}`,
      transports,
      missing: d.missing,
      login: d.login,
    });
  }
  return rows;
}

export function render(rows) {
  const w = Math.max(...rows.map((r) => r.role.length));
  return rows.map((r) => `${r.role.padEnd(w)}  ${(r.provider ?? '-').padEnd(16)}  ${r.status}`).join('\n');
}
