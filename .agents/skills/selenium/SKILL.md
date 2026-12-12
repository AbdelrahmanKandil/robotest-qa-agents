---
name: selenium
description: Selenium and WebDriver mechanics that remove the classic flakes: explicit waits, page objects, driver lifecycle, stale elements. Use when the suite is Selenium or raw WebDriver, with the Selenium specialist.
---

# Selenium: the flakes and their fixes

## Waits

```python
WebDriverWait(driver, 10).until(
    EC.element_to_be_clickable((By.CSS_SELECTOR, "[data-testid=place-order]"))
).click()
```

- Mixing `implicitly_wait` with explicit waits produces unpredictable timeouts. Pick
  explicit waits and set implicit to 0.
- `presence_of_element_located` before a click is the classic bug: present is not clickable.
- `time.sleep` is a bet on machine speed. Delete it and wait on the condition.

## Page objects

Locators live in the page object, intent lives in the test. When the DOM moves you edit one
file, and the diff says what moved.

```python
class CheckoutPage:
    total = (By.CSS_SELECTOR, "[data-testid=total]")
    def total_text(self):
        return self.wait.until(EC.visibility_of_element_located(self.total)).text
```

## Driver lifecycle

One driver per test, `quit()` in teardown even on failure. Headless in CI with a fixed
window size: `--window-size=1440,900`, because layout-dependent tests fail at 800x600.

## Stale elements

`StaleElementReferenceException` means the DOM re-rendered under the reference. Re-find the
element and retry the interaction once; if it happens twice, the page is re-rendering and
the test should wait for the render to settle.

## Grid and parallel

`pytest-xdist` by class, not by method, unless the driver is per-test. A shared driver
across workers is the reason a suite "works locally".

## Rules

- No XPath built from text for anything that can be labelled.
- No retry decorator around a whole test: it hides the flake instead of naming it.
- Screenshot on failure, in teardown, with the test name in the filename.
