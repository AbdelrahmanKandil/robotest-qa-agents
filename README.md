<p align="center"><img src="assets/brand/lockup.png" alt="RoboTest QA Agents" width="760"></p>

# RoboTest QA Agents

<!-- badges:start -->
[![ci](https://github.com/AbdelrahmanKandil/robotest-qa-agents/actions/workflows/ci.yml/badge.svg)](https://github.com/AbdelrahmanKandil/robotest-qa-agents/actions/workflows/ci.yml) [![licence: MIT](https://img.shields.io/badge/licence-MIT-blue.svg)](LICENSE) [![node: 20+](https://img.shields.io/badge/node-20%2B-brightgreen.svg)](package.json) [![dependencies: 0](https://img.shields.io/badge/dependencies-0-brightgreen.svg)](package.json)
<!-- badges:end -->

A QA team for AI coding agents, and an audit that decides whether its tests can fail.

**A green suite is a hypothesis. The audit is the experiment.**

One source, five tool layouts: Claude Code, Codex, Cursor, Antigravity, OpenCode.

**[Docs: abdelrahmankandil.github.io/robotest-qa-agents](https://abdelrahmankandil.github.io/robotest-qa-agents/)** is the full reference, with search. This README is the short version.

## Install

Paste this into Claude Code, Codex, Cursor, Antigravity or OpenCode, from inside the repository
you want tested. It installs the squad, wires the config to your stack, runs one audit and
reports what it found.

<!-- prompt:start -->
```text
Install robotest-qa-agents (https://github.com/AbdelrahmanKandil/robotest-qa-agents) into this repo and wire it up. Clone it to a temp dir, run `node tools/install.mjs --to .` from there, then set `frameworks` in qa.config.json to the test stacks this project actually uses. Run `node tools/build.mjs` and `node tools/verify.mjs` and fix what they report; prove the harness works with `node harness/cli.mjs audit --cwd qa/sample --suite "node --test cart.test.mjs" --mutations qa/mutations.json --min 0`, then replace the starter entries in qa/mutations.json with one real mutation from this project's own code and run `node harness/cli.mjs audit --cwd . --suite "<my test command>" --mutations qa/mutations.json`. Report the trust score as caught/applied, which mutations survived and the file each one touches, the first test you would rewrite and why, and anything that made the install awkward. Do not touch product code, do not commit, and ask before adding framework specialists beyond the ones you detected.
```
<!-- prompt:end -->

The manual path, if you would rather drive it yourself: `node tools/install.mjs --to ../my-app`, then [the command reference](content/11-commands.md). The one-liner only automates that.

Or from a terminal, with nothing to paste into a model:

```bash
git clone https://github.com/AbdelrahmanKandil/robotest-qa-agents && cd robotest-qa-agents
npm test                                            # no dependencies, no keys, no network

node tools/install.mjs --to ../my-app                       # the whole squad
node tools/install.mjs --to ../my-app --frameworks playwright,api   # only your stack
```

![The audit: two green suites, one that would notice the defect](assets/demo/audit-demo.gif)


## Does it measure anything?
`examples/bookstore-api` is an order API with a discount threshold, 8% tax, stock decrement
and three error paths. Two suites cover it, both green. Nine mutations, one at a time.

```
weak:   trust 0.11 (1/9 caught) - the suite is decorative
strong: trust 1.00 (9/9 caught) - the suite is a real check
```

Both pass. Only one would notice a discount on an order that should not get one, stock that
never decrements, or a total that ignores quantity. Reproduce it:

```bash
npm run demo:audit && npm run demo:audit:strong
```

The install drops a two-mutation starter in `qa/`, so the first audit runs before you have
written anything. From inside `../my-app`:

```bash
node harness/cli.mjs audit --cwd qa/sample --suite "node --test cart.test.mjs" --mutations qa/mutations.json --min 0
```

Then put your suite command in `AGENTS.md` under Commands, replace the starter entries in
`qa/mutations.json` with one real mutation from your own code, and run:

```bash
node harness/cli.mjs audit --cwd . --suite "npm test" --mutations qa/mutations.json
node harness/cli.mjs run   --task qa/tasks/order.json --tool claude
node harness/cli.mjs report --run .qa/<run>
```

Every command, with flags and exit codes: [content/11-commands.md](content/11-commands.md).

## What you get
**Core pipeline, 17 agents** (every repo):

| | |
| --- | --- |
| `qa-orchestrator` | owns the run, delegates, enforces the gate, alone may say PASS |
| `qa-tracker-search` | reads the story where it lives: description, comments, links (read-only) |
| `qa-story-analyst` | story → acceptance criteria, cases with oracles, risk, explicit scope |
| `qa-story-keeper` | story moved → which cases went stale, traceability kept honest |
| `qa-researcher` | the missing fact, from primary sources, with the sentence it came from |
| `qa-automation` | writes API and UI tests from the artifacts, one area at a time |
| `qa-runner` | runs, captures the evidence, classifies every failure |
| `qa-healer` | repairs the test only when the app is right, proves it still bites, records it |
| `qa-reviewer` | reviews artifacts and tests, records every review in a ledger |
| `qa-code-review` | reviews the diff for correctness and maintainability, separately from the tests |
| `qa-security` | secrets, dependencies, static analysis, container and IaC, authz and injection. A missing scanner is a reported gap, never a pass |
| `qa-auditor` | mutates the product, counts what notices, reports the trust score |
| `qa-tracker-push` | plan and results back to Xray, Zephyr, Azure Test Plans or ClickUp |
| `qa-ci` | the GitHub Actions pipeline, sharding, artifacts, red-run triage |
| `qa-explore` | explores an untested site within a bounded scope and files findings with evidence |
| `qa-design` | reads a Figma frame and turns it into expected UI facts, copy and states |
| `qa-eval` | tests a model-backed feature: golden set, N-run rates, a checked grader |

**Framework specialists, 5 agents** (only the ones you pick): `qa-playwright`,
`qa-selenium`, `qa-cypress`, `qa-appium`, `qa-api`. Each ships with its own skill: the
locators, waits, retry rules, capabilities and contract assertions that decide whether a
suite in that stack is stable. Adopt one and you read one.

Plus one skill per agent, the harness, git and tool hooks, a review ledger and the tracker
adapters.

## The gate
A run is PASS only when the suite ran in this session with exit 0, every required harness
check passed, an approved review is recorded for the artifacts, no reviewer finding is
blocking, and the trust score is at or above 0.90. Anything else is FAIL, or BLOCKED when
the environment could not run the suite. BLOCKED is not a pass.

Security is a set of kinds rather than one pass, and a kind with no installed scanner is a
gap in the report rather than a clean result: `rqa security scan` prints `GAP` per kind and
the gate fails a `security-scan` check unless the task explicitly allows the gap.
[content/13-security.md](content/13-security.md).

Hooks enforce the fast local version of the same rules: a commit with a focused test or
stale generated files is refused, a push with a trust score below the threshold is refused.
[content/12-hooks.md](content/12-hooks.md) lists what fires where.

## The five tools, and what has been verified
| tool | agent layout | how it was checked |
| --- | --- | --- |
| Claude Code 2.1.341 | `.claude/agents/*.md` | `claude plugin validate` on the generated agents and skills: passes, and fails on a broken file |
| Codex CLI 0.177.1 | `.codex/agents/*.toml` | `codex debug prompt-input` shows the generated `AGENTS.md` in the model-visible prompt; the TOML is parsed independently and compared to the source |
| OpenCode 1.19.6 | `.opencode/agents/*.md` | `opencode agent list` lists every agent with the right mode |
| Cursor | `.cursor/agents/*.md` | schema check only; no offline loader exists |
| Antigravity | `.agents/agents/*.md` | schema check only; the CLI was not available here |

`node tools/verify.mjs` prints this matrix and prints SKIP for any check whose CLI is
absent. The two unverified layouts are marked unverified in
[content/04-adapters.md](content/04-adapters.md) rather than described as working.

## From your phone
An agent run is mostly waiting. `qa-pocket` puts the terminal on your phone, so you can read
the pane, answer an approval prompt and leave again. It drives real `tmux` sessions, so
every agent CLI works inside it unchanged and nothing needs a per-vendor integration.

```bash
tmux new -s agent && node pocket/cli.mjs
```

Localhost only unless you pass `--lan`, one-time pairing code, per-device tokens you can
revoke, and one outbound webhook for turn-end and approval. [How it works, and what it does
not protect against](content/19-pocket.md).

## Model-backed targets
`qa-eval` tests a feature built on a model the way everything else is tested. A versioned
golden set. N runs per case, with the rate reported. A rubric grader checked against a
labelled set. Prompt and model versions in the record, and cost per case. Plus a
degraded-prompt run that proves the eval can notice a worse prompt. `FLAKY` is never a pass,
and `REFUSED` is separated from wrong. [content/15-evals.md](content/15-evals.md).

## Evidence per test
Every result points at its own screenshot, and a failing test points at a short video recorded
during the run (`video: 'retain-on-failure'`, so passing tests cost nothing). `rqa evidence
collect` indexes what exists, `rqa evidence prune` keeps it inside a rolling window, and
anything not captured is reported as missing with a reason rather than left blank.
[content/14-evidence.md](content/14-evidence.md). Each test also gets its own result file
(`.qa/<run>/tests/<test>.json`, schema `RoboTest QA Agents/test-result@1`) holding its assertion, the
oracle behind it, its evidence, its verdict, its eval result and the mutations it caught. The
run report is an index over those files, so one test can be diffed between runs and attached
to a defect. [content/16-test-results.md](content/16-test-results.md).

## Integrations
Jira, Azure DevOps, ClickUp, Linear and GitHub for the story; Xray, Zephyr, Azure Test Plans
and ClickUp for test management; Figma for the design a screen is held against. Each one has
two transports behind the same adapter: MCP when the host has authorised it, and the
provider's API with a token from `.env` when it has not. A failure names both transports and
the missing credential.

Honest column: the transports are implemented and tested against a local mock server that
answers like the vendor. Nothing here has been run against a live tenant yet, and
`integrations check` says so every time. [content/10-integrations.md](content/10-integrations.md).

## The problem this solves
You ask an agent for tests. It writes them, runs them, and reports green. Three days later
the discount applies to the wrong orders and every test still passes, because the tests
assert that the endpoint answered, not that the answer was right.

Two things are missing, and both are fixable:

1. **A pipeline, not a prompt.** Reading the story, writing cases, writing code, running,
   triaging, reviewing and auditing are different jobs with different failure modes. One
   agent doing all of them grades itself generously.
2. **A measurement.** "Green" is a property of one execution. Whether the suite *can* fail
   is a separate, measurable fact.

## What this is not
- **Not a test framework.** It drives the one you already have.
- **Not a model.** The agents are prompts and permissions; the harness is the product.
- **Not a guarantee.** A mutation audit measures detection, not intent.
- **Not free of judgment.** A person writes the mutation set, and a bad set gives a
  meaningless score.

## Related work
Playwright ships official planner, generator and healer agents; Anthropic, OpenAI, Cursor
and Google each ship their own subagent format; BMAD, spec-kit and the agent marketplaces
cover the "many roles" idea. What is missing from all of them is the part this repo is
built around: a scoring harness and a measurement of whether the tests can fail. If you
only want agents, use theirs. If you want to know whether the green means anything, that is
this.

## Docs
The published site is [abdelrahmankandil.github.io/robotest-qa-agents](https://abdelrahmankandil.github.io/robotest-qa-agents/):
every page with a sidebar, an on-page contents and search that runs in the browser.

Start at [content/README.md](content/README.md). If you read one page, read
[content/05-false-green.md](content/05-false-green.md).

The markdown in `content/` is the source. `npm run docs` builds it into the HTML committed under
`docs/`, and GitHub Pages publishes that folder from `main` with no deploy step. CI fails if
`docs/` has drifted from `content/`. Edit the markdown in `content/`, never the HTML in `docs/`.

How the code in this repo is written: [content/20-code-standard.md](content/20-code-standard.md).

## Contributing
[CONTRIBUTING.md](CONTRIBUTING.md). Change `src/`, run `npm run check`, never edit a
generated file.

## License
MIT.

The two pixel fonts the docs site ships are under the SIL Open Font License 1.1, with their
full text beside them and an entry in [THIRD_PARTY_NOTICES.md](THIRD_PARTY_NOTICES.md).

---

Built by the team at [RoboTest AI](https://robotestai.com), a suite that turns requirements
into test cases, automation plans and scripts.
