# How the code in this repository is written

The repo asks you to trust a number. So the code that produces the number has to be readable
in one sitting, and it has to be the same code you read as the code that ran.

This page is the standard for `harness/`, `tools/`, `pocket/` and `tests/`. The agents and
skills under `src/` are content and follow their own rules.

## The layers

| Path | What it is | May import | May print |
| --- | --- | --- | --- |
| `harness/` | the shipped CLI and its libraries | Node built-ins, `harness/` | `cli.mjs` and `commands/` only |
| `harness/lib/` | the logic: audit, score, ledger, adapters | Node built-ins, `harness/lib/` | never |
| `tools/` | repo maintenance: build, verify, brand, site | Node built-ins, `tools/`, `harness/lib/` | yes |
| `pocket/` | the phone wrapper, shipped on its own | Node built-ins, `pocket/` | yes |
| `tests/` | the suite | anything | yes |

A layer may not reach upward. `harness/lib/` never imports from `tools/`, and nothing outside
`tests/` imports `tests/`.

## The rules

1. **One file, one job.** A module over 400 lines gets split, or it gets a reason written down
   in this page. `harness/cli.mjs` is 100 lines of flag parsing and dispatch; each command
   group is a file under `harness/commands/`.
2. **A library never prints and never exits.** `harness/lib/` returns data or throws. The CLI
   decides what a failure looks like and what code the process exits with. That is what makes
   the harness testable without spawning a process.
3. **A command returns an exit code.** `harness/commands/*.mjs` end with `return 0`, `return 1`
   or `return 2`. Only `cli.mjs` calls `process.exit`.
4. **An entry script proves it is the entry.** Use `isEntry(import.meta.url)` from
   `tools/lib.mjs`. The shorter form, comparing `import.meta.url` to a hand-built `file://`
   string, is always true on Linux, so importing the module runs its command line. That bug
   shipped once: importing `tools/badges.mjs` from build and verify re-ran the badge check
   inside both.
5. **ESM only.** `require` appears once, behind `createRequire`, in the module that owns the
   one optional dependency (`harness/lib/browser.mjs` and Playwright).
6. **No dependencies.** No `dependencies`, no `devDependencies`. Node 20 built-ins, and that
   is the whole list. A tool that needs a package is a tool that will not run in a locked-down
   CI, which is where this harness is meant to run.
7. **Errors name the input.** `throw new Error('audit: no mutations file at qa/mutations.json')`
   beats `throw new Error('ENOENT')`. The CLI prints one line to stderr and exits 2 for a usage
   error, 1 for a failed check.
8. **A score never reads the clock.** The trust score, the verdict and the handoff parse are
   functions of their inputs. Two runs over the same bytes give the same number, or the number
   means nothing.
9. **Generated files say so on line one** and are never edited by hand. `npm run build` and
   `npm run docs` write them, and `npm run build -- --check` fails when a copy has drifted.
10. **Comments explain a decision.** The line that is obvious gets no comment. The line that
    exists because something broke gets the reason, in one sentence, next to it.

## What is checked

`npm run code` runs `tools/check-code.mjs`, which enforces rules 1 to 8 and 9's drift check.
It also checks that every module parses, that the import graph has no loop, and that the
review ledger's writers and the audit's readers agree on the file format.

The rest needs a reader:

- Whether a name says what the function does.
- Whether a comment explains a decision or narrates the code.
- Whether a test asserts the outcome or only the evidence of the outcome.
- Whether a change is the smallest change that satisfies the request.

## Before a change is called done

1. The change traces to one request, one failing test, or one defect. Not to tidiness.
2. The smallest version that satisfies it was written first. No speculative options, no
   abstraction with one caller.
3. A test failed before the change and passes after it. If it could not run here, the report
   says which command should have failed, why it could not run, and what is still unproven.
4. `npm run check` passes: build, verify, tests, docs.
5. Refactoring and feature work are separate commits. A refactor keeps the tests green the
   whole way through, and says in the message what it did not change.

Rules 1 to 8 are the ones this repo can enforce on itself. Rule 3 of the last list is the one
that keeps the trust score honest: a claim without a command and an exit code is a claim.
