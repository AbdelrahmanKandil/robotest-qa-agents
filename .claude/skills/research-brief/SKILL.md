---
name: research-brief
description: Answer one testing question from primary sources and hand back a citable brief. Use when a contract, a standard or a framework behavior is unknown.
---

# A research brief that is worth reading

## Shape

```markdown
# Question
Does the payments API rate limit per key or per account?

## Answer
Per key, 100 requests per minute, 429 with Retry-After. (vendor docs, 2026-11-04)

## Evidence
- <url> "Each API key is limited to 100 requests per minute." (section: Rate limits)

## Not confirmed
Whether the limit is shared across sandbox and production. Would need a test key and a
burst; the docs do not say.

## Consequence for the test
Assert 429 and the presence of Retry-After after 100 calls. Do not assert an exact reset
time; the docs do not promise one.
```

## Rules

- Primary sources: vendor docs, the spec, the RFC, the library source. A blog post is a
  lead to verify, not an answer.
- Check the version in use, not the version you remember. API behavior changes quietly.
- Quote the sentence you relied on. A link alone is not evidence.
- Two sources that disagree is a finding to report, not an average to compute.
- Time-box: 10 minutes or 8 sources, then report what you have and what is missing.
- If only a person can answer, say who and what to ask. That is a finished brief.
