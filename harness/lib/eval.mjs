// LLM evals with the same trust question as the rest of the harness: an eval that always
// scores full marks is a false green in a costume. So: run N times, report the rate, version
// the prompt and the model, check the grader against a labelled set, and degrade the prompt
// to see whether the eval notices.
export const STATUS = ['answered', 'refused', 'blocked', 'error'];

const grade = (c, answer) => {
  if (c.grade.type === 'exact') return answer.trim() === String(c.grade.expect).trim();
  if (c.grade.type === 'includes') return answer.includes(c.grade.expect);
  if (c.grade.type === 'regex') return new RegExp(c.grade.expect).test(answer);
  if (c.grade.type === 'numeric') return Math.abs(Number(answer) - Number(c.grade.expect)) <= (c.grade.tolerance ?? 0);
  throw new Error(`unknown grader ${c.grade.type}`);
};

export async function runEval({ suite, target, runs = 3, degrade = false }) {
  const results = [];
  for (const c of suite.cases) {
    const attempts = [];
    for (let i = 0; i < runs; i++) {
      const out = await target({ case: c, degraded: degrade ? suite.degradedPrompt : null });
      const status = out.status ?? 'answered';
      const passed = status === 'answered' ? grade(c, out.answer ?? '') : false;
      attempts.push({ status, passed, ms: out.ms ?? null, tokens: out.tokens ?? null, answer: out.answer ?? null });
    }
    const answered = attempts.filter((a) => a.status === 'answered');
    const passed = attempts.filter((a) => a.passed).length;
    const statuses = [...new Set(attempts.map((a) => a.status))];
    results.push({
      id: c.id,
      version: c.version ?? null,
      runs,
      passed,
      rate: Number((passed / runs).toFixed(2)),
      verdict: statuses.length > 1 ? 'UNSTABLE' : answered.length === 0 ? (statuses[0] === 'refused' ? 'REFUSED' : 'BLOCKED') : passed === runs ? 'PASS' : passed === 0 ? 'FAIL' : 'FLAKY',
      statuses,
      ms_avg: Math.round(attempts.reduce((n, a) => n + (a.ms ?? 0), 0) / runs),
      tokens_avg: Math.round(attempts.reduce((n, a) => n + (a.tokens ?? 0), 0) / runs),
    });
  }
  const score = results.reduce((n, r) => n + r.rate, 0) / results.length;
  return {
    prompt_version: suite.promptVersion,
    model: suite.model,
    runs,
    degraded: degrade,
    cases: results,
    score: Number(score.toFixed(2)),
    flaky: results.filter((r) => r.verdict === 'FLAKY' || r.verdict === 'UNSTABLE').map((r) => r.id),
    refused: results.filter((r) => r.verdict === 'REFUSED').map((r) => r.id),
    blocked: results.filter((r) => r.verdict === 'BLOCKED').map((r) => r.id),
  };
}

// A rubric grader is a model, so it needs its own check: grade a small set whose answers were
// labelled by a person, and report agreement. Below the threshold the eval is not trusted,
// whatever it scores.
export function checkGrader({ labelled, grader }) {
  let agree = 0;
  const disagreements = [];
  for (const item of labelled) {
    const verdict = grader(item.answer);
    if (Boolean(verdict) === Boolean(item.pass)) agree += 1;
    else disagreements.push({ id: item.id, human: item.pass, grader: verdict });
  }
  const agreement = Number((agree / labelled.length).toFixed(2));
  return { agreement, disagreements, trusted: agreement >= 0.9 && labelled.length >= 10 };
}

export function verdictOf(clean, degraded) {
  // If degrading the prompt does not move the score, the eval is not measuring the prompt.
  const delta = Number((clean.score - degraded.score).toFixed(2));
  return { delta, sensitive: delta > 0.1, note: delta > 0.1 ? `the eval noticed (${delta} drop)` : 'the eval did not notice a degraded prompt, so it is not measuring it' };
}
