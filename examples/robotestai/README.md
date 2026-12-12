# Worked example: a real site

Target: https://robotestai.com, public surfaces only, no credentials.

| what | result |
| --- | --- |
| tests | 5, all passed, 10.6s |
| per-test evidence | screenshot for each, `reports/results.json` + `test-results/<test>/` |
| video | only on failure, none this run |
| trust audit | **not measured**, see below |

```bash
cd examples/robotestai
npm i && npx playwright install chromium
npx playwright test
node ../../harness/cli.mjs evidence collect --cwd . --out .qa/evidence
```

## What was agent-driven and what was hand-set

The suite, the config and the evidence collection were written by hand for this example; the
pipeline that would normally produce them is `qa-story-analyst` → `qa-automation` →
`qa-playwright`. Saying it plainly: this run proves the Playwright path, the evidence capture
and the per-test artifacts against a live page. It does not prove the agent wrote the tests.

## Why the trust score is not measured here

The mutation audit works by breaking a **copy of the product** and checking that the suite
notices. This target is a remote site we do not own a copy of, so mutating it is impossible and
mutating the tests instead would measure nothing. Reporting a number here would be inventing
one, so the column says "not measured" and gives the reason.

The same suite could be audited against a local preview deployment of the site: point the
mutations at that checkout, keep the same tests. That is the next step for this example, and it
is the only way this row becomes a number.

## What it did prove

- the Playwright path works against a real page, including a real navigation and a real 404;
- evidence capture produces one screenshot per test with no configuration beyond
  `screenshot: 'on'`;
- the `test-results/<test>/` layout that `rqa evidence collect` indexes is exactly what
  Playwright writes, so the index found every test with no guessing.
