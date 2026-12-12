import { request } from '../http.mjs';
import { missing } from '../env.mjs';

// Linear GraphQL. Login: a personal API key, sent raw in the Authorization header.
export const linear = {
  id: 'linear',
  role: 'tracker',
  label: 'Linear',
  login: 'Personal API key from Linear settings > API, sent raw in the Authorization header.',
  env: ['LINEAR_API_KEY'],
  mcp: { url: 'https://mcp.linear.app/mcp', oauth: true, tools: { getStory: 'get_issue', search: 'search_issues' } },
  async getStory(env, id) {
    const gone = missing(env, this.env);
    if (gone.length) throw new Error(`linear: missing ${gone.join(', ')}`);
    const query = `query($id:String!){ issue(id:$id){ identifier title description state{name} comments{nodes{body createdAt user{name}}} } }`;
    const res = await request('https://api.linear.app/graphql', {
      method: 'POST',
      headers: { authorization: env.LINEAR_API_KEY, 'content-type': 'application/json' },
      body: { query, variables: { id } },
    });
    if (res.errors) throw new Error(`linear: ${res.errors.map((e) => e.message).join('; ')}`);
    const i = res.data.issue;
    return {
      key: i.identifier,
      title: i.title,
      status: i.state?.name,
      description: i.description ?? '',
      comments: (i.comments?.nodes ?? []).map((c) => ({ author: c.user?.name, at: c.createdAt, body: c.body })),
      links: [],
      source: 'linear',
      fetched_at: new Date().toISOString(),
    };
  },
  async search(env, text) {
    const gone = missing(env, this.env);
    if (gone.length) throw new Error(`linear: missing ${gone.join(', ')}`);
    const query = `query($q:String!){ searchIssues(term:$q, first:5){ nodes{ identifier title state{name} } } }`;
    const res = await request('https://api.linear.app/graphql', {
      method: 'POST',
      headers: { authorization: env.LINEAR_API_KEY, 'content-type': 'application/json' },
      body: { query, variables: { q: text } },
    });
    return (res.data?.searchIssues?.nodes ?? []).map((n) => ({ key: n.identifier, title: n.title, status: n.state?.name }));
  },
};
