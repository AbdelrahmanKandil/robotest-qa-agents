---
name: code-review
description: Review a diff for correctness and maintainability, with the failure path read more carefully than the success path. Use on every change.
---

# Reviewing a diff

## Order of reading

1. The diff alone, without the tests. Write what it promises, one line each.
2. The failure path of each promise.
3. The callers. A changed contract breaks someone who did not change.
4. The tests, but only to see which promises are actually checked.

## The questions that find real defects

- What happens on the second call, on an empty list, with `null`, at the exact boundary?
- Which error is swallowed, and what does the caller see instead?
- What is mutated that the caller still holds a reference to?
- Is the state change atomic, or can a failure halfway leave a half-written record?
- Does the new branch have a way to be reached in production at all?
- If this is rolled back, what stays behind?

## Severity

| severity | meaning | blocks |
| --- | --- | --- |
| critical | data loss, wrong money, broken auth | yes |
| high | a real defect on a reachable path | yes |
| medium | defect on an edge path, or debt that will bite | no |
| low | naming, structure, duplication | no |

## Rules

- One finding, one line, one fix. No essays, no praise padding.
- Do not report style the linter owns. If it matters, add the lint rule.
- A finding without a file and line is an opinion.
- If the change is fine, say it in one line and stop. A review that invents findings to look
  thorough trains people to ignore reviews.
