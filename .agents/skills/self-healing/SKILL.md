---
name: self-healing
description: The heal loop: detect drift, propose one change, verify on the live page, prove the test still bites, record the heal. Use whenever a selector or wait breaks.
---

# Healing without weakening

Healing exists for one case: the app moved and the test is still right. Every other case is
a defect or a bad test, and healing those is how a suite becomes decorative.

## The loop

```
failure
  -> classify: drift | defect | bad test          (qa-triage)
  -> drift:    propose ONE change, name what drifted
  -> verify:   open the page/endpoint, confirm the new hook exists and is unique
  -> prove:    reintroduce the defect, the test must fail for the original reason
  -> record:   rqa review add --kind heal ...
```

## Deterministic fallbacks, not guesses

A selector map with ordered fallbacks is auditable:

```json
{"total": ["[data-testid=order-total]", "[aria-label='Order total']", "#order-total"]}
```

On a break, walk the list, log loudly which one worked, and write
`reports/heal-report.json` with `{test, from, to, at}`. A model guessing at the DOM cannot
be reviewed; a list the team controls can.

## After two attempts on the same failure

Stop and write the reflection before a third: the failure fingerprint, the assumption that
was wrong, what you compared, what you changed in the approach, the command that proves it,
and the outcome. `rqa review add --kind heal` refuses a third heal on the same fingerprint
with an unchanged assumption, because a heal without a changed assumption is a retry.

## The proof step

```bash
node harness/cli.mjs audit --cwd . --suite "npx playwright test -g 'order total'" \
  --mutations qa/mutations.json
```

The healed test must still catch its mutation. If the mutation now survives, the heal
weakened the test: revert it and report the drift as unresolved.

## Rules

- One change per heal. A diff that also renames things cannot be reviewed.
- Never delete an assertion, loosen an equality, widen a tolerance, or add a retry.
- Same selector drifted twice in a month: the hook is wrong. Propose a stable one.
- Every heal goes in the ledger with what drifted and why. A heal that is not recorded did
  not happen.
