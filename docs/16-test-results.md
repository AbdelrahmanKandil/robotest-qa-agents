# One file per test

The run report is an index. Each test owns its own file, so it can be opened alone, diffed
between runs, and attached to a defect.

```
.qa/<run>/
  index.json            the run: task, verdict, trust, and the list of test files
  report.md             the human index over the same files
  tests/
    checkout-total.json
    cart-empty.json
```

## Schema v1 (stable)

```json
{
  "schema": "RoboTest QA Agents/test-result@1",
  "id": "checkout-total",
  "title": "order total applies the discount",
  "file": "tests/orders.spec.ts",
  "ran_at": "2026-12-12T09:00:00Z",
  "assertion": {
    "what": "total equals 22.95",
    "why_right": "hand-computed from the price list, 15% discount, 8% tax",
    "oracle": "price list + rule in AC2"
  },
  "verdict": "PASS",
  "evidence": {
    "screenshot": "test-results/checkout-total/checkout-total.png",
    "video": null,
    "trace": "test-results/checkout-total/trace.zip",
    "missing": [{ "kind": "video", "reason": "retain-on-failure, test passed" }]
  },
  "eval": null,
  "trust": { "mutations": [{ "id": "discount-threshold", "status": "caught" }] },
  "timing": { "ms": 840, "tokens": null },
  "versions": { "prompt": null, "model": null, "case": "2026-12-11" }
}
```

| field | why it is there |
| --- | --- |
| `assertion.what` | the claim the test makes, in words |
| `assertion.why_right` | the oracle, so a reviewer can disagree with the expectation rather than the code |
| `verdict` | the same vocabulary as the run: PASS, FAIL, FLAKY, BLOCKED, NEEDS-USER |
| `evidence` | per test, with `missing` carrying the reason, never an empty field |
| `eval` | for a model-backed target: score, rate, runs, model and prompt version |
| `trust` | which mutations this test caught, when the audit covers it |
| `versions` | prompt, model and case version, so a regression is attributable |

## Diffing two runs

```bash
diff <(jq -S . .qa/run-a/tests/checkout-total.json) <(jq -S . .qa/run-b/tests/checkout-total.json)
```

Because the schema is versioned and the fields are stable, that diff is readable: a changed
verdict, a changed oracle, a missing video, a mutation that stopped being caught.

## Rules

- Never write a field you did not observe. `null` plus a reason beats a plausible value.
- Never change a field's meaning without bumping `schema`.
- The run report may add fields; a test file may not lose them.
