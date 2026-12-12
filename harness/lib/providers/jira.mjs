import { request, basic } from '../http.mjs';
import { missing } from '../env.mjs';

// Jira Cloud REST v3. Login: an API token from id.atlassian.com (Security > API tokens),
// used as basic auth with the account email. That is the fallback when the Atlassian MCP
// server is not authorised in the host.
export const jira = {
  id: 'jira',
  role: 'tracker',
  label: 'Jira Cloud',
  login: 'API token from id.atlassian.com > Security > API tokens; basic auth as email:token.',
  env: ['JIRA_BASE_URL', 'JIRA_EMAIL', 'JIRA_API_TOKEN'],
  mcp: { url: 'https://mcp.atlassian.com/v2/mcp', oauth: true, tools: { getStory: 'getJiraIssue', search: 'searchJiraIssuesUsingJql' } },
  async getStory(env, key) {
    const gone = missing(env, this.env);
    if (gone.length) throw new Error(`jira: missing ${gone.join(', ')}`);
    const base = env.JIRA_BASE_URL.replace(/\/$/, '');
    const issue = await request(`${base}/rest/api/3/issue/${encodeURIComponent(key)}?fields=summary,description,status,issuetype,comment,issuelinks`, {
      headers: { authorization: basic(env.JIRA_EMAIL, env.JIRA_API_TOKEN) },
    });
    const f = issue.fields ?? {};
    return {
      key: issue.key,
      title: f.summary,
      status: f.status?.name,
      type: f.issuetype?.name,
      description: flatten(f.description),
      comments: (f.comment?.comments ?? []).map((c) => ({ author: c.author?.displayName, at: c.created, body: flatten(c.body) })),
      links: (f.issuelinks ?? []).map((l) => ({ type: l.type?.name, key: l.outwardIssue?.key ?? l.inwardIssue?.key })),
      source: 'jira',
      fetched_at: new Date().toISOString(),
    };
  },
  async search(env, text) {
    const gone = missing(env, this.env);
    if (gone.length) throw new Error(`jira: missing ${gone.join(', ')}`);
    const base = env.JIRA_BASE_URL.replace(/\/$/, '');
    const jql = `text ~ "${String(text).replace(/"/g, '')}" ORDER BY updated DESC`;
    const res = await request(`${base}/rest/api/3/search/jql?jql=${encodeURIComponent(jql)}&maxResults=5&fields=summary,status`, {
      headers: { authorization: basic(env.JIRA_EMAIL, env.JIRA_API_TOKEN) },
    });
    return (res.issues ?? []).map((i) => ({ key: i.key, title: i.fields?.summary, status: i.fields?.status?.name }));
  },
};

// Atlassian documents descriptions and comments as ADF (a JSON document), not text.
function flatten(node) {
  if (!node) return '';
  if (typeof node === 'string') return node;
  if (Array.isArray(node)) return node.map(flatten).join('');
  if (node.type === 'text') return node.text ?? '';
  if (node.type === 'hardBreak') return '\n';
  const inner = flatten(node.content ?? []);
  return node.type === 'paragraph' || node.type === 'heading' ? `${inner}\n` : inner;
}
