---
name: review-ledger
description: Record every review in the append-only ledger and read the history back, so a review is a fact with a hash instead of a message in a chat. Use whenever a review or a heal is recorded.
---

# The review ledger

`.qa/reviews.jsonl`, one JSON object per line, append-only, written by the harness rather
than by hand.

## Write a review

```bash
node harness/cli.mjs review add \
  --kind artifact \
  --artifact .qa/stories/PROJ-42/cases.json \
  --verdict changes-requested \
  --summary "T-ORD-004 has no oracle" \
  --findings findings.json
```

`kind` is `artifact`, `test`, `code`, `heal` or `run`. `verdict` is `approved`,
`changes-requested` or `noted`. `--findings` takes a JSON array of
`{id,severity,title,file,line}`.

The record stores the artifact's sha256 at review time, so a later edit invalidates the
review instead of silently inheriting it.

## Read it back

```bash
node harness/cli.mjs review list --artifact .qa/stories/PROJ-42/cases.json
node harness/cli.mjs review list --kind heal --since 2026-12-01
node harness/cli.mjs review list --json | jq '.[] | select(.verdict=="changes-requested")'
```

That is the history: who reviewed what, when, against which content, with which verdict.

## Rules

- A review that is not in the ledger did not happen. The orchestrator's gate checks for it.
- Never edit or delete a line. Append a new review; the history is the point.
- A heal is a review with `kind: heal`: what drifted, what changed, which mutation still
  catches it.
- Reviews are not approvals of a person. They are statements about a version of a file.
