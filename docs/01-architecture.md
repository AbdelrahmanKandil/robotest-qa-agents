# Architecture

## The problem

Every agent CLI invented its own way to describe a subagent, a skill and a project rule.
Every role therefore exists five times: a Markdown file with YAML frontmatter
here, a TOML file there, a `.mdc` rule, an `.agents/` folder. Five forks drift within a
week, and the QA team you tuned for Claude Code is a different team in Codex.

This repo keeps one source and generates the five layouts.

![One source, five agent layouts, and a harness that scores the result](../assets/diagrams/architecture.svg)

```
src/agents/*.md        canonical agent: name, description, role, model tier, capabilities, prompt
src/skills/*/SKILL.md  canonical skills (Agent Skills layout)
src/instructions/      the AGENTS.md template
        |
        v  node tools/build.mjs
.claude/agents/*.md    .codex/agents/*.toml     .cursor/agents/*.md
.agents/agents/*.md    .opencode/agents/*.md
.claude/skills/        .agents/skills/          AGENTS.md   CLAUDE.md
        |
        v  node tools/verify.mjs
schema check per vendor + the vendor CLI's own loader where one exists
```

## What is canonical

An agent is a Markdown file with six fields that mean something in every tool:

| field | values | why it is canonical |
| --- | --- | --- |
| `name` | kebab-case | identity; must survive into every layout |
| `description` | one sentence | the router: every tool uses it to decide delegation |
| `role` | `primary` / `subagent` | OpenCode has primary agents, Antigravity has `mainAgent`, the rest do not |
| `model` | `fast` / `standard` / `deep` | a tier, not a model id, because ids change monthly |
| `tools` | `read`, `edit`, `shell`, `web`, `delegate` | capabilities, not tool names |
| `skills` | skill names | preloaded context where the tool supports it |

The body is the system prompt and is copied byte for byte into every layout. If two
targets disagree about a prompt, `verify` fails.

## Where the mapping lives

`tools/maps.mjs` is the only file that knows vendor vocabulary: `read` becomes
`Read, Grep, Glob` for Claude Code, `view_file, grep_search, find_by_name` for
Antigravity, a `readonly: true` flag for Cursor, and so on. A vendor rename is a one-line
change there.

## The harness

The harness is deliberately outside the agent layer. Agents propose; the harness observes.

```
rqa run    ->  runner (claude | codex | cursor | opencode | antigravity | stub)
           ->  the agent works in the repo and prints a handoff json block
           ->  checks run against the repo: files, commands, suite exit code, trust score
           ->  verdict PASS | FAIL | BLOCKED + report.md / report.json
rqa audit  ->  copy the repo, apply a mutation, run the suite, record caught/survived
           ->  trust = caught / total
```

Nothing in the scoring path reads the agent's prose. The only thing taken from the agent
is the last fenced `json` block that carries an `agent` key, and every claim in it is
re-checked against the repository.

## Layout

```
src/            the source of truth (agents, skills, AGENTS.md template)
tools/          build.mjs, verify.mjs, install.mjs, maps.mjs, lib.mjs
harness/        cli.mjs, runners/, lib/{exec,verdict,score,audit,report}.mjs
examples/       a bookstore API, two suites and nine mutations, used by the demo and CI
tests/          node:test suite for the build, the harness and the audit
docs/           this documentation
```

## Design rules

1. **Generated files are never edited.** `build --check` fails CI on drift.
2. **Capabilities, not tool names.** An agent asks for `shell`; the adapter decides what
   that means.
3. **The harness observes, it does not trust.** Every pass is a file on disk or an exit
   code.
4. **One verdict per run.** The orchestrator owns it, and only it can declare PASS.
