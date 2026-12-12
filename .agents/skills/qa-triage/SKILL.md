---
name: qa-triage
description: Classify a failing test as product bug, test bug, environment or flake, with the evidence needed for each class. Use whenever a suite is red.
---

# Triaging a red suite

The default assumption is wrong: a red test does not mean the product is broken, and a
green test does not mean it is not. Triage is the step that decides which.

## Decision tree

1. **Did the suite run at all?** Compile error, missing binary, unreachable service,
   missing env var -> `env`. The run is BLOCKED. Quote the error that names the missing
   thing. Do not call it a product bug.
2. **Is the expected value derived from the implementation?** If the test computes what
   it expects by calling the code under test, it cannot disagree with it -> `test-bug`.
3. **Same input, same environment, different outcome?** Run the single test three times.
   Different outcomes -> `flake`. Report the two runs. A flake is a defect in the suite,
   not weather.
4. **Does the assertion match the written contract, and the product disagree with it?**
   -> `product-bug`. Then quote the line that computes the wrong value.
5. **Does the assertion match neither the contract nor the product?** The contract is
   unclear: report `risk` and name the owner who must decide.

## Evidence per class

| Class | Minimum evidence |
| --- | --- |
| `product-bug` | command, exit code, failing assertion, the code path producing the wrong value |
| `test-bug` | command, exit code, and the line where the test derives its expectation |
| `env` | command, and the error naming the missing runtime, port, credential or data |
| `flake` | three runs of the same test, at least two outcomes, and the timing or ordering difference |
| `risk` | the two readings of the contract, and who can settle it |

## Rules

- Never re-run until green and call it fixed. If a retry changed the outcome, you have
  found a flake, which is a finding.
- Never `skip`, `only`, or delete a test during triage. Triage reports, it does not repair.
- Timebox flake hunting to three runs. Beyond that, report it as a suspected flake with
  the evidence you have and let the owner decide.
- A failure you cannot reproduce is still a finding. Report it with the environment where
  it happened.

## Output

One line per failure, in the order the suite reports them:

```
FAIL orders.test.mjs:41  product-bug  total 17.50 != 21.25  src/orders.js:41 discount applied twice
```
