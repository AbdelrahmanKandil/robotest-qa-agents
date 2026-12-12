---
name: tracker-search
description: Find a story, its comments, links and history in Jira, Azure DevOps, ClickUp, Linear or GitHub, using the configured provider. Read-only. Use when the story lives in a tracker rather than in the repo.
---

# Searching the tracker

The provider is configuration (`integrations.tracker` in `qa.config.json`); the query is
the work.

## Where the truth lives

1. the description (what was asked);
2. the comments (what changed, what was decided, what was rejected);
3. the links (what this blocks, what blocks it);
4. the history (who moved it, when, and why if they said).

A story read without its comments is a story from last week.

## Per provider

| provider | read a story | search |
| --- | --- | --- |
| Jira | `acli jira workitem view PROJ-42 --json` or the Atlassian MCP `getJiraIssue` | `acli jira workitem search --jql "text ~ \"refund\""` |
| Azure DevOps | `az boards work-item show --id 42 --output json` | `az boards query --wiql "..."` |
| ClickUp | the ClickUp MCP `clickup_get_task` | `clickup_search` |
| Linear | `linear issue view PROJ-42 --json` | `linear issue query` |
| GitHub | `gh issue view 42 --json title,body,comments` | `gh issue list --search` |

If the configured provider's CLI or MCP server is not installed, say which one is missing
and which env var it needs. Do not invent a story.

## Output

Structured, timestamped, quoted:

```json
{"key":"PROJ-42","title":"...","status":"In Progress","description":"...",
 "acceptance":["..."],"comments":[{"author":"...","at":"...","body":"..."}],
 "links":[{"type":"blocks","key":"PROJ-40"}],"source":"jira","fetched_at":"2026-12-12T09:10:00Z"}
```

## Rules

- Quote requirements verbatim. Label anything you paraphrase as a summary.
- Return five keys with one line each for a free-text question, not a dump.
- Read-only. Writes belong to `qa-tracker-push`.
