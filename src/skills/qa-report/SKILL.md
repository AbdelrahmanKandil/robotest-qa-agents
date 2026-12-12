---
name: qa-report
description: Write the run report in the fixed format the harness and humans both read. Use at the end of a QA run.
---

# The run report

One file, `.qa/<run-id>/report.md`, plus the machine-readable `report.json` the harness
writes. The markdown is for the person who has to decide whether to ship.

## Shape

```markdown
# QA run: <task id> - <date>

Verdict: PASS | FAIL | BLOCKED
Suite: `npm test` -> exit 0, 14 tests, 3.2s
Trust score: 0.92 (11/12 mutations caught)

## What was tested
- order total: discount, tax, rounding (3 tests)
- stock: decrement, floor at zero (2 tests)

## What was not tested
- concurrent orders for the same book (no locking in the code)

## Findings
| id | severity | kind | where | what |
| --- | --- | --- | --- | --- |
| F1 | high | product-bug | src/orders.js:41 | discount applied twice when qty > 1 |

## Evidence
`node --test` -> exit 1
```
  AssertionError: 17.5 !== 21.25
  at tests/orders.test.mjs:41
```

## Survivors
- `stock-decrement` survived: no test asserts stock after an order.
```

## Rules

- The verdict line comes first. The reader is deciding, not reading a story.
- Every claim in the report has a command or a file:line behind it.
- A BLOCKED run lists the exact check that could not run and what it needs.
- Never write "all tests pass" without the exit code next to it.
- Keep the machine-readable block at the end so the harness can score the run:

```json
{"agent":"qa-orchestrator","status":"done","verdict":"PASS","trust":0.92,"suite_exit":0}
```
