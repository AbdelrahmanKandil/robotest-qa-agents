# Extending

## Add an agent

1. Create `src/agents/qa-<role>.md`:

```markdown
---
name: qa-<role>
title: Human Name
description: One sentence: when to delegate here. This is the router.
role: subagent
model: standard
tools: [read, shell]
skills: [qa-triage]
---

The prompt. Say what it may not do; that is what keeps the team honest.
```

2. `node tools/build.mjs` and `node tools/verify.mjs`.
3. Mention it in the orchestrator's loop if it should be delegated to.

Rules the build enforces: `name`, `description`, `role`, `model` are required; `tools`
must be known capabilities; `skills` must exist; two agents cannot share a name; the body
cannot be empty. A typo fails the build instead of being silently ignored by one tool.

## Add a skill

`npm run build` writes `skills.json`: every skill, its description, the agents that reach for
it, and whether it is core or framework-only. It is generated, so a skill that no agent names
cannot appear there, and a consumer can read the whole menu without opening 22 files.

How a skill is written is in [21-instruction-style.md](21-instruction-style.md).

## Add a capability

A capability is a kind of access, not a tool name. To add one (say `network`):

1. add it to `CAPABILITIES` in `tools/maps.mjs`;
2. map it for each tool (`WebFetch` for Claude Code, `search_web` for Antigravity,
   `webfetch` deny-rule for OpenCode, and so on);
3. emit it in `tools/build.mjs` where the other capabilities are mapped;
4. add it to the schema check in `tools/verify.mjs`.

## Add a check type

In `harness/lib/score.mjs`, add a branch to `runChecks`. Keep the shape: a check returns
`pass` or `fail` plus a one-line detail a human can read in the report. If a check needs
a new fact, take it from the repository or a command's exit code, never from the agent's
prose.

## Add a runner

In `harness/runners/index.mjs`, add an entry that takes `(prompt, options)` and returns
`{command, cwd, exitCode, stdout, stderr, durationMs, timedOut}`. Use `exec` from
`harness/lib/exec.mjs` so timeouts and environment handling stay consistent.

## Change a model tier

Model ids move. Edit the `models` block in `qa.config.json` (per tool) or the defaults in
`tools/maps.mjs`, then rebuild. Do not hard-code an id in an agent file: tiers are the
stable interface.

## Add a tool to the five

See [04-adapters.md](04-adapters.md), last section. The rule: if you cannot verify the
layout against the vendor's own loader, mark it as schema-only in the table. An unverified
claim in that table is the one thing in this repo that would make it untrustworthy.
