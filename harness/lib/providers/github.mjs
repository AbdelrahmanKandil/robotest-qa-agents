import { request, bearer } from '../http.mjs';
import { missing } from '../env.mjs';

// GitHub REST. Login: a token with `repo` (or fine-grained Issues: read) in GITHUB_TOKEN.
export const github = {
  id: 'github',
  role: 'tracker',
  label: 'GitHub Issues',
  login: 'Token with Issues read scope in GITHUB_TOKEN; owner/repo in env.',
  env: ['GITHUB_TOKEN', 'GITHUB_REPO'],
  mcp: { url: 'https://api.githubcopilot.com/mcp/', oauth: true, tools: { getStory: 'get_issue', search: 'search_issues' } },
  async getStory(env, number) {
    const gone = missing(env, this.env);
    if (gone.length) throw new Error(`github: missing ${gone.join(', ')}`);
    const base = `https://api.github.com/repos/${env.GITHUB_REPO}`;
    const headers = { authorization: bearer(env.GITHUB_TOKEN), 'x-github-api-version': '2022-11-28' };
    const issue = await request(`${base}/issues/${encodeURIComponent(number)}`, { headers });
    const comments = await request(`${base}/issues/${number}/comments?per_page=50`, { headers });
    return {
      key: `#${issue.number}`,
      title: issue.title,
      status: issue.state,
      description: issue.body ?? '',
      comments: (comments ?? []).map((c) => ({ author: c.user?.login, at: c.created_at, body: c.body })),
      links: [],
      source: 'github',
      fetched_at: new Date().toISOString(),
    };
  },
  async search(env, text) {
    const gone = missing(env, this.env);
    if (gone.length) throw new Error(`github: missing ${gone.join(', ')}`);
    const res = await request(`https://api.github.com/search/issues?q=${encodeURIComponent(`${text} repo:${env.GITHUB_REPO}`)}&per_page=5`, {
      headers: { authorization: bearer(env.GITHUB_TOKEN), 'x-github-api-version': '2022-11-28' },
    });
    return (res.items ?? []).map((i) => ({ key: `#${i.number}`, title: i.title, status: i.state }));
  },
};
