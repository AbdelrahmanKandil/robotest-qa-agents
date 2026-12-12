# False green: why AI-written tests lie, and how to measure it

An agent asked to write tests, then asked whether they pass, will usually produce both a
suite and a green. Both can be true while the feature is broken. This page is about the gap
between the two, and the cheapest way to measure it.

## The failure modes, in the order they actually happen

1. **The proxy assertion.** `expect(page.getByText('Book')).toBeVisible()` and
   `assert(res.status === 200)`. Both are true when the feature is broken in the way that
   matters: the link is there, it goes nowhere; the endpoint answers, with the wrong total.
   The test asserts the *evidence* of the outcome instead of the outcome.
2. **The circular oracle.** The expected value is produced by calling the code under
   test. `assert(res.body.total === computeTotal(items))` cannot fail, because it is the
   implementation checking itself. This is the most common one in generated tests, and
   the hardest to see in review, because it looks rigorous.
3. **The mock that ate the subject.** The test stubs the function that contains the bug,
   or asserts on a mock's call count instead of the effect. Green, and structurally
   incapable of failing.
4. **The snapshot of nothing.** Whole-page or whole-payload snapshots, regenerated when
   they fail. They detect change, not wrongness, and the team regenerates them.
5. **The missing negative.** Only the happy path is written. The diff added a guard; no
   test exercises it, so deleting the guard changes nothing.
6. **The flake papered over.** A retry, a `sleep`, or a wait-for-timeout hides a race.
   The suite is green most of the time, which is worse than red.
7. **The weakened repair.** A test fails, someone "fixes" it by loosening the assertion.
   The suite is green and now knows less than before.

Every one of these survives a passing run. That is the point: passing is not a property
the suite has, it is a property of one execution.

## The measurement

Break the product on purpose, one small defect at a time, and count how many the suite
notices.

![Copy the repo, apply one mutation, run the suite, count what it caught](../assets/diagrams/trust-audit.svg)

```
trust = mutations caught / mutations applied
```

```bash
node harness/cli.mjs audit --cwd . --suite "npm test" --mutations qa/mutations.json
```

The implementation is deliberately boring: copy the repo to a temp directory, apply one
mutation, run the suite, record `caught` or `survived`, restore, repeat. No service, no
database, no instrumentation.

A mutation must be:

- **small**: one condition, one operator, one assignment;
- **behavioral**: a user could notice the difference;
- **valid**: the code still parses and runs;
- **not in the tests**: the question is what the tests know about the product.

### A worked example

`examples/bookstore-api` has three endpoints, a discount threshold, 8% tax, stock
decrement and three error paths. Nine mutations, two suites for the same feature.

The weak suite (the one an agent writes when nobody says what a failure should look like):

```
discount-threshold  SURVIVED  suite stayed green
discount-rate       SURVIVED  suite stayed green
tax-rate            SURVIVED  suite stayed green
stock-write         SURVIVED  suite stayed green
stock-guard         SURVIVED  suite stayed green
qty-guard           SURVIVED  suite stayed green
rounding            SURVIVED  suite stayed green
quantity-ignored    SURVIVED  suite stayed green
unknown-book-404    caught    suite failed (exit 1)

weak: trust 0.11 (1/9 caught) - the suite is decorative
```

Eight of nine defects, including a discount applied to the wrong orders and stock that
never decrements, left the suite green. The one catch is the 404 case, which the agent
wrote because the ticket mentioned it.

The strong suite asserts hand-computed money values, the stock after an order, the
boundary at exactly 20.00, rounding, and the error codes:

```
strong: trust 1.00 (9/9 caught) - the suite is a real check
```

Same product, same task, same agent. The difference is one instruction: *assert the
outcome, with a value computed from the price list, not from the response.*

### Reading a score

| trust | what it means | what to say |
| --- | --- | --- |
| >= 0.90 | the suite is a real check | green means something; name what it still does not cover |
| 0.60-0.89 | notices the obvious, misses the subtle | list the survivors as gaps |
| < 0.60 | the suite is decorative | say exactly that |

A score is only as good as the sample. Six to twelve mutations separate a real suite from a
decorative one, as long as they cover the classes of defect in that code: boundary, dropped
write, swapped branch, removed guard, changed status, rounding, ignored input, wrong default.
One mutation is a coin flip.

## From survivors to assertions

Each survivor names the assertion that was missing:

| mutation | survivor means | the assertion to add |
| --- | --- | --- |
| `discount-threshold` (`>` became `>=`) | no test sits exactly on the boundary | order totalling exactly 20.00 gets no discount |
| `stock-write` (decrement removed) | nothing reads state after the write | stock is 3 after ordering 2 |
| `tax-rate` (8% became 0) | totals are not asserted | total equals 22.95 for 2 x 12.50 |
| `qty-guard` (validation removed) | no negative case | quantity 0 returns 400 |
| `rounding` (rounding removed) | values are compared loosely or not at all | discount is 5.63, not 5.625 |

This is the useful output. The score is the headline; the survivor list is the work.

## Limits, stated honestly

- **Equivalent mutants.** Some mutations do not change behavior; they survive by
  construction. A high-quality audit reviews the mutation set once, by hand, and drops
  the equivalents.
- **Cost.** Each mutation is one full suite run. On a 40-minute suite this is not a PR
  gate; run it nightly, or on the changed module only.
- **It measures detection, not coverage of intent.** A suite can catch every mutation in
  the file and still miss a requirement nobody thought about. Mutation testing audits the
  tests, not the specification.
- **It is not a substitute for review.** It tells you the suite can fail. It does not tell
  you the assertions are about the right thing.
- **Small samples lie.** A 3-mutation audit that scores 1.00 is not evidence. Report the
  denominator with the score, always.

## The rule that follows

A green suite is a hypothesis. The audit is the experiment. Report both, with the sample
size, or do not report a verdict at all.
