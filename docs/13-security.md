# Security

Security is a set of **kinds**, not one pass. Each kind names the tools that can answer it,
and a kind that could not run is a gap in the report, not a clean result.

```bash
node harness/cli.mjs security scan
node harness/cli.mjs security scan --kinds secrets,static,deps
node harness/cli.mjs security scan --target https://staging.example.com
```

```
GAP     secrets    -          no scanner installed for secrets (gitleaks, trufflehog)
GAP     static     -          no scanner installed for static (semgrep, bandit)
GAP     deps       npm        npm needs package-lock.json in this directory
...
6 of 6 kinds did not run: secrets, static, deps, container, iac, dynamic. That is a gap in
the report, not a clean result.
```

That output is from a machine with no scanners installed. It is the honest state of that
machine, and it is what the command is for: a security gate that silently does nothing is the
same false green the audit exists to catch, in a different coat.

## Kinds, tools, and what a gap means

| kind | tools it looks for | if none is installed |
| --- | --- | --- |
| secrets | gitleaks, trufflehog | gap: nothing has looked at the tree for credentials |
| static | semgrep, bandit | gap: no pattern analysis of the code |
| deps | npm audit, osv-scanner, pip-audit | gap: no known-CVE check on dependencies |
| container | trivy | gap: the image build is unexamined |
| iac | checkov, hadolint | gap: Dockerfiles and infrastructure are unexamined |
| dynamic | nuclei (needs `--target`) | gap, unless a running target was given |
| manual | the agent, reading routes | never a gap, but never a scanner result either |

## In the gate

A task can require it:

```json
{ "id": "security", "type": "security-scan", "kinds": ["secrets", "static", "deps"], "weight": 2 }
```

- every requested kind must actually run, or the check fails and each missing kind becomes a
  finding named `security kind not run: <kind>`;
- any findings from a scanner fail the check;
- `"allowMissing": true` is the only way to pass with a gap, and it has to be written in the
  task file where a reviewer can see the decision.

`rqa security scan` exits 1 when a scanner found something, 2 when a kind could not run, 0
only when every requested kind ran and came back clean.

## The manual surface

No scanner finds broken authorization. `qa-security` reads the routes and asks, for each one:
who may call it and where that is enforced; what another user's id in the path returns; what
the 404 and the 403 reveal; what the request body can reach (SQL, shell, template, redirect);
and whether the endpoint that costs money or sends mail is rate limited.

## Supply chain

Lockfile committed and used by the install step; a new dependency checked for maintenance and
for being a typosquat of the name you meant; CI actions pinned by major at least; secrets
referenced in CI, never echoed, never in a log.

## What this repo does not do

It does not install scanners for you, and it does not claim a scan it did not run. Installing
gitleaks and semgrep is one line each on most machines, and the day they are installed, the
gaps close and the report says so.
