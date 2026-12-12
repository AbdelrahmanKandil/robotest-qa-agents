---
name: cypress
description: Cypress chaining, retry-ability, network stubbing and the places Cypress cannot go. Use when the suite is Cypress, with the Cypress specialist.
---

# Cypress: retry-ability is the whole game

## Chaining and retries

```js
cy.get('[data-testid=total]').should('have.text', '22.95');   // retries
cy.get('[data-testid=total]').then(($el) => { expect($el.text()).to.eq('22.95'); }); // does not
```

Anything inside `.should()` retries until timeout. Anything pulled out with `.then()` and
asserted later does not. Most Cypress flake is an assertion in the wrong place.

## Network

```js
cy.intercept('POST', '/orders', { statusCode: 201, body: { id: 'O1', total: 22.95 } }).as('order');
cy.get('[data-testid=place-order]').click();
cy.wait('@order').its('response.statusCode').should('eq', 201);
cy.get('[data-testid=total]').should('have.text', '22.95');
```

Intercepting is how you test error and empty states deterministically. Asserting the
interception alone asserts your own mock, not the app.

## Sessions

```js
cy.session('admin', () => { cy.login('admin@example.com'); });
```

Logging in through the UI in every test is the most common cause of a slow Cypress suite.

## Where Cypress stops

- A second origin needs `cy.origin()`; a real popup or a payment redirect is a Playwright
  test. Saying that out loud is the right answer, not a workaround.
- Multi-tab flows are not supported.
- `cy.wait(2000)` is a defect: wait on an alias or an assertion.

## Rules

- One assertion of intent per test; the failure should name the behavior.
- Custom commands for repeated flows, typed, in `support/commands.ts`.
- Isolate data per test, or the suite can never run in parallel.
