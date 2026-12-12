import { request, basic, bearer } from '../http.mjs';
import { missing } from '../env.mjs';

// Xray Cloud. A Test is a Jira issue of type Test; results go in through the import
// endpoint. Login: Xray API key pair (client id + secret) AND Jira basic auth, because
// creating the Test issue is a Jira write.
const XRAY = process.env.XRAY_BASE_URL ?? 'https://xray.cloud.getxray.app/api/v2';

async function token(env) {
  const res = await request(`${XRAY}/authenticate`, {
    method: 'POST',
    headers: { 'content-type': 'application/json' },
    body: { client_id: env.XRAY_CLIENT_ID, client_secret: env.XRAY_CLIENT_SECRET },
  });
  // The endpoint answers with a bare JSON string containing the JWT.
  return typeof res === 'string' ? res : String(res);
}

export const xray = {
  id: 'xray',
  role: 'testManagement',
  label: 'Xray Cloud',
  login: 'Xray API key (client id + secret) plus a Jira API token, because a Test is a Jira issue.',
  env: ['XRAY_CLIENT_ID', 'XRAY_CLIENT_SECRET', 'JIRA_BASE_URL', 'JIRA_EMAIL', 'JIRA_API_TOKEN', 'JIRA_PROJECT'],
  docs: 'https://docs.getxray.app/display/XRAYCLOUD/Import+Execution+Results',
  proven: false,
  buildPlan({ story, cases }) {
    return cases.map((c) => ({
      summary: `[${c.id}] ${c.then}`,
      description: `AC ${c.ac}\nGiven ${c.given}\nWhen ${c.when}\nThen ${c.then}\nOracle: ${c.oracle}`,
      labels: ['robotest-qa-agents', story],
    }));
  },
  buildResult({ story, run, report }) {
    return {
      info: { summary: `${report.task} ${report.verdict}`, project: process.env.JIRA_PROJECT ?? '<project>', description: story },
      tests: report.checks.map((c) => ({ testKey: c.id, status: c.status === 'pass' ? 'PASSED' : 'FAILED', comment: c.detail })),
    };
  },
  async pushPlan(env, { story, cases }) {
    const gone = missing(env, ['JIRA_BASE_URL', 'JIRA_EMAIL', 'JIRA_API_TOKEN', 'JIRA_PROJECT']);
    if (gone.length) throw new Error(`xray: missing ${gone.join(', ')}`);
    const created = [];
    for (const c of cases) {
      const issue = await request(`${env.JIRA_BASE_URL.replace(/\/$/, '')}/rest/api/2/issue`, {
        method: 'POST',
        headers: { authorization: basic(env.JIRA_EMAIL, env.JIRA_API_TOKEN), 'content-type': 'application/json' },
        body: { fields: { project: { key: env.JIRA_PROJECT }, issuetype: { name: 'Test' }, summary: `[${c.id}] ${c.then}`, description: `AC ${c.ac}\nGiven ${c.given}\nWhen ${c.when}\nThen ${c.then}\nOracle: ${c.oracle}`, labels: ['robotest-qa-agents', story] } },
      });
      created.push({ case: c.id, key: issue.key });
    }
    return created;
  },
  async pushResults(env, payload) {
    const jwt = await token(env);
    return request(`${XRAY}/import/execution`, {
      method: 'POST',
      headers: { authorization: bearer(jwt), 'content-type': 'application/json' },
      body: payload,
    });
  },
};
