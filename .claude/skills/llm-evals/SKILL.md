---
name: llm-evals
description: Build and read an LLM eval that can fail: golden set versions, N-run rates, a checked grader, prompt and model versions, cost per case, and a degraded-prompt sensitivity check. Use when a feature is backed by a model.
---

# Evals that can fail

## Run

```bash
node harness/cli.mjs eval run --suite qa/evals/refunds.json --runs 3
node harness/cli.mjs eval run --suite qa/evals/refunds.json --degrade
```

## Read the result

```
id          verdict   rate  ms    tokens
refund-01   PASS      3/3   840   410
refund-02   FLAKY     2/3   910   430
refund-03   REFUSED   0/3   300   120
score 0.86   grader agreement 0.93   degraded prompt: -0.31 (the eval noticed)
```

- `FLAKY` is never a pass. A case that passes two times in three has told you about the
  model's variance, which is the most useful thing in the table.
- `REFUSED` is not `FAIL`. A refusal is a product decision about boundaries; a wrong answer is
  a quality defect. They go to different people.
- `BLOCKED` is the environment: no key, rate limited, provider down. Never a pass.

## The circularity rule

If the grader is a model, the suite is grading itself. Before trusting any rubric score,
grade ten answers a person has labelled and report agreement. Below 0.90, the number is an
opinion. Write it as one.

## What belongs in the record

prompt version, model id, case version, run count, per-case rate, tokens and milliseconds,
and the date. Without those, a regression cannot be attributed to a change.

## Cost

Report tokens and latency per case, and the total for a full run. If a weekly run costs more
than the feature earns, say so: an eval that is too expensive to run is a one-off experiment,
not a gate.
