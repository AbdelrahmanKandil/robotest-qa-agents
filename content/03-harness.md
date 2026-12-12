# The harness

Two commands, both usable without any model:

```bash
node harness/cli.mjs run   --task qa/tasks/order.json --tool claude
node harness/cli.mjs audit --cwd . --suite "npm test" --mutations qa/mutations.json
```

`run` drives an agent CLI on a task and scores what it left in the repository. `audit`
measures whether a suite would notice a broken product. `run` uses `audit` when a task
asks for a trust score.

## Task files

A task is JSON: a prompt for the agent, and the checks the harness will score.

```json
{
  "id": "bookstore-order",
  "title": "Order total, stock and error paths",
  "agent": "qa-orchestrator",
  "prompt": "Run a QA pass over the order endpoint. ...",
  "checks": [
    { "id": "tests-written", "type": "file-exists", "path": "tests/strong.test.mjs" },
    { "id": "suite-green", "type": "command", "cmd": "node --test tests/strong.test.mjs", "weight": 2 },
    { "id": "suite-output", "type": "output-contains", "value": "# pass 8" },
    { "id": "trust", "type": "trust-score", "suite": "node --test tests/strong.test.mjs",
      "mutations": "mutations.json", "min": 0.9, "weight": 3 },
    { "id": "verdict", "type": "verdict-status", "value": "done" }
  ]
}
```

| check | fields | passes when |
| --- | --- | --- |
| `file-exists` | `path` | the file exists in the task's `--cwd` |
| `file-absent` | `path` | the file does not exist (stray artifacts, `.only` backups) |
| `command` | `cmd`, `expectExit` (default 0) | the command's exit code matches |
| `output-contains` | `value`, `in` (`stdout`/`stderr`) | the agent's output contains the string |
| `trust-score` | `suite`, `mutations`, `min` | the audit's trust score is at or above `min` |
| `verdict-status` | `value` | the agent's handoff block reports that status |
| `review-recorded` | `artifact`, `kind` | an approved review exists in the ledger for the artifact's current hash |
| `story-current` | `artifacts` | the story has not moved since the artifacts were built (`story status`) |

Every check takes `weight` (default 1) and `required` (default true). Optional checks
lower the score without blocking the verdict.

## Verdicts and exit codes

| verdict | meaning | exit |
| --- | --- | --- |
| PASS | every check passed and the agent reported done | 0 |
| PASS-WITH-WARNINGS | every required check passed, an optional one did not | 0 |
| FAIL | a required check failed, or the agent reported failed | 1 |
| FLAKY | a `stability` check saw different outcomes with the same input, so it passed only by luck | 1 |
| BLOCKED | the runner could not start, timed out, or the agent reported blocked | 2 |
| NEEDS-USER | a decision only a person can make, named in the report | 2 |

BLOCKED is never counted as FAIL and never improvised around. FLAKY is never a pass: a suite
that only sometimes fails has told you something about itself, not about the product.

Exit 2 exists so CI can tell "the change is broken" from "the machine is broken". Treating
a missing runtime as a failed test is how teams learn to ignore red.

## Reports

Each run writes `.qa/<task>-<timestamp>/report.json` and `report.md`. The markdown starts
with the verdict, then the checks, then findings, then the evidence: the exact command,
the exit code and the tail of the output. The JSON is the same data for tooling.

## Runners

| tool | command the runner issues |
| --- | --- |
| `claude` | `claude -p '<prompt>' --output-format json` |
| `codex` | `codex exec --skip-git-repo-check '<prompt>'` |
| `cursor` | `cursor-agent -p '<prompt>' --output-format json` |
| `opencode` | `opencode run '<prompt>'` |
| `antigravity` | `agy --print '<prompt>'` (override with `QA_AGY_BIN`, `QA_AGY_ARGS`) |
| `stub` | replays a recorded transcript; no model, no credentials, used by CI |

The runner only builds a command line and captures the result. Anything a tool needs
beyond that (permissions, sandbox, model) comes from the tool's own configuration, which
is what `build` generated.

`stub` is not a toy: it lets the whole scoring path, the reports and the exit codes be
tested on every commit, on a machine with no API keys. `tests/cli.test.mjs` does exactly
that.

## Running it against a real repo

1. `node tools/install.mjs --to ../my-app` (or copy the folders you need).
2. Put your suite command in `AGENTS.md` under Commands. Agents trust that file.
3. The install writes a starter `qa/mutations.json` and `qa/sample/`; run it once
   (`--cwd qa/sample`), then replace it with mutations for the area you are about to change.
4. Write a task file per change. Two or three checks are usually enough; the trust score
   is the one that matters.
5. `node harness/cli.mjs run --task qa/tasks/order.json --tool claude`

If a task has no `trust-score` check, say so in the report: you measured whether the
suite is green, not whether it is worth anything.
