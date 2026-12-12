# The orchestrator

One agent owns a run. The rest are specialists it delegates to, and the reason is not
ceremony: a single agent that plans, writes, runs and grades its own work will grade
itself generously. The orchestrator cannot see the tests it did not write, and cannot
edit the suite it is grading.

## The loop

```
task file (story, suite command, checks)
   |
   v
qa-orchestrator
   |-- qa-tracker-search  the story, its comments and links, timestamped
   |-- qa-story-analyst   criteria, cases with oracles, risk, scope
   |-- qa-researcher      only when a fact is missing, with sources
   |-- qa-story-keeper    when the story moved: what went stale
   |-- qa-automation      tests, one area at a time (+ qa-playwright/selenium/cypress/appium/api)
   |-- qa-runner          run, capture, triage every failure
   |-- qa-healer          repair only when the app is right, prove it still bites, record it
   |-- qa-reviewer        review artifacts + tests + diff, record every review
   |-- qa-auditor         mutate the product, count what the suite notices
   |-- qa-tracker-push    plan and results back to the tracker
   |-- qa-ci              the workflow that runs it without a human
   |
   v
verdict: PASS / FAIL / BLOCKED  +  report.md
```

## The gate

PASS requires all five, observed in the same session:

1. the suite command ran and exited 0;
2. every required check in the task file passed, including `story-current` and
   `review-recorded` when the task asks for them;
3. an approved review exists in the ledger for the current content of the artifacts;
4. the reviewer returned no `critical` or `high` finding;
5. the trust score is at or above `trustThreshold` in `qa.config.json` (default 0.90),
   unless the task explicitly waives the audit.

FAIL means a real defect or a broken test. BLOCKED means the environment could not run
the suite; it lists exactly which check could not run and what it needs. BLOCKED is not a
soft pass, and a report that says BLOCKED without saying why is not a report.

## The handoff contract

Every agent ends its turn with exactly one fenced block:

```json
{"agent":"qa-runner","status":"done","summary":"8 tests, 1 failure classified product-bug",
 "findings":[{"id":"F1","severity":"high","kind":"product-bug","title":"discount applied twice",
              "evidence":"total 17.50, expected 21.25 at src/orders.js:41","file":"src/orders.js","line":41}],
 "artifacts":[],"next":"qa-orchestrator"}
```

- `status`: `done`, `blocked`, `failed`.
- `kind`: `product-bug`, `test-bug`, `env`, `flake`, `risk`.
- The harness reads the last block that carries an `agent` key, and ignores everything
  else the agent wrote. Prose cannot produce a PASS.

## Delegating well

The prompts that make this work are short and specific:

- to the story analyst: the story, the repo path, and "criteria and cases with oracles, no
  test code".
- to the automation engineer: one area, the oracle, the existing test file to match, and
  "run it, show me it fails for the right reason".
- to the runner: the command and nothing else. It reports; it does not fix.
- to the healer: the failure, the classification, and "prove the repair still catches the
  defect".
- to the reviewer: the diff plus the tests, and "what is the smallest product change that
  leaves this test green?".
- to the auditor: the mutation file, and "report survivors, not a score alone".

## Starting a run in each tool

| tool | how |
| --- | --- |
| Claude Code | `claude --agent qa-orchestrator` (or delegate to `qa-orchestrator` from a session) |
| Codex | `codex` then ask for the `qa-orchestrator` agent by name; `AGENTS.md` carries the gate |
| Cursor | `@qa-orchestrator` in the agent panel, or the Task tool |
| Antigravity | the agent picker lists `qa-orchestrator` as a main agent |
| OpenCode | `Tab` to the primary agent `qa-orchestrator` |

## What goes wrong

- **The orchestrator writes the tests itself.** Then the reviewer has nothing independent
  to review. If a specialist is unavailable, say so in the report rather than skipping
  the step silently.
- **The healer heals over a defect.** This is the failure mode that costs the most. The
  healer's proof step exists for exactly this: a repaired test must still fail on a
  mutated build.
- **The auditor's sample is too small.** One mutation proves nothing. Eight to twelve,
  across the classes of defect that matter in that codebase.
- **The run is declared from memory.** "It passed earlier" is not a result. The evidence
  must come from this session.
