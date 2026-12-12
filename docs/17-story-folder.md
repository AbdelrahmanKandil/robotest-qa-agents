# One folder per story

```
.qa/stories/PROJ-42/
  story.json  story.md  acceptance.md  cases.json  plan.md
  decisions.jsonl     every fact a person gave, with the date, who, and their words
  links.jsonl         tests, runs, evidence, reviews and eval results for this story
  reviews.jsonl       the review history
  index.json
```

A run never leaves a story's material in a run directory with no link back. `rqa story link`
records the pointer; `rqa story check` fails when a link is dead, a file is missing, or a case
declares an assumption with no decision behind it.

```bash
rqa story open   --key PROJ-42
rqa story decide --key PROJ-42 --who Abdelrahman --said "rounding is to the nearest cent, half up" --about rounding
rqa story link   --key PROJ-42 --kind test --path tests/orders.spec.ts
rqa story check  --key PROJ-42
```

## Enforceable in the harness

- the folder exists and holds the required files;
- every `assumes` entry on a case has a matching decision record, so an invented assumption
  shows up as a missing record rather than a plausible sentence;
- every link points at a path that still exists;
- a task check `story-folder` turns any of those into a failing check and a finding, so a run
  cannot be PASS with a broken story folder.

## Not enforceable, and said plainly

The harness cannot tell whether the words in a decision record were really said by that
person, or whether an agent quietly decided something and then wrote a record for it. A
fabricated decision passes every check. What the record buys is that fabrication has to be
deliberate and attributable: a name, a date and a quote, in a file that gets reviewed and
diffed, instead of an assumption that looks like knowledge.

For a fact nobody has given, the rule is the agent's: ask, and if the answer does not come,
the run ends NEEDS-USER rather than guessing. That is a rule the agent follows, not something
the harness can prove.
