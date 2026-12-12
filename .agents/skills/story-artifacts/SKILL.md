---
name: story-artifacts
description: Turn a story into acceptance criteria, traceable test cases with oracles, a risk ranking and an explicit scope. Use at the start of every run.
---

# From story to artifacts

The output of this skill is what everything downstream is graded against, so it has to be
reviewable by a person who was not in the conversation.

## 1. Extract the criteria, including the ambiguity

Read the story and its comments. Write each requirement as a statement that can be false:

```
AC1  An order with a subtotal above 20.00 gets 15% off.
AC2  Tax is 8% of the discounted subtotal, rounded to 2 decimals.
AC3  Stock is decremented by the quantity ordered.
AC4  Ordering more than the stock returns 409 and changes nothing.
```

A criterion you cannot make testable goes to `questions.md` with the decision needed and
its owner. Do not smooth it over: the smoothed version is the one that gets built wrong.

## 2. One case per behavior, each with an oracle

```json
{"id":"T-ORD-003","ac":"AC2","level":"api","given":"2 x B1 (12.50), subtotal 25.00",
 "when":"POST /orders","then":"total is 22.95","oracle":"price list + 15% + 8%, computed by hand",
 "risk":9,"est_min":15}
```

The oracle must not be the code under test. Ranked, strongest first: written rule, hand
computation, fixture with known inputs, second implementation.

## 3. Rank by blast radius

| dimension | question | weight |
| --- | --- | --- |
| money | does a wrong value move money? | 5 |
| state | does it write or delete data? | 4 |
| auth | does it decide who may act? | 5 |
| time | clock, timezone, ordering | 3 |
| surface | how many callers depend on it | 1-3 |
| frequency | how often a user hits it | 1-2 |

Score 8 or more gets a dedicated case. Under 4, one case covers the area.

## 4. Choose the level

unit before API before UI. A browser test only when the defect only exists in a browser:
focus, layout, real navigation, hydration.

## 5. Write down what you are not testing

Every plan ends with `out of scope` and a reason per line. An unbounded plan is not a plan,
and the reader cannot tell a gap from a decision.

## 6. Trace

Every case names its `AC`. Every `AC` is covered by at least one case, or it is listed as
an uncovered criterion in the report. That trace is what `qa-story-keeper` keeps honest
when the story changes, and what `qa-tracker-push` pushes to the tracker.
