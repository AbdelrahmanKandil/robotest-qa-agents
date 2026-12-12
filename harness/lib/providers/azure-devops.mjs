import { request, basic } from '../http.mjs';
import { missing } from '../env.mjs';

// Azure DevOps REST 7.1. Login: a Personal Access Token with Work Items (read) scope,
// basic auth with an empty user name. `az boards` works too, but the token path is the
// one that survives a machine with no Azure CLI.
export const azureDevOps = {
  id: 'azure-devops',
  role: 'tracker',
  label: 'Azure DevOps Boards',
  login: 'PAT with Work Items (read) scope; basic auth as :PAT. Org and project in env.',
  env: ['AZURE_DEVOPS_ORG', 'AZURE_DEVOPS_PROJECT', 'AZURE_DEVOPS_PAT'],
  mcp: { url: null, oauth: true, tools: { getStory: 'wit_get_work_item', search: 'search_workitem' }, note: 'run `npx -y @azure-devops/mcp <org>` and let the host sign in with Microsoft' },
  async getStory(env, id) {
    const gone = missing(env, this.env);
    if (gone.length) throw new Error(`azure-devops: missing ${gone.join(', ')}`);
    const org = env.AZURE_DEVOPS_ORG.replace(/\/$/, '');
    const url = `${org}/${env.AZURE_DEVOPS_PROJECT}/_apis/wit/workitems/${encodeURIComponent(id)}?api-version=7.1&$expand=all`;
    const item = await request(url, { headers: { authorization: basic('', env.AZURE_DEVOPS_PAT) } });
    const f = item.fields ?? {};
    return {
      key: String(item.id),
      title: f['System.Title'],
      status: f['System.State'],
      type: f['System.WorkItemType'],
      description: f['System.Description'] ?? '',
      acceptance: f['Microsoft.VSTS.Common.AcceptanceCriteria'] ?? '',
      comments: [],
      links: [],
      source: 'azure-devops',
      fetched_at: new Date().toISOString(),
    };
  },
  async search(env, text) {
    const gone = missing(env, this.env);
    if (gone.length) throw new Error(`azure-devops: missing ${gone.join(', ')}`);
    const org = env.AZURE_DEVOPS_ORG.replace(/\/$/, '');
    const wiql = { query: `SELECT [System.Id] FROM WorkItems WHERE [System.Title] CONTAINS '${String(text).replace(/'/g, "''")}'` };
    const res = await request(`${org}/${env.AZURE_DEVOPS_PROJECT}/_apis/wit/wiql?api-version=7.1&$top=5`, {
      method: 'POST',
      headers: { authorization: basic('', env.AZURE_DEVOPS_PAT), 'content-type': 'application/json' },
      body: wiql,
    });
    return (res.workItems ?? []).map((w) => ({ key: String(w.id) }));
  },
};
