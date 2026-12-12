import { request } from '../http.mjs';
import { missing } from '../env.mjs';

// ClickUp: a case is a task in a list; the run status is a custom field, so it is set by
// name and may need a field id. Login: personal API token in the Authorization header.
const BASE = process.env.CLICKUP_BASE_URL ?? 'https://api.clickup.com/api/v2';

export const clickup = {
  id: 'clickup',
  role: 'testManagement',
  label: 'ClickUp',
  login: 'Personal API token in the Authorization header; list id in env.',
  env: ['CLICKUP_TOKEN', 'CLICKUP_LIST_ID'],
  docs: 'https://developer.clickup.com/reference/createtask',
  proven: false,
  buildPlan({ story, cases }) {
    return cases.map((c) => ({
      name: `${c.id} ${c.then}`,
      description: `AC ${c.ac}\nGiven ${c.given}\nWhen ${c.when}\nThen ${c.then}\nOracle: ${c.oracle}`,
      tags: ['robotest-qa-agents', story],
    }));
  },
  buildResult({ run, report }) {
    return {
      name: `${report.task} ${run}`,
      tasks: report.checks.map((c) => ({ name: c.id, status: c.status === 'pass' ? 'pass' : 'fail', description: c.detail })),
    };
  },
  async pushPlan(env, { story, cases }) {
    const gone = missing(env, this.env);
    if (gone.length) throw new Error(`clickup: missing ${gone.join(', ')}`);
    const out = [];
    for (const c of cases) {
      const task = await request(`${BASE}/list/${env.CLICKUP_LIST_ID}/task`, {
        method: 'POST',
        headers: { authorization: env.CLICKUP_TOKEN, 'content-type': 'application/json' },
        body: { name: `${c.id} ${c.then}`, description: `AC ${c.ac}\nGiven ${c.given}\nWhen ${c.when}\nThen ${c.then}\nOracle: ${c.oracle}`, tags: ['robotest-qa-agents', story] },
      });
      out.push({ case: c.id, id: task.id });
    }
    return out;
  },
  async pushResults(env, payload) {
    const out = [];
    for (const t of payload.tasks) {
      out.push(await request(`${BASE}/list/${env.CLICKUP_LIST_ID}/task`, {
        method: 'POST',
        headers: { authorization: env.CLICKUP_TOKEN, 'content-type': 'application/json' },
        body: { name: `${t.name} ${t.status}`, description: t.description, tags: ['robotest-qa-agents', 'result'] },
      }));
    }
    return out;
  },
};
