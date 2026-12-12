import { mkdirSync, readFileSync, readdirSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';

// One file per test, schema v1. The run report becomes an index over these, so a test can be
// opened on its own, diffed between runs, and attached to a defect.
export const SCHEMA = 'robotest-qa-agents/test-result@1';

export function writeTestResult(dir, test) {
  const file = join(dir, `${test.id.replace(/[^a-z0-9._-]+/gi, '-')}.json`);
  const doc = {
    schema: SCHEMA,
    id: test.id,
    title: test.title ?? test.id,
    file: test.file ?? null,
    ran_at: test.ran_at ?? new Date().toISOString(),
    assertion: test.assertion ?? null,     // {what, why_right, oracle}
    verdict: test.verdict ?? 'BLOCKED',
    evidence: test.evidence ?? { screenshot: null, video: null, trace: null, missing: [] },
    eval: test.eval ?? null,               // {score, rate, runs, model, prompt_version}
    trust: test.trust ?? null,             // {mutations:[{id,status}]}
    timing: test.timing ?? null,           // {ms, tokens}
    versions: test.versions ?? null,       // {prompt, model, case}
  };
  writeFileSync(file, JSON.stringify(doc, null, 2) + '\n');
  return file;
}

export function writeRunIndex(dir, { task, verdict, trust, tests }) {
  const testsDir = join(dir, 'tests');
  mkdirSync(testsDir, { recursive: true });
  const files = tests.map((t) => writeTestResult(testsDir, t));
  const index = { schema: 'robotest-qa-agents/run-index@1', task, verdict, trust, tests: tests.map((t, i) => ({ id: t.id, verdict: t.verdict, file: `tests/${files[i].split('/').pop()}` })) };
  writeFileSync(join(dir, 'index.json'), JSON.stringify(index, null, 2) + '\n');
  return index;
}

export function readTestResults(dir) {
  const testsDir = join(dir, 'tests');
  return readdirSync(testsDir).map((f) => JSON.parse(readFileSync(join(testsDir, f), 'utf8')));
}
