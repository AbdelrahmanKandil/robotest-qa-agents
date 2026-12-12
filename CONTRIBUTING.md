# Contributing

## The one rule

Edit `src/`. Generated files (`.claude/`, `.codex/`, `.cursor/`, `.agents/`, `.opencode/`,
`AGENTS.md`) are outputs. `npm run check` fails if they are stale, so a hand edit shows up
immediately.

## Before you open a PR

```bash
npm run check      # build --check, verify (schema), code standard, prose, node:test, docs
node tools/verify.mjs   # add --cli checks when the CLIs are installed
```

`npm run check` must pass with no API keys and no network.

The code you add follows [content/20-code-standard.md](content/20-code-standard.md). `npm run code`
checks the parts a program can check; the rest is what a reviewer reads for. `npm run prose`
fails on the writing tells the standard names: an em dash, a word that says nothing, a phrase
that pads a claim.

## Adding a test

Nothing else to update. The test count is deliberately not written down anywhere, so adding a
test needs no README or docs edit and `npm run check` will not ask for one.

## Changing an agent

Adding or removing an agent **does** need a docs edit: the count in `README.md` and
`content/09-pipeline.md`, and the core table in `README.md`. The build derives those numbers from
`src/agents/` and fails when a stated one disagrees with the tree. It checks the numbers that
are written down; it never demands that a number exist, so prose can drop a count without
breaking anything.


- Keep the description to one sentence: it is the router, and every tool pays for it in
  context.
- Keep the contract block at the top of the file intact. Seven fields, and the sentence that
  says a prompt cannot remove a phase. `node tools/verify.mjs` fails without them.
- Say what the agent may **not** do. That sentence is what keeps the team honest.
- If you change a prompt, say in the PR which failure mode it prevents. "Reads better" is
  not a reason.

## Changing an adapter

1. Cite the vendor documentation you are following, with the date.
2. Add or update the schema check in `tools/verify.mjs`.
3. Add a CLI check if the tool has an offline loader. If it does not, update the
   "verified how" column in `content/04-adapters.md` to say so.

An unverified adapter described as working is the worst thing this repo could ship.

## Adding a mutation

Mutations live next to the code they break. A good one is small, behavioral, valid, and
outside the tests. Include the assertion that would catch it in the PR description.

## Code style

- Node 20+, ESM, no runtime dependencies. The harness must run on a machine with nothing
  installed but Node.
- Comments explain *why*, not *what*. If a line needs a paragraph, it probably needs to be
  two lines.
- Errors are loud. A silent fallback in a scoring path is a false green waiting to happen.
