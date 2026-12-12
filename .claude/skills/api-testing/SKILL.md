---
name: api-testing
description: What an API test should assert: contract, schema, status semantics, side effects, idempotency, auth boundaries. Use when a test touches an HTTP or gRPC endpoint, with the API specialist.
---

# API tests that catch real defects

## The assertion set for one endpoint

```js
const res = await post('/orders', { items: [{ sku: 'B1', qty: 2 }] });
assert.equal(res.status, 201);
assert.equal(res.body.total, 22.95);              // from the price list, by hand
assert.equal(res.body.discount, 3.75);
assert.match(res.headers.location, /^\/orders\/O\d+$/);
const after = await get('/books/B1');
assert.equal(after.body.stock, 3);                // the side effect
```

Status is the cheapest assertion and the least informative. The value, the side effect and
the semantics are the test.

## Status semantics

| code | means | what to assert |
| --- | --- | --- |
| 201 | created | `Location`, body matches what was created |
| 400 vs 422 | malformed vs semantically invalid | the field is named in the error |
| 401 vs 403 | not authenticated vs not allowed | both, separately |
| 404 | absent, and not leaking existence | same body for absent and forbidden if that is the policy |
| 409 | conflict | the state did not change |
| 429 | rate limited | `Retry-After` present |

## Idempotency

Call the create twice with the same key: one resource, same response. Call the delete
twice: 204 then 404 (or 204 twice, if that is the contract), and say which the contract
promises.

## Contract

Validate against the published schema, not the current response:

```bash
npx schemathesis run openapi.json --base-url http://localhost:3000
```

A schema test that reads the schema from the server you are testing proves nothing.

## Data

Create in the test, delete in teardown. Shared fixtures make the suite order-dependent and
the failures unreadable.

## Rules

- Never assert `status === 200` as the only check on a business rule.
- Never assert a timestamp you did not control.
- Assert the error body's `code`, not its prose.
