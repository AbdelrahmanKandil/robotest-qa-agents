# LLM evals

When the thing under test is built on a model, the harness asks the same question it asks of
any suite: can this eval fail?

```bash
node harness/cli.mjs eval run --suite qa/evals/refunds.json --runs 3
node harness/cli.mjs eval run --suite qa/evals/refunds.json --degrade
```

```
refund-01   PASS      3/3   840ms   410tok
refund-02   FLAKY     2/3   910ms   430tok
refund-03   REFUSED   0/3   300ms   120tok
score 0.86  model gpt-x  prompt refunds@4  flaky: refund-02
degraded prompt: -0.31 (the eval noticed)
```

## The five rules

1. **N runs, and the rate.** One pass is not a pass. `FLAKY` (2 of 3) is never green, and it
   is the most useful line in the table.
2. **Versioned golden set.** Every case carries a version; prompt version and model id go in
   the run record. Without them a regression cannot be attributed to a change.
3. **Grade the grader.** If the rubric is scored by a model, the suite is grading itself.
   `checkGrader` grades a labelled set of at least ten answers and reports agreement; below
   0.90 the score is an opinion and is labelled as one.
4. **Separate the outcomes.** `answered` and wrong is FAIL. `refused` is a product decision
   about boundaries. `blocked` is the environment. Folding them together hides the one that
   needs a person.
5. **Cost per case.** Tokens and milliseconds per case, and the total for a run. An eval too
   expensive to run weekly is a one-off experiment, not a gate.

## The trust question, applied to the eval

`--degrade` reruns the same cases with a deliberately degraded prompt (system prompt dropped,
context truncated). If the score does not move, the eval is not measuring the prompt. The
command prints the delta and says which of the two happened.

That is the same idea as the mutation audit, aimed at the eval instead of the product: a suite
that cannot notice a broken input cannot notice a broken output either.

## Where LLM judging is circular, plainly

A model grader is a model. It has its own false greens: it prefers long answers, it agrees
with confident phrasing, and it drifts when the underlying model changes. So:

- the grader's agreement is reported next to every score, and the eval is not trusted without it;
- a deterministic grader (exact, includes, regex, numeric) is always preferred where it can
  express the property;
- when the property is genuinely qualitative, the rubric names the property and the grader
  checks that property, not "quality".
