---
name: story-diff
description: Compare a changed story against the recorded artifacts, classify the change and mark which cases went stale. Use when a ticket is edited, rescoped or commented on.
---

# Keeping artifacts honest when the story moves

## Run the sync

```bash
node harness/cli.mjs story sync --story .qa/stories/PROJ-42/story.md --artifacts .qa/stories/PROJ-42
node harness/cli.mjs story status --artifacts .qa/stories/PROJ-42
```

`sync` records the story hash and the artifact hash in `.qa/stories/<id>/state.json` and
reports which artifacts changed under a story that also changed. `status` exits non-zero
when the story has moved since the last sync, so CI can refuse a stale plan.

## Classify every change

| class | meaning | effect on cases |
| --- | --- | --- |
| `added` | new criterion or new constraint | a new case, traced |
| `changed` | the behavior is different | the affected cases are stale until rewritten |
| `removed` | the requirement is gone | the cases are retired, with a note |
| `clarified` | same behavior, clearer words | no case change; update the text |

## Mark, do not delete

```json
{"id":"T-ORD-003","stale":true,"stale_reason":"AC2 tax rate changed 8% -> 10%"}
```

A deleted case loses the reason it existed. A stale one keeps the decision visible and
shows up in the report until it is rewritten.

## Report the risk

A story that changed under a passing suite is the most expensive green there is: the tests
still pass because they assert the old behavior. Lead the report with that sentence when
it happens, and name which tests are now lying.
