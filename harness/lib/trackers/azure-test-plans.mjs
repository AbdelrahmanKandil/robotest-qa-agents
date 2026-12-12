import { request, basic } from '../http.mjs';
import { missing } from '../env.mjs';

// Azure Test Plans: a case is a Test Case work item (JSON-patch on the WIT API), a run is
// created against a plan and point ids. Login: a PAT with Test Management + Work Items.
const esc = (s) => String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');

export const azureTestPlans = {
  id: 'azure-test-plans',
  role: 'testManagement',
  label: 'Azure Test Plans',
  login: 'PAT with Work Items and Test Management scopes; plan id and suite id in env.',
  env: ['AZURE_DEVOPS_ORG', 'AZURE_DEVOPS_PROJECT', 'AZURE_DEVOPS_PAT', 'AZURE_PLAN_ID', 'AZURE_SUITE_ID'],
  docs: 'https://learn.microsoft.com/rest/api/azure/devops/test/',
  proven: false,
  buildPlan({ story, cases }) {
    return cases.map((c) => ({
      title: `${c.id} ${c.then}`,
      stepsXml: `<steps id="0" last="1"><step id="1" type="ActionStep"><parameterizedString isformatted="true">${esc(c.when)}</parameterizedString><parameterizedString isformatted="true">${esc(c.then)}</parameterizedString></step></steps>`,
      tags: ['robotest-qa-agents', story],
    }));
  },
  buildResult({ run, report }) {
    return {
      name: `${report.task} ${run}`,
      results: report.checks.map((c) => ({ testCaseTitle: c.id, outcome: c.status === 'pass' ? 'Passed' : 'Failed', comment: c.detail })),
    };
  },
  async pushPlan(env, { story, cases }) {
    const gone = missing(env, this.env);
    if (gone.length) throw new Error(`azure-test-plans: missing ${gone.join(', ')}`);
    const org = env.AZURE_DEVOPS_ORG.replace(/\/$/, '');
    const url = `${org}/${env.AZURE_DEVOPS_PROJECT}/_apis/wit/workitems/$Test%20Case?api-version=7.1`;
    const out = [];
    for (const c of cases) {
      const item = await request(url, {
        method: 'POST',
        headers: { authorization: basic('', env.AZURE_DEVOPS_PAT), 'content-type': 'application/json-patch+json' },
        body: [
          { op: 'add', path: '/fields/System.Title', value: `${c.id} ${c.then}` },
          { op: 'add', path: '/fields/Microsoft.VSTS.TCM.Steps', value: c.stepsXml },
          { op: 'add', path: '/fields/System.Tags', value: `robotest-qa-agents; ${story}` },
        ],
      });
      out.push({ case: c.id, id: item.id });
    }
    return out;
  },
  async pushResults(env, payload) {
    const org = env.AZURE_DEVOPS_ORG.replace(/\/$/, '');
    return request(`${org}/${env.AZURE_DEVOPS_PROJECT}/_apis/test/runs?api-version=7.1`, {
      method: 'POST',
      headers: { authorization: basic('', env.AZURE_DEVOPS_PAT), 'content-type': 'application/json' },
      body: { name: payload.name, plan: { id: env.AZURE_PLAN_ID }, pointIds: payload.results.map((r) => r.pointId).filter(Boolean) },
    });
  },
};
