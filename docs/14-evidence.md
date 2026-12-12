# Evidence, per test

Every test leaves its own evidence, and a defect leaves a video. The harness collects, indexes
and prunes; it never generates evidence after the fact, because a reconstruction is not a
record.

```bash
node harness/cli.mjs evidence collect          # index what the suite wrote
node harness/cli.mjs evidence prune --keep-days 7 --max-mb 500
```

## Where it comes from, cheaply

| artifact | produced by | cost |
| --- | --- | --- |
| screenshot per test | `screenshot: 'on'` (Playwright) or an `afterEach` capture | one PNG per test, tens of KB |
| video per failing test | `video: 'retain-on-failure'` | nothing for passing tests |
| trace per failing test | `trace: 'retain-on-failure'` | a zip, opened with `npx playwright show-trace` |
| frames for non-browser tests | the test writes numbered PNGs, the harness indexes them | the test's own call |

Nothing is re-encoded afterwards. That is what makes a video per defect affordable: the
recorder is already running, and only failures are kept.

## What the report shows

```
| test | screenshot | video | missing |
| checkout-total | test-results/checkout-total/checkout-total.png | test-results/checkout-total/checkout-total.webm | - |
| cart-empty | test-results/cart-empty/cart-empty.png | MISSING | video: retain-on-failure, test passed |
```

A test with nothing captured says so, with the reason: `not-configured`,
`headless-no-display`, `no-ffmpeg`, `blocked-page`, `run-aborted`. An empty field is a lie;
"video: missing, no-ffmpeg" is evidence about the evidence.

## Retention

`prune` deletes whole run directories oldest first, by age and then by a byte cap, and prints
what it dropped. Defaults: 7 days, 500 MB. A suite that runs hourly will hit the cap, which is
the point: evidence is a rolling window, not an archive. Anything that must be kept is
attached to the defect in the tracker, where it belongs.

## When the runner cannot record

- **Headless with no display**: screenshots still work in a browser (the page renders offscreen);
  a desktop app under Xvfb does not. Report `headless-no-display` for the ones that fail.
- **No ffmpeg**: frames cannot be encoded into a video. Keep the frames, mark the video missing,
  and say `no-ffmpeg`.
- **Blocked page**: if navigation or auth failed before the first capture, say `blocked-page`.
  That is itself the finding.

## Why this matters more than it sounds

A defect report without a video gets "cannot reproduce" and dies. A defect report with a 6
second clip of the exact steps, the failure moment and the expected value gets fixed. The cost
of that clip is the whole design problem, and the answer is: record everything cheap, keep only
what failed, prune the rest.
