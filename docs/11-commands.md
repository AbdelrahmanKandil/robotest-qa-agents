# Commands

Everything you need to drive this, copy-pasteable. Run from the repository root unless a
line says otherwise.

## Install the squad into your repo

```bash
git clone https://github.com/AbdelrahmanKandil/robotest-qa-agents && cd robotest-qa-agents
npm test                                  # the whole suite, no dependencies, no API keys

node tools/install.mjs --to ../my-app                     # everything
node tools/install.mjs --to ../my-app --frameworks playwright,api   # only your stack
node tools/install.mjs --to ../my-app --dry-run           # show what would be written
node tools/install.mjs --to ../my-app --no-harness        # agent configs only
```

The install writes `qa/mutations.json` and `qa/sample/`, a two-mutation starter, unless the
target already has a `qa/mutations.json`. So the first audit runs with no edits, from inside
the target repo:

```bash
node harness/cli.mjs audit --cwd qa/sample --suite "node --test cart.test.mjs" --mutations qa/mutations.json --min 0
# trust 1.00 (2/2 caught) - the suite is a real check
```

Replace those two entries with one real mutation from your own code and the same command
measures your suite. The starter proves the harness runs; it says nothing about your tests.

## Build and verify the five layouts

```bash
node tools/build.mjs            # src/ -> .claude .codex .cursor .agents .opencode + AGENTS.md
node tools/build.mjs --check    # fail if a generated file is stale (CI uses this)
node tools/verify.mjs           # schema per vendor + the vendor CLI's own loader
node tools/verify.mjs --no-cli  # schema only, no CLIs needed
```

## Measure a suite

```bash
node harness/cli.mjs audit --cwd . --suite "npm test" --mutations qa/mutations.json
node harness/cli.mjs audit --cwd examples/bookstore-api \
  --suite "node --test tests/weak.test.mjs" --mutations examples/bookstore-api/mutations.json --label weak
node harness/cli.mjs audit --cwd . --suite "npm test" --mutations qa/mutations.json --min 0.85 --json
```

Exit codes: `0` at or above `--min` (default from `qa.config.json`, else 0.90), `1` below,
`2` when the suite is already red before any mutation.

Paths you pass as inputs (`--mutations`, `--task`, `--stub`, `--cases`, `--run`) are relative to
the directory you run the command from. `--cwd` is the repo under test, which is a different
directory whenever you audit an example or a subproject; a path written relative to `--cwd`
still resolves, and the harness prints which one it used.

## Run a task on an agent CLI

```bash
node harness/cli.mjs run --task qa/tasks/order.json --tool claude
node harness/cli.mjs run --task qa/tasks/order.json --tool codex --timeout 1200
node harness/cli.mjs run --task qa/tasks/order.json --tool cursor
node harness/cli.mjs run --task qa/tasks/order.json --tool opencode
node harness/cli.mjs run --task qa/tasks/order.json --tool antigravity
node harness/cli.mjs run --task qa/tasks/order.json --tool stub --stub <transcript.txt>   # no model, for CI
node harness/cli.mjs run --task qa/tasks/order.json --tool claude --dry-run               # print the prompt only
```

## Read a run back

```bash
node harness/cli.mjs report --run .qa/bookstore-order-2026-12-12T09-00-00-000Z
node harness/cli.mjs report --run <dir> --json | jq '{verdict, trust, failed: [.checks[] | select(.status!="pass")]}'
```

## Reviews

```bash
node harness/cli.mjs review add --kind artifact --artifact .qa/stories/PROJ-42/cases.json --by qa-reviewer \
  --verdict approved --summary "9 cases, every AC traced"
node harness/cli.mjs review add --kind heal --artifact tests/checkout.spec.ts --by qa-healer \
  --verdict noted --summary "order-total selector moved to data-testid"
node harness/cli.mjs review list
node harness/cli.mjs review list --artifact tests/checkout.spec.ts --json
node harness/cli.mjs review list --kind heal --since 2026-12-01
```

## Stories

```bash
node harness/cli.mjs story sync   --story .qa/stories/PROJ-42/story.md --artifacts .qa/stories/PROJ-42
node harness/cli.mjs story status --artifacts .qa/stories/PROJ-42     # exit 1 when the story moved
```

## Hooks

```bash
node harness/cli.mjs hooks install             # git + Claude Code + Antigravity, prints the Codex snippet
node harness/cli.mjs hooks install --git-only  # just .githooks + core.hooksPath
node harness/cli.mjs hook pre-commit           # what the git hook runs
node harness/cli.mjs hook pre-push             # audit gate
```

## Integrations: trackers, test management, Figma

```bash
cp .env.example .env                      # fill what you use; .env is gitignored
node harness/cli.mjs integrations check   # provider, transport, missing credential
node harness/cli.mjs integrations test --provider jira --story PROJ-42
node harness/cli.mjs integrations test --provider jira --query "refund" --prefer api

node harness/cli.mjs pull --story PROJ-42                 # MCP first, API fallback
node harness/cli.mjs pull --design https://www.figma.com/design/<key>/Name?node-id=12-34

node harness/cli.mjs push --provider xray --story PROJ-42 \
  --cases .qa/stories/PROJ-42/cases.json --run .qa/<run>/report.json            # payloads only
node harness/cli.mjs push --provider xray ... --execute                        # real API calls
```

A failure names both transports and the exact missing variable, for example
`jira: no transport worked. mcp: MCP needs OAuth in the host (or MCP_JIRA_TOKEN in .env) | api: missing JIRA_EMAIL, JIRA_API_TOKEN`.
What is implemented and what has been run against a real tenant:
[10-integrations.md](10-integrations.md).

## The whole gate in one line

```bash
node harness/cli.mjs run --task qa/tasks/order.json --tool claude && \
node harness/cli.mjs report --run "$(ls -dt .qa/*/ | head -1)"
```

## Starting the squad inside each tool

| tool | command |
| --- | --- |
| Claude Code | `claude --agent qa-orchestrator` |
| Codex | `codex` then "use the qa-orchestrator agent"; `AGENTS.md` carries the gate |
| Cursor | `@qa-orchestrator` in the agent panel |
| Antigravity | pick `qa-orchestrator` (a main agent) |
| OpenCode | `Tab` to the `qa-orchestrator` primary agent |
