# Adapters: one source, five tools

Every claim below was checked on 2026-12-12 against the vendor documentation linked in
each section, and where a CLI could be installed without credentials, against the CLI's
own loader. What could not be checked that way is marked as such.

## Summary

| tool | agent file | skills | project rules | verified how |
| --- | --- | --- | --- | --- |
| Claude Code 2.1.341 | `.claude/agents/<name>.md` | `.claude/skills/<name>/SKILL.md` | `CLAUDE.md` -> `@AGENTS.md` | `claude plugin validate` on the generated agents and skills dirs |
| Codex CLI 0.177.1 | `.codex/agents/<name>.toml` | `.agents/skills/<name>/SKILL.md` | `AGENTS.md` | `codex debug prompt-input` shows `AGENTS.md` loaded; TOML parsed independently |
| Cursor | `.cursor/agents/<name>.md` | `.agents/skills/` | `AGENTS.md` | schema check only; no offline loader |
| Antigravity | `.agents/agents/<name>.md` | `.agents/skills/<name>/SKILL.md` | `AGENTS.md` | schema check only; CLI not installed |
| OpenCode 1.19.6 | `.opencode/agents/<name>.md` | — | `AGENTS.md` | `opencode agent list` shows every agent with the right mode |

`node tools/verify.mjs` reproduces all of it, and prints SKIP for the checks whose CLI is
not on the machine.

## Claude Code

Docs: <https://code.claude.com/docs/en/sub-agents>, <https://code.claude.com/docs/en/skills>

```yaml
---
name: qa-planner
description: ...
tools: [Read, Grep, Glob, WebFetch, WebSearch]   # capability read + web
model: opus                                       # tier deep
skills: [qa-plan]                                 # preloaded into context
---
```

- `name` and `description` are required; a file without them is skipped at load.
- `tools` accepts a comma-separated string or a YAML list; names must resolve or the
  agent fails to launch.
- `model` accepts `haiku`, `sonnet`, `opus`, `fable`, `inherit`, or a full id.
- `skills` injects the full skill text at startup; unlisted skills are still reachable.
- Agents in a plugin cannot use `hooks`, `mcpServers` or `permissionMode`; this repo
  emits plain project agents, so all fields stay available.
- The validator is real: a broken file makes `claude plugin validate .claude/agents`
  exit non-zero, and a clean set returns `success: true`.

## Codex CLI

Docs: <https://learn.chatgpt.com/docs/agent-configuration/subagents>,
<https://learn.chatgpt.com/docs/customization/overview>

```toml
name = "qa_planner"
description = "..."
model = "gpt-6.3-astra"
model_reasoning_effort = "high"
features.shell_tool = false        # only when the agent has no shell capability
developer_instructions = """
<prompt>
"""
```

- Custom agents are standalone TOML files in `.codex/agents/`; `name`, `description` and
  `developer_instructions` are required. The filename is a convention; `name` wins.
- A custom agent cannot override sandbox, approval policy, provider or MCP servers. The
  only honest way to express "no shell" is the feature flag, which is what the adapter
  emits.
- `AGENTS.md` is loaded into the model-visible prompt, which is verifiable offline:
  `codex debug prompt-input hi` prints the instruction block. That is how the agent table
  in `AGENTS.md` reaches Codex, and it is the mechanism the orchestrator relies on.
- Codex exposes no offline validator for custom agent files, so the build's TOML is
  parsed independently in `verify` (python `tomli`) and compared to the source body.

## Cursor

Docs: <https://cursor.com/docs/subagents>

```yaml
---
name: qa-planner
description: ...
model: inherit
readonly: true
---
```

- Cursor's subagent surface is small: `name`, `description`, `model`, `readonly`,
  `is_background`. There is no per-tool list, so `readonly` is derived from the `edit`
  capability: no `edit` means read-only.
- `model: inherit` is emitted on purpose. Cursor model ids change faster than this repo
  should, and a hard-coded id is a broken config on the next release.
- Skills and rules are read from `.agents/skills/` and `AGENTS.md`, so the same files
  serve Cursor, Codex and Antigravity.

## Antigravity

Docs: <https://antigravity.google/docs/customization-discovery/>, <https://antigravity.google/docs/subagents/>

```yaml
---
name: qa-orchestrator
description: ...
model: pro
mainAgent: true
subagent: true
tools:
  - view_file
  - run_command
  - edit_file
---
```

- Custom agents live in `.agents/agents/<name>.md` (or `<name>/agent.md`), one level
  deep; deeper nesting is skipped unless named in `agents.json`.
- `mainAgent: true` makes the orchestrator selectable as a primary agent; the specialists
  are `subagent: true` only.
- Tool names here are Antigravity's own (`view_file`, `grep_search`, `find_by_name`,
  `run_command`, `edit_file`, `search_web`). They have changed between releases, which is
  why they live in `tools/maps.mjs` and are checked by `verify`.
- No CLI was installed here, so the layout is verified against the documented schema
  only. Treat the first real run as the confirmation.

## OpenCode

Docs: <https://opencode.ai/docs/agents/>, <https://opencode.ai/docs/mcp-servers/>

```yaml
---
description: ...
mode: subagent
# model: provider/model
permissions:
  - action: edit
    resource: "*"
    effect: deny
---
```

- `.opencode/agents/<name>.md`; `mode` is `primary`, `subagent` or `all`, and the adapter
  maps the canonical role onto it. `qa-orchestrator` shows up as a primary agent, the
  others as subagents, which `opencode agent list` confirms.
- Permissions are deny rules per capability, so an agent without `edit` cannot write even
  if its prompt asks it to.
- Model ids are provider-specific (`provider/model`), so the adapter emits a commented
  placeholder rather than guessing. Set it once in the file.
- OpenCode reads `AGENTS.md` as project guidance.

## Two layers, one build

`src/agents/*.md` carries `layer: core` or `layer: framework`. Core agents are always
emitted; framework specialists are emitted only when `qa.config.json → frameworks` names
them, and a skill is emitted only if an emitted agent lists it. Adopt Playwright and you
get the Playwright specialist and its skill, not the Selenium one to scroll past.

The build prunes anything the previous build generated and this one does not, so removing
an agent does not leave a ghost installed in five tools.

## Adding a sixth tool

1. Add the tool name to `targets` in `qa.config.json`.
2. Add its vocabulary to `tools/maps.mjs` (capability -> tool names, model tiers).
3. Add an `emit<Name>` function in `tools/build.mjs` and register it in `emitters`.
4. Add a schema block to `tools/verify.mjs`, and a CLI check if the tool has an offline
   loader. A tool with no verification is a claim, not a feature: say so in the table
   above.
5. Add a runner in `harness/runners/index.mjs`.
