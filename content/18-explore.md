# Exploratory agent

`qa-explore` goes into a site with no written scenario and comes back with problems, or with
nothing. It sits before the story exists: a confirmed finding becomes a story the normal
pipeline runs.

## Rules it is built around

- **Bounded**: one host, a page budget, a depth budget, no login-walled area unless given.
- **Non-destructive**: a denylist of delete/pay/send/invite/settings controls. Those are
  recorded and never pressed. There is no "just this once".
- **Suspected is not confirmed**: a finding needs steps, expected vs actual, evidence, and a
  second reproduction. Anything less is labelled suspected and kept out of the count.
- **A finding becomes a story**: `rqa story open` + a decision record + an evidence link, then
  `qa-story-analyst`. A finding with no case and no oracle dies in a backlog.

## What it can do that a test cannot

Find the thing nobody wrote a scenario for: a dead link, a required field that accepts empty,
a 500 on a strange id, a broken state after back-navigation, a page reachable only by URL.

## What it cannot do, said plainly

It samples. It cannot prove absence, it cannot measure what it did not touch, and "no problems
found" means none in this sample. Its coverage is pages visited, not confidence. The one thing
it must never do is overstate a sample as a verdict, which is why the report always carries
the page count, the depth, and the list of controls it refused to press.
