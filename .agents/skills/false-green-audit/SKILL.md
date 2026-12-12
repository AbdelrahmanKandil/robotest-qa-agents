---
name: false-green-audit
description: Measure whether a green suite would actually catch a broken feature, by mutating the product and counting the tests that notice. Use before trusting any AI-written test suite.
---

# The false-green audit

A suite that passes is evidence of nothing until you know it can fail. This skill measures
that with mutation testing, in minutes, on any repo.

## Run it

```bash
node harness/cli.mjs audit --cwd . --suite "npm test" --mutations qa/mutations.json
```

## Write the mutations

A mutation is a small edit that a real defect would look like. It must keep the code
running and change something a user could notice.

```json
{"mutations":[
  {"id":"discount-threshold","file":"src/orders.js","find":"total > 20","replace":"total >= 20"},
  {"id":"stock-decrement","file":"src/orders.js","find":"book.stock -= qty","replace":""},
  {"id":"missing-id-404","file":"src/app.js","find":"if (!book) return notFound()","replace":""}
]}
```

Cover the classes of defect that matter in this codebase: boundary off-by-one, dropped
write, swapped branch, removed guard, changed status code, rounding, ignored input field,
wrong default. Eight to twelve mutations is a useful sample.

## Read the result

```
mutation                 caught  survived  error
discount-threshold         x
stock-decrement                     x
...
trust 0.70 (7/10)  verdict: notices the obvious, misses the subtle
```

- `caught`: the suite went red. Good, but read *which* test caught it; an unrelated test
  failing is a coincidence, not a catch.
- `survived`: the product was broken and the suite stayed green. That is the finding.
  For each survivor, name the assertion that would have caught it.
- `error`: the suite failed to start. Not a catch. Fix the harness, re-run.

## Interpret honestly

| Trust | What it means | What to say |
| --- | --- | --- |
| >= 0.90 | the suite is a real check | "green here means something; it still does not cover X" |
| 0.60-0.89 | catches the obvious, misses the subtle | list the survivors |
| < 0.60 | the suite is decorative | say exactly that |

## Rules

- Mutate a copy, never the working tree. `git status` must be clean when you finish.
- Never count an `error` as caught. It inflates the number and it is the easiest lie in
  the whole method.
- Do not mutate tests. The question is what the tests know about the product.
- One audit per change, not per commit. The score is a property of the suite, not of the
  diff.
