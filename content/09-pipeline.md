# The pipeline

The squad is two layers, not one flat list of peers.

**Core (17 agents)** run in every repo. They are the pipeline: who does what, in what
order, with what evidence.

**Framework specialists (5 agents)** are installed only for the stacks in
`qa.config.json → frameworks`. They own the idioms of one tool: Playwright's locators,
Selenium's waits, Cypress's retry-ability, Appium's capabilities, the API's contract. Adopt
one and you read one.

![Four steps that never skip, nine that can, and the condition for each](../assets/diagrams/pipeline.svg)

```
story  ──────────────────────────────────────────────────────────────┐
  qa-tracker-search    fetch story, comments, links (read-only)       │  .qa/stories/<id>/story.json
  qa-story-analyst     criteria, cases with oracles, risk, scope      │  acceptance.md cases.json plan.md
  qa-researcher        only when a fact is missing                    │  research brief with sources
                                                                      │
  qa-story-keeper      story moved? mark cases stale, keep the trace  │  state.json, stale flags
                                                                      │
  qa-automation        writes the tests, one area at a time           │  tests/...
    └ qa-playwright / qa-selenium / qa-cypress / qa-appium / qa-api   │  idioms, waits, clients
                                                                      │
  qa-runner            runs, captures, triages each failure           │  command + exit code + class
  qa-healer            repairs the test, verifies on the page,        │  healed diff + ledger entry
                       records the heal                               │
  qa-reviewer          reviews artifacts + tests + diff,              │  .qa/reviews.jsonl
                       records every review                           │
  qa-auditor           mutates the product, counts what notices       │  trust = caught / applied
                                                                      │
  qa-tracker-push      plan + results back to Xray/Zephyr/ADO/ClickUp │  .qa/push/<provider>/*.json
  qa-ci                the workflow that runs all of it               │  .github/workflows/qa.yml
                                                                      │
  qa-orchestrator      owns the verdict, enforces the gate ───────────┘  .qa/<run>/report.md
```

## Mandatory and optional

| step | when it can be skipped |
| --- | --- |
| tracker search | the story is a file in the repo |
| story analyst | never: a run without criteria has nothing to be right about |
| researcher | nothing is unknown |
| story keeper | the story has not moved |
| automation | the tests already exist and only need running |
| framework specialist | the change is not in that stack |
| runner | never |
| healer | nothing is red |
| reviewer | never: the gate needs a recorded review |
| auditor | only if the task explicitly waives it, and then say so in the report |
| tracker push | the team does not keep results in a tracker |
| CI | the repo already has a workflow that gates on trust |

## The artifacts are the interface

Agents do not pass prose to each other. They pass files:

```
.qa/stories/PROJ-42/
  story.md            the story as fetched, with the timestamp
  acceptance.md       AC1..ACn, testable, with the ambiguity called out
  cases.json          id, ac, level, given/when/then, oracle, risk
  plan.md             ranking, level choice, out of scope
  state.json          hashes: which story the artifacts were built from
.qa/reviews.jsonl     append-only review history with content hashes
.qa/<run>/
  report.json         verdict, checks, findings, evidence
  report.md           the same, for a person
```

That is what makes the pipeline reproducible: the same inputs produce the same check
results, and a human can read every decision without replaying a chat.

## One command end to end

```bash
node harness/cli.mjs run --task qa/tasks/order.json --tool claude
node harness/cli.mjs report --run .qa/<run>
```

The task file decides which checks the gate applies. A task that includes `story-current`,
`review-recorded` and `trust-score` is the full gate; a task with only `command` checks is
"did the suite pass", and the report should say so.

## Where each tool fits

- **Claude Code / Codex / Cursor / Antigravity / OpenCode** run the agents. The orchestrator
  is a primary agent in OpenCode and Antigravity, and `--agent qa-orchestrator` in Claude
  Code. In Codex, `AGENTS.md` carries the gate and the agent table.
- **The harness** is the only thing that scores. It does not care which agent CLI ran, and
  it never reads an agent's prose to decide a verdict.
- **Git hooks and CI** are the same gate, at two speeds.
- **The tracker** is where the story comes from and where the result goes; both directions
  are adapters, not special cases.
