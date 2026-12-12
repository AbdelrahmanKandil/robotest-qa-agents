# Integrations

The squad reads the story where it lives, writes results where the team looks, and reads a
design as a source of truth. Every one of those is an adapter with **two transports**:

1. **MCP**, when the host (Claude Code, Codex, Cursor, Antigravity, OpenCode) has authorised
   the server. For OAuth servers that authorisation belongs to the host, not to us.
2. **API**, with a token from `.env`, which is the path that works in CI and on a machine
   where the MCP server is not configured or is down.

The harness tries MCP first, falls back to the API, and on failure prints every transport it
tried and every credential it needed. "Integration failed" is not an error message.

```bash
node harness/cli.mjs integrations check                 # what is configured, what is missing
node harness/cli.mjs integrations test --provider jira --story PROJ-42
node harness/cli.mjs pull --story PROJ-42               # writes .qa/stories/PROJ-42/story.{json,md}
node harness/cli.mjs pull --design https://www.figma.com/design/<key>/...?node-id=12-34
node harness/cli.mjs push --provider xray --story PROJ-42 --cases <cases.json> --run <report.json> --execute
```

## Login, per provider

| provider | role | MCP | API credential |
| --- | --- | --- | --- |
| Jira Cloud | tracker | `https://mcp.atlassian.com/v2/mcp`, OAuth in the host | `JIRA_BASE_URL`, `JIRA_EMAIL`, `JIRA_API_TOKEN` (basic auth) |
| Azure DevOps | tracker | `npx -y @azure-devops/mcp <org>`, Microsoft sign-in | `AZURE_DEVOPS_ORG`, `AZURE_DEVOPS_PROJECT`, `AZURE_DEVOPS_PAT` |
| ClickUp | tracker | `https://mcp.clickup.com/mcp`, OAuth | `CLICKUP_TOKEN` (raw in the Authorization header) |
| Linear | tracker | `https://mcp.linear.app/mcp`, OAuth | `LINEAR_API_KEY` |
| GitHub Issues | tracker | GitHub's MCP server, OAuth | `GITHUB_TOKEN`, `GITHUB_REPO` |
| Xray Cloud | test management | — | `XRAY_CLIENT_ID`, `XRAY_CLIENT_SECRET` **plus** Jira basic auth: a Test is a Jira issue |
| Zephyr Scale | test management | — | `ZEPHYR_TOKEN`, `JIRA_PROJECT`, `ZEPHYR_FOLDER_ID` |
| Azure Test Plans | test management | via Azure DevOps MCP | `AZURE_DEVOPS_PAT`, `AZURE_PLAN_ID`, `AZURE_SUITE_ID` |
| ClickUp | test management | `https://mcp.clickup.com/mcp` | `CLICKUP_TOKEN`, `CLICKUP_LIST_ID` |
| Figma | design | remote `https://mcp.figma.com/mcp` (OAuth, no desktop app), or desktop `http://127.0.0.1:3845/mcp` (needs Figma Desktop open and a Dev/Full seat) | `FIGMA_TOKEN` (`file_read`) |

`.env.example` holds the shape. `.env` is gitignored, real environment variables win over it,
and no secret is ever written into the repo, a report or a log.

## What has actually been exercised

This column is the one that matters, so it is per transport, not per provider:

| provider | MCP transport | API transport | against a live vendor |
| --- | --- | --- | --- |
| Jira | client implemented (initialize + tools/call), exercised against a mock server | read implemented, exercised against a mock server | **no** |
| Azure DevOps | implemented, no mock yet | read implemented, not exercised | **no** |
| ClickUp | implemented, no mock yet | read implemented, not exercised | **no** |
| Linear | implemented, no mock yet | read implemented, not exercised | **no** |
| GitHub | implemented, no mock yet | read implemented, not exercised | **no** |
| Xray | — | `pushPlan` creates Test issues over HTTP, exercised against a mock Jira; `pushResults` written to the documented shape | **no** |
| Zephyr | — | written to the documented shape, not exercised | **no** |
| Azure Test Plans | — | written to the documented shape, not exercised | **no** |
| ClickUp | — | written to the documented shape, not exercised | **no** |
| Figma | client implemented; remote URL and desktop URL both from Figma's docs | `getFile` + frame-to-facts implemented, facts function unit-tested | **no** |

"Exercised against a mock" means a real HTTP request to a local server that answers like the
vendor: the transport code runs, the auth header is sent, the response is parsed. It does not
mean the vendor accepted anything. Nothing here has been run against a production tenant, and
`integrations check` says so on every run.

## Why the payload seam stays

Each tracker models tests differently, and the differences are not cosmetic:

| provider | the unit | what breaks first |
| --- | --- | --- |
| Xray | Test issue / Test Execution / Test Run | the Test issue type must exist in the project |
| Zephyr Scale | Test Case in a folder / Test Cycle / Test Result | the folder id is required |
| Azure Test Plans | Test Case work item / Suite / Run | steps are XML inside a work item field |
| ClickUp | task per case / list per run | status is a custom field |

`push` builds the payload, shows it, and only sends with `--execute`. The agent never branches
on the provider; adding a sixth target is one file in `harness/lib/trackers/`.

## Figma as a source of truth

`qa-design` turns a frame into facts a suite can assert: the exact copy, the controls, the
states the designer drew. Not pixels, not screenshots. `pull --design` fetches the document
tree and `factsFromNode` walks it; the agent decides which facts are worth asserting and which
are placeholders.

## Adding the network call for a new provider

1. Add `harness/lib/providers/<id>.mjs` (or `trackers/<id>.mjs`) with `login`, `env`, `mcp`,
   and the two functions the role needs.
2. Register it in `harness/lib/integrations.mjs`.
3. Add a mock-server test: real HTTP, fake vendor. Then, when you run it against a real
   tenant, change the "live vendor" column above to the date and instance. Until then it
   stays "no".

## The browser fallback, last

When MCP is unavailable and the API call fails, an adapter can drive the tracker's own UI with
Playwright, the way a person would. It is the last resort, and it is **off by default**:

```json
"integrations": {
  "tracker": { "provider": "jira",
               "browser": { "enabled": true, "url": "https://your-site.atlassian.net" } }
}
```

Order is always MCP, then API, then browser. A failure names all three, in that order, so the
report says which ones were tried and why each did not work.

**What it costs.** A UI path is slower, breaks when the layout changes, and is the wrong choice
on a client workspace whose tracker looks different from yours. That is why it is opt-in per
provider rather than something that fires when an API key expires.

**Session reuse, not a login per call.** The first run signs in with `JIRA_UI_USER` and
`JIRA_UI_PASS` from `.env`, verifies with a landmark element, and saves the browser state to
`.auth/<provider>.json`. That file is a bearer token: gitignored, never opened, never printed,
one per environment. Later calls reuse it, and a rejected session means a re-login, not a
retry loop.

**A read through the UI is honest.** The result says `transport: browser`, and every report line
adds "through the UI, slower and more fragile than the API".

**A write through the UI is a claim until it is read back.** The UI can accept a change the API
would have rejected, or apply it differently. So a browser write calls `writeAndVerify`: do the
write, read the result back, and only report success when the read shows the change. Anything
else reports `write NOT verified` and the run treats it as a failure, not a warning.

**What this repo has actually run:** the transport, the session save, the ordering and the
read-back rule are implemented and unit-tested (including the two failure paths: not enabled,
and Playwright missing). No browser path has been driven against a live tracker, because
Playwright is not installed in this build environment. `integrations check` and the docs table
say so.
