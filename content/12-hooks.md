# Hooks

Hooks are the part that keeps the gate from depending on someone remembering it. This page
lists what fires, in which host, and what each one refuses to do.

## Install

```bash
node harness/cli.mjs hooks install
```

| host | file | what it does |
| --- | --- | --- |
| git | `.githooks/pre-commit` + `core.hooksPath` | refuses a commit with a focused/skipped test (`describe.only`, `fit`, `it.skip` in a staged test) and refuses stale generated files (`build --check`) |
| git | `.githooks/pre-push` | runs the mutation audit and refuses the push when trust is below `trustThreshold` |
| Claude Code | `.claude/settings.json` | `PreToolUse` on Bash → guard; `PostToolUse` on edits → focused-test check; `Stop` → run marker |
| Antigravity | `.agents/hooks.json` | same two checks, on its own event names |
| Codex | `~/.codex/config.toml` | `notify = ["node", "harness/cli.mjs", "hook", "stop"]`; printed by the installer, not written |
| Cursor | — | no project hook file this repo can rely on; the gate runs in CI and in the harness |
| OpenCode | — | plugins exist, but their surface is not stable enough to ship a hook against; documented as missing |

`.claude/settings.json` is only written when it does not exist. If it does, the fragment
goes to `.claude/settings.RoboTest QA Agents.json` and you merge it yourself. A tool that silently
rewrites your settings is a bad neighbour.

## What each hook refuses

| hook | refuses | why |
| --- | --- | --- |
| `hook guard` | `rm -rf /`, `git push --force`, `--no-verify`, `curl ... \| sh` | these are the four ways an agent destroys a day |
| `hook post-edit` | a test file left with `.only`, `.skip`, `fit`, `fdescribe` | a focused test makes CI green for the wrong reason |
| `hook pre-commit` | staged focused tests; stale generated files | the commit is where a local lie becomes a shared one |
| `hook pre-push` | trust score below the threshold | the push is the last place before other people believe the green |

Exit code 2 from a hook is a refusal, not a crash: the host shows the message and the
action does not happen.

## What hooks cannot do

- They cannot tell whether an assertion is meaningful. That is the reviewer and the audit.
- They cannot run on a machine where the tool ignores project hooks. Verify once per
  machine with `node harness/cli.mjs hook pre-commit`.
- They do not fire for work done outside the repo (a tracker edit, a manual test run).

The gate in `AGENTS.md` and the CI job are the two that always run. Hooks are the fast
local copy of the same rules.
