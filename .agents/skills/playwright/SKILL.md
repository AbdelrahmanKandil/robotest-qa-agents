---
name: playwright
description: Playwright idioms that keep a suite deterministic: role locators, web-first assertions, fixtures, projects, trace. Use when the suite is Playwright, with the Playwright specialist.
---

# Playwright, the parts that decide whether a suite is stable

## Locators

```js
page.getByRole('button', { name: 'Place order' })   // first choice
page.getByLabel('Email')                             // forms
page.getByTestId('order-total')                      // when nothing semantic exists
page.locator('.cart > div:nth-child(2)')             // review finding
```

A `strict mode violation` means the locator matched more than one element. Fix the locator.
`.first()` is not a fix, it is a coin flip that hides the second match.

## Waiting

```js
await expect(page.getByTestId('total')).toHaveText('22.95');   // retries until timeout
expect(await page.getByTestId('total').textContent()).toBe('22.95'); // does not retry
```

The second form is the single most common source of Playwright flake. Assertions must be
web-first. `waitForTimeout` in a test is a defect with a delay.

## Fixtures

```js
export const test = base.extend({
  order: async ({ request }, use) => {
    const res = await request.post('/orders', { data: { items: [{ sku: 'B1', qty: 2 }] } });
    await use(await res.json());
  },
});
```

A fixture creates its own data, so the test runs alone and in any shard.

## Projects and sharding

```js
projects: [{ name: 'chromium', use: devices['Desktop Chrome'] }]
```

One project per browser, not one test per browser. `--shard=1/4` works only when tests are
independent: no shared user, no shared order, no serial mode.

## Debugging

```bash
npx playwright test --grep "order total" --debug
npx playwright show-trace test-results/<test>/trace.zip
npx playwright codegen https://example.com
```

Trace on first retry, not on every run. A trace you never open is storage cost.

## Evidence

```js
export default defineConfig({
  use: { screenshot: 'on', trace: 'retain-on-failure', video: 'retain-on-failure' },
  reporter: [['json', { outputFile: 'reports/results.json' }], ['html', { open: 'never' }]],
});
```

A screenshot for every test, a trace and a video only for the ones that fail. The JSON report
carries the attachments, so `rqa evidence collect` can index them per test without guessing.

## Session reuse

Log in once, verify with a landmark that only exists when authenticated, save the state, and
reuse it. Never verify by URL.

```js
// once
await page.goto('/login');
await page.getByLabel('Email').fill(user);
await page.getByLabel('Password').fill(pass);
await page.getByRole('button', { name: 'Sign in' }).click();
await expect(page.getByTestId('account-menu')).toBeVisible();   // the landmark
await page.context().storageState({ path: `.auth/${env}-${user}.json` });

// later runs
test.use({ storageState: `.auth/${env}-${user}.json` });
```

The saved file is a bearer token: keep `.auth/` gitignored, never open it, never print it, and
keep one file per environment and per user. Do not build renewal machinery; a re-login is
cheap.

## Rules

- No `page.waitForTimeout`, ever.
- No `networkidle`: it is a guess about when the app is done.
- Assertions in the test, not in a helper that swallows the failure.
- Snapshot tests only for content that is a contract, and reviewed when they change.
