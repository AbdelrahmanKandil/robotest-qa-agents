# Test design reference

Written for people who write tests with an agent in the loop.

## 1. Every test needs an oracle

The oracle is the independent thing that decides the expected value. In order of strength:

1. a written rule (spec, ticket, contract), quoted next to the assertion;
2. a hand-computed value, with the arithmetic visible;
3. a fixture with known inputs, built by the test;
4. a second, independent implementation.

Not an oracle: the response of the same call, a snapshot of current behavior, the
implementation's own helper, a mock's return value.

If you cannot name the oracle, you cannot write the test yet. Write the question down
instead.

## 2. Assert the outcome, not the evidence of it

| instead of | assert |
| --- | --- |
| the button is visible | clicking it opens the book page with the right title |
| the endpoint returned 200 | the total is 22.95 and stock went from 5 to 3 |
| the function was called | the row exists in the database |
| the page has no errors | the order appears in the list after reload |
| the JSON has a `total` field | the total equals the value in the price list |

The pattern to watch for: an assertion that would still pass if the feature were deleted.

## 3. Choose the cheapest level that can see the defect

| defect | level | relative cost |
| --- | --- | --- |
| calculation, boundary, branch | unit | 1x |
| status, payload, side effect, ordering | API / integration | 5x |
| contract with another service | contract test | 5x |
| focus, layout, real navigation, hydration | end to end | 100x |

End-to-end tests are not "more real"; they are slower, flakier and further from the
failure. Use them where the defect only exists in a browser.

## 4. One behavior, one cause

If a test can fail for three reasons, its failure tells you nothing. Split it. The name
should read as a sentence about behavior: *"a subtotal of exactly 20.00 gets no
discount"*.

## 5. Determinism is not optional

- Inject the clock; never read `Date.now()` in an assertion.
- Build your own data; never depend on another test's writes or on execution order.
- Wait on conditions, never on `sleep`. A `sleep` is a bet on a machine's speed.
- Fixed ids, fixed currency, fixed locale, fixed timezone.

A flaky test is a defect in the suite. Retrying it converts a defect into a lie.

## 6. The boundary table

For every comparison in the change, test the two sides and the point itself:

```
subtotal 19.99 -> no discount
subtotal 20.00 -> no discount        (the boundary)
subtotal 20.01 -> discount
```

Boundary mutations are the most common defect in money and permission code, and the most
common survivor in a mutation audit.

## 7. What not to automate

- one-off data migrations you will never run again;
- visual appearance without a design contract (use review, not snapshots);
- third-party behavior you do not control (contract-test it instead);
- anything whose expected value you cannot state without asking the person who wrote it.

Automating those produces maintenance cost and false confidence in equal measure.

## 8. The review checklist

Before a suite is trusted:

- [ ] each test names the defect it would notice;
- [ ] every expected value has an oracle that is not the code under test;
- [ ] the diff's branches each have a negative or boundary case;
- [ ] no assertion would survive deleting the feature;
- [ ] no `sleep`, no retry, no order dependency, no wall clock;
- [ ] the suite fails on a mutated build (the audit), with the denominator reported;
- [ ] the run's exit code and command are in the report.

## 9. Vocabulary

- **Oracle**: the independent source of the expected value.
- **Proxy assertion**: a check that passes when the feature is broken.
- **False green**: a passing run that proves nothing.
- **Mutation**: a small deliberate defect used to test the tests.
- **Trust score**: caught mutations / applied mutations.
- **Flake**: same input, different outcome.
- **Triage**: classifying a failure as product bug, test bug, environment or flake.
