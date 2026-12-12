# Documentation

Read in this order if you are new; jump straight to 03 and 05 if you are here for the
harness.

Published at [abdelrahmankandil.github.io/robotest-qa-agents](https://abdelrahmankandil.github.io/robotest-qa-agents/):
the same pages, with a sidebar, an on-page contents and search.

These files are the source. `npm run docs` builds them into static HTML in `docs/`, which is
committed, and GitHub Pages publishes that folder from `main` with no deploy step. CI fails if
`docs/` has drifted from `content/`. The markdown itself is never published.

| file | what it answers |
| --- | --- |
| [01-architecture.md](01-architecture.md) | how one source becomes five tool layouts, and where the harness sits |
| [02-orchestrator.md](02-orchestrator.md) | how a run is driven, delegated and gated |
| [03-harness.md](03-harness.md) | task files, checks, scoring, exit codes, CI |
| [04-adapters.md](04-adapters.md) | field-by-field mapping per tool, and what has actually been verified |
| [05-false-green.md](05-false-green.md) | why AI-written tests lie, and how to measure whether yours do |
| [06-test-design.md](06-test-design.md) | the testing reference: oracles, levels, data, flakes |
| [07-ci.md](07-ci.md) | wiring the gate into GitHub Actions |
| [08-extending.md](08-extending.md) | adding an agent, a tool, a check type or a runner |
| [09-pipeline.md](09-pipeline.md) | the whole flow: story to tracker, and which steps can be skipped |
| [10-integrations.md](10-integrations.md) | Jira, Azure DevOps, ClickUp, Linear, Xray, Zephyr, Slack: what works and what is unproven |
| [11-commands.md](11-commands.md) | every command, copy-pasteable |
| [12-hooks.md](12-hooks.md) | what fires in git, Claude Code and Antigravity, and what each hook refuses |
| [13-security.md](13-security.md) | the security kinds, which tools answer them, and what a missing scanner means |
| [14-evidence.md](14-evidence.md) | per-test screenshots, a video per defect, retention, and what missing evidence looks like |
| [15-evals.md](15-evals.md) | testing a model-backed feature: golden sets, N-run rates, a checked grader, degraded prompts |
| [16-test-results.md](16-test-results.md) | the per-test result file: stable schema, what each field means, how to diff two runs |
| [17-story-folder.md](17-story-folder.md) | one folder per story, decision records, and what the harness can and cannot enforce |
| [18-explore.md](18-explore.md) | the exploratory agent: bounded crawl, non-destructive, suspected vs confirmed |
| [19-pocket.md](19-pocket.md) | the terminal on your phone, and what it does not protect against |
| [20-code-standard.md](20-code-standard.md) | how the code in this repo is written, and what `npm run code` checks |

The short version:

- Agents live once, in `src/agents/*.md`, and are generated into each tool's native
  format. You never edit the generated files.
- `rqa run` drives a real agent CLI on a task and scores the result against observable
  checks. `rqa audit` breaks the product on purpose and measures whether the suite
  notices.
- Every agent opens with a contract: the phases it must run, what it may write, how it can
  end. A prompt can narrow a run, never remove a phase.
- A green suite is not a result. `trust` is the result.
