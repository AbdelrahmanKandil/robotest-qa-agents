---
name: security-review
description: Run every kind of security check that can run, report the kinds that could not, and cover the manual surface the scanners miss. Use before any change that touches auth, data or infrastructure.
---

# Security, by kind, with the gaps named

## Run what exists

```bash
node harness/cli.mjs security scan --kinds secrets,static,deps,container,iac
node harness/cli.mjs security scan --target https://staging.example.com   # dynamic
```

Output is a table of `ran` / `ERROR` / `GAP` per kind. Exit 1 when a scanner found
something, 2 when a kind could not run. A `GAP` is never a pass.

## The gap rule

| what happened | what you write |
| --- | --- |
| scanner ran, clean | `static: semgrep, 0 findings` |
| scanner ran, found things | the count, the file, the rule id |
| scanner missing | `secrets: GAP, gitleaks/trufflehog not installed` |
| scanner errored | the error line, and that the kind is therefore unproven |

Put gaps at the top of the findings list, because a report that says "security: clean" while
half the kinds never ran is the same false green the audit exists to catch.

## The manual surface

Scanners do not find broken authorization. For every route:

- who may call it, and where that is enforced (not in the UI);
- another user's id in the path (IDOR);
- what the 404 and the 403 reveal about existence;
- what the body can reach: SQL, shell, template, redirect;
- rate limiting on anything that costs money or sends mail.

## Supply chain

- Lockfile committed, and the install step uses it.
- New dependency: maintained, and not a typosquat of the name you meant.
- CI actions pinned by major at least.
- Secrets in CI referenced, never echoed, never in a log.

## Reporting

Severity by exploitability and blast radius, not by scanner label. A leaked test key in a
public repo is critical; a medium CVE in a dev-only dependency is low. Say which.
