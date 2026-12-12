---
name: test-design
description: The rules for a test that can fail for the right reason: oracle, level, determinism, boundaries. Use whenever a test is written or reviewed.
---

# Test design, in the order it matters

## 1. The oracle decides everything

Acceptable: a written rule quoted in the test, a hand computation with the arithmetic
visible, a fixture with known inputs, a second implementation.
Not acceptable: the response of the same call, a snapshot of current behavior, the
implementation's own helper, a mock's return value.

If you cannot name the oracle, you cannot write the test yet. Write the question down.

## 2. Assert the outcome, not the evidence of it

| instead of | assert |
| --- | --- |
| the button is visible | clicking it opens the page with the right title |
| the endpoint returned 200 | the total is 22.95 and stock went 5 -> 3 |
| the function was called | the row exists in the database |
| no console errors | the order appears after reload |

The test to watch for: one that would pass if the feature were deleted.

## 3. One behavior, one cause

If a test can fail for three reasons, its failure tells you nothing. The name is a
sentence: *"a subtotal of exactly 20.00 gets no discount"*.

## 4. Boundaries are the highest-yield cases

For every comparison in the change, test both sides and the point itself:

```
19.99 -> no discount
20.00 -> no discount      (the boundary)
20.01 -> discount
```

## 5. Determinism

Injected clock, own data, no sleeps, no order dependency, fixed locale and timezone. A
flaky test is a defect; a retry converts it into a lie.

## 6. Fail first

Run the new test before the fix and read the failure. If it passes on the first run, it is
unproven: either the behavior already existed or the assertion is wrong. Show that run in
the handoff.

## 7. Cost

A unit test is 1x, an API test 5x, a browser test 100x in time and flake. Choose the
cheapest level that can see the defect. Browser tests are for defects that only exist in a
browser.
