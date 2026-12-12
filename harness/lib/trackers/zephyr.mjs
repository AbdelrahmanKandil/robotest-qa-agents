import { request, bearer } from '../http.mjs';
import { missing } from '../env.mjs';

// Zephyr Scale Cloud REST v2. Login: an access token from Zephyr settings, bearer auth.
const BASE = process.env.ZEPHYR_BASE_URL ?? 'https://api.zephyrscale.smartbear.com/v2';

export const zephyr = {
  id: 'zephyr',
  role: 'testManagement',
  label: 'Zephyr Scale',
  login: 'Zephyr access token (Settings > API access tokens), bearer auth.',
  env: ['ZEPHYR_TOKEN', 'JIRA_PROJECT', 'ZEPHYR_FOLDER_ID'],
  docs: 'https://support.smartbear.com/zephyr-scale-cloud/api-docs/',
  proven: false,
  buildPlan({ story, cases }) {
    return cases.map((c) => ({
      projectKey: process.env.JIRA_PROJECT ?? '<project>',
      folderId: process.env.ZEPHYR_FOLDER_ID ?? '<folder>',
      name: `${c.id} ${c.then}`,
      objective: `AC ${c.ac}`,
      precondition: c.given,
      testScript: { type: 'STEP_BY_STEP', steps: [{ description: c.when, expectedResult: c.then }] },
      labels: ['robotest-qa-agents', story],
    }));
  },
  buildResult({ run, report }) {
    return {
      projectKey: process.env.JIRA_PROJECT ?? '<project>',
      name: `${report.task} ${run}`,
      items: report.checks.map((c) => ({ testCaseKey: c.id, status: c.status === 'pass' ? 'Pass' : 'Fail', comment: c.detail })),
    };
  },
  async pushPlan(env, { story, cases }) {
    const gone = missing(env, this.env);
    if (gone.length) throw new Error(`zephyr: missing ${gone.join(', ')}`);
    const out = [];
    for (const c of cases) {
      const created = await request(`${BASE}/testcases`, {
        method: 'POST',
        headers: { authorization: bearer(env.ZEPHYR_TOKEN), 'content-type': 'application/json' },
        body: { projectKey: env.JIRA_PROJECT, folderId: env.ZEPHYR_FOLDER_ID, name: `${c.id} ${c.then}`, objective: `AC ${c.ac}`, precondition: c.given, labels: ['robotest-qa-agents', story] },
      });
      out.push({ case: c.id, key: created.key });
    }
    return out;
  },
  async pushResults(env, payload) {
    const out = [];
    for (const item of payload.items) {
      out.push(await request(`${BASE}/testexecutions`, {
        method: 'POST',
        headers: { authorization: bearer(env.ZEPHYR_TOKEN), 'content-type': 'application/json' },
        body: { projectKey: payload.projectKey, testCaseKey: item.testCaseKey, status: item.status, comment: item.comment },
      }));
    }
    return out;
  },
};
