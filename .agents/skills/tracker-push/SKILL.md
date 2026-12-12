---
name: tracker-push
description: Push a reviewed test plan and a run result into Xray, Zephyr, Azure Test Plans or ClickUp through one adapter interface. Use after the gate, never before.
---

# Writing results back to the tracker

## The interface

Every provider implements the same four calls, in `harness/lib/trackers/<provider>.mjs`:

```js
export default {
  id: 'xray',
  async upsertPlan({ project, story, cases }) {},   // create or update cases, idempotent on trace id
  async createCycle({ project, name, cases }) {},   // a test execution / cycle / run container
  async recordResults({ cycle, results }) {},      // one result per case per run
  async linkStory({ story, cycle }) {},             // attach the execution to the story
};
```

The agent never branches on the provider. If a provider needs something special, that
lives in its adapter.

## What differs, and why it matters

| provider | unit | the awkward part |
| --- | --- | --- |
| Xray | Test / Test Execution / Test Run | issue types must exist in the project; results are per run, not per test |
| Zephyr Scale | Test Case / Test Cycle / Test Result | cases live in folders; the folder id is required |
| Azure Test Plans | Test Case work item / Suite / Run | test steps are XML inside a work item field |
| ClickUp | task per case, list per cycle | status is a custom field, not a field of its own |

## Idempotency

Search by trace id (`T-ORD-003`) before creating. Push the plan once per story and results
once per run id. A second push of the same run must update, not duplicate.

## Dry run first

```bash
node harness/cli.mjs push --provider xray --story PROJ-42 --run .qa/bookstore-order-<ts> --dry-run
```

Print the payloads, show them in the report, then push. A tracker full of duplicated test
cases is worse than no integration.

## Rules

- Push the verdict from `report.json` verbatim. Never upgrade a BLOCKED to a PASS.
- Never push before a review is recorded for the cases.
- If the API rejects a field, report the exact response. Do not retry with a guess.
