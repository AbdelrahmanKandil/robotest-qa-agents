# How we write instructions

Our product is 22 agent files and 22 skill files. They are prompts, read by a model with a
limited context and by a person deciding whether to trust it. This page is the standard for them, and `npm run instructions` checks the parts a program can
check.

The rule behind all of them: an instruction earns its place by changing what an agent does.
Anything that would not change a decision is a cost, because it pushes out the context that
would.

## The shape of an agent file

```
---
name: qa-runner          the file name, and the name the handoff block carries
title: Test Runner       what a person calls it
description: ...         one sentence, and when to use it
role / layer / model / tools / skills
---
One paragraph: the job, in the agent's own voice.

## Contract                seven fields, checked by tools/verify.mjs
## <the method>            numbered steps, each ending in something observable
## Handoff contract        one example block that names this agent
```

1. **The description is the router.** It is the only part every tool shows before the file is
   loaded, so it states the job and when to use it. "Breaks the product on purpose and reports
   which tests notice" routes; "a helpful quality agent" does not. Under 240 characters, and it
   contains a trigger: *use when*, *use after*, *use at*.
2. **Say what it may not do.** The sentence that names the boundary is the one that keeps the
   team honest. Every agent here has one, and the contract's mutation boundary is the same
   promise in a form a checker can read.
3. **One recommended path.** Where several approaches work, name the default and keep the
   alternatives as escape hatches with the condition for taking them. An unranked menu of
   options is a decision the agent will make differently every run.
4. **Every step ends in something observable.** A command and an exit code, a file, a verdict,
   a blocker. "Understand the story" is not a step; "every acceptance criterion has a case with
   a trace id, or the run stops" is.
5. **Short enough to hold.** The main path is under 90 lines. Detail that only some runs need
   goes in a skill, and the skill is loaded when the run needs it, not before.
6. **The gate is stated once.** It lives in `AGENTS.md`. An agent file that restates it has
   created a second place for it to drift.
7. **Examples name themselves.** The handoff block in an agent file carries that agent's own
   name, so a copy-paste from another file shows up as a mismatch.

## The shape of a skill

1. **A description with a trigger.** Same rule as an agent: what it does, then when to use it.
   This is the line that decides whether the skill is loaded at all.
2. **A short main path, and references only when earned.** Under 200 lines. A skill that needs
   more has a section that some runs do not need, and that section is the one to cut.
3. **Real facts, not domain filler.** The value is the fact which changes a decision: the
   framework's retry semantics, the specific way a device test hangs, the exact shape of the
   handoff. A page of general advice about testing is a page the model already has.
4. **Say when the skill is thin.** If it covers one framework version, or one path through the
   tool, the file says so. An agent that knows the limits of its own guidance asks instead of
   inventing.

## What is checked

`npm run instructions` enforces:

| rule | why |
| --- | --- |
| every agent description carries a trigger and stays under 240 characters | the description is the router |
| every skill description carries a trigger | same |
| an agent body is under 90 lines, a skill under 200 | the main path has to fit in a working context |
| the gate is not restated inside `src/agents/` | one statement, one place to change |
| every agent's handoff example names that agent | a copied example is a lie about who is reporting |

The rest is what a reviewer reads for: whether a step is observable, whether the default is
named, whether a sentence would change a decision.

## When you add a skill

1. Write the description first. If you cannot say when the skill applies in one sentence, the
   skill is not one thing yet.
2. Write the smallest version that changes a decision, and check it against a real task.
3. Add it to the agent that needs it in `src/agents/`, then run `npm run check`. The build
   refuses a skill that no agent names.
4. If it came from outside this repo, `CONTRIBUTING.md` says what has to be recorded with it:
   source, commit, licence, and the notice.
