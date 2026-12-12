import { request } from '../http.mjs';
import { missing } from '../env.mjs';

// ClickUp API v2. Login: a personal API token from ClickUp settings, sent raw in the
// `Authorization` header (no Bearer prefix, per their docs).
const BASE = process.env.CLICKUP_BASE_URL ?? 'https://api.clickup.com/api/v2';

export const clickup = {
  id: 'clickup',
  role: 'tracker',
  label: 'ClickUp',
  login: 'Personal API token from ClickUp settings, sent raw in the Authorization header.',
  env: ['CLICKUP_TOKEN'],
  mcp: { url: 'https://mcp.clickup.com/mcp', oauth: true, tools: { getStory: 'clickup_get_task', search: 'clickup_search' } },
  async getStory(env, id) {
    const gone = missing(env, this.env);
    if (gone.length) throw new Error(`clickup: missing ${gone.join(', ')}`);
    const task = await request(`${BASE}/task/${encodeURIComponent(id)}`, {
      headers: { authorization: env.CLICKUP_TOKEN },
    });
    return {
      key: task.id,
      title: task.name,
      status: task.status?.status,
      type: task.custom_type ?? 'task',
      description: task.description ?? task.text_content ?? '',
      comments: [],
      links: [],
      source: 'clickup',
      fetched_at: new Date().toISOString(),
    };
  },
  async search(env, text) {
    const gone = missing(env, this.env);
    if (gone.length) throw new Error(`clickup: missing ${gone.join(', ')}`);
    if (!env.CLICKUP_TEAM_ID) throw new Error('clickup: missing CLICKUP_TEAM_ID (needed for search)');
    const res = await request(`${BASE}/team/${env.CLICKUP_TEAM_ID}/task?query=${encodeURIComponent(text)}&page=0`, {
      headers: { authorization: env.CLICKUP_TOKEN },
    });
    return (res.tasks ?? []).slice(0, 5).map((t) => ({ key: t.id, title: t.name, status: t.status?.status }));
  },
};
