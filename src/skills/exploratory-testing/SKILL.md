---
name: exploratory-testing
description: Explore an untested site within a bounded scope, separate suspected from confirmed findings, and turn a confirmed one into a story the pipeline can run. Use when there is no written scenario yet.
---

# Exploring without causing damage

## Before you click

1. One host, a page budget (default 30), a depth budget (default 3).
2. A denylist: any control whose label matches delete, remove, pay, buy, send, invite, share,
   upgrade, cancel, archive, reset. You record these, you never press them.
3. A fresh session, so a cookie from someone else does not change what you see.

## What actually finds things

- **Empty and long inputs** in required fields, and a submit.
- **Strange ids**: `/orders/0`, `/orders/abc`, `/orders/999999999`.
- **Back and forward** after a state change.
- **Double submit** on a form that creates something harmless.
- **Direct URL** to a page that is only reachable by a button.
- **Reload mid-flow.**
- **Broken links** on the page you are on.

Each of those is one line of action and produces a real finding or nothing.

## Confirmed vs suspected

A finding is confirmed when: steps from a fresh session, expected vs actual, evidence
(screenshot, response, or console), and a second run that reproduces it. Anything less is
`suspected` and stays out of the count.

## The conversion

```
finding E1
  -> rqa story open --key EXPL-1
  -> cases with oracles (qa-story-analyst)
  -> tests (qa-automation)
  -> run, evidence, review, audit
```

That last step is why this is worth doing: an exploratory finding with no case behind it is a
tweet, not a fix.

## Honesty

You sampled. Say how many pages, how deep, and what you skipped. "No problems found" means
"none in this sample", never "the site is fine".
