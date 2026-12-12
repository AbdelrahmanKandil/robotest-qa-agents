---
name: ci-workflows
description: A GitHub Actions pipeline that runs the suite, keeps artifacts on failure, shards by timing and gates on a trust score. Use when a repo has no pipeline or CI is red.
---

# CI that people trust

## The shape

```yaml
name: qa
on: [pull_request]
jobs:
  test:
    runs-on: ubuntu-latest
    strategy:
      fail-fast: false
      matrix: { shard: [1, 2] }
    steps:
      - uses: actions/checkout@v4
      - uses: actions/setup-node@v4
        with: { node-version: 22, cache: npm }
      - run: npm ci
      - run: npx playwright install --with-deps chromium
      - run: npx playwright test --shard=${{ matrix.shard }}/2
      - uses: actions/upload-artifact@v4
        if: always()
        with: { name: report-${{ matrix.shard }}, path: reports/, retention-days: 7 }

  trust:
    runs-on: ubuntu-latest
    steps:
      - uses: actions/checkout@v4
      - run: node harness/cli.mjs audit --cwd . --suite "npm test" --mutations qa/mutations.json --min 0.8
```

## The rules behind it

- **Two failures, two signals.** A red suite is the change. A trust score below the
  threshold is the tests. Do not collapse them into one job name.
- **Artifacts on failure, always.** Trace, video, screenshot, HTML report. A failure
  nobody can inspect costs a day.
- **Shard by timing**, not by file count, once the suite passes ten minutes.
- **No secrets in the workflow.** Reference them; never echo them.
- **Pin actions by major at least.** A floating tag is a supply chain decision you did not
  make.
- **Do not retry to green.** A re-run that changes the outcome is a finding about the
  suite.

## Triage order for a red run

1. which job, shard, test, commit;
2. does it fail locally with the same command;
3. if only in CI: environment, parallelism, shared state, timezone, missing secret, flake;
4. quote the log line that shows which of those it is.

## Agent-driven jobs

Run them on a schedule, not on every PR. They cost money and they are non-deterministic.
The deterministic gate is the suite plus the trust score; the agents are how the tests get
written and repaired.
