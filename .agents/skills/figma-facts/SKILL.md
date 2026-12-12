---
name: figma-facts
description: Turn a Figma frame into expected UI facts (copy, controls, states) a suite can assert, and know which Figma transport answered. Use when a design is the source of truth for a screen.
---

# From a frame to facts a test can hold

## Fetch

```bash
node harness/cli.mjs pull --design https://www.figma.com/design/<fileKey>/Name?node-id=12-34
```

Transport order, same rule as the trackers:

1. **MCP, remote**: `https://mcp.figma.com/mcp`, OAuth, no desktop app. This is Figma's
   recommended server and the one to use when the host supports it.
2. **MCP, desktop**: `http://127.0.0.1:3845/mcp`, only while Figma Desktop is open with the
   Dev Mode server enabled, and only on a paid plan with a Dev or Full seat.
3. **API**, with `FIGMA_TOKEN` (personal access token, `file_read` scope) against
   `https://api.figma.com/v1/files/:key`. This is the path that works in CI, unattended.

The command prints which transport answered. If neither works it names both and the missing
credential, and that is the message you report.

## Turn the tree into facts

| from the frame | the fact |
| --- | --- |
| a TEXT node | the exact string, asserted as text |
| a component instance named `Button/Primary` with text | a button with that label exists and is enabled |
| variants of one component | the states that must exist: empty, loading, error, success |
| a list with 3 items | the list renders N items, or the empty state at N=0 |
| a field with a label and a placeholder | the field is labelled, and the label is that string |

## Not a fact

- pixel positions, spacing, colors, shadows;
- hover and focus styling (that is a design review, not a suite);
- anything the frame does not show: server error copy, timings, permissions.

## Why this is worth an agent

A design is a written-down expectation. When the copy in the frame and the copy in the test
disagree, someone has to decide which is right, and that decision is cheaper before the test
is written than after it fails in CI. That is the whole job: convert the frame into
assertions a person can disagree with.
