---
name: appium
description: Mobile test mechanics: capabilities, accessibility ids, gestures, device farms, and the failures that only appear on a real device. Use when the test runs on a device or an emulator, with the mobile specialist.
---

# Appium and mobile tests that survive a device farm

## Capabilities are the environment

```json
{"platformName":"Android","appium:platformVersion":"14","appium:deviceName":"Pixel 7",
 "appium:app":"/apps/app-debug.apk","appium:noReset":false,
 "appium:automationName":"UiAutomator2"}
```

Pin them in one file. A capability difference between local and CI is the most common
"works on my machine" in mobile.

## Locators

`accessibility id` first (`~login`), then resource id, then platform predicates. XPath on
mobile is slow and brittle; treat it as a review finding.

## Gestures

Use W3C actions or the platform scroll (`mobile: scroll`, `mobile: swipe`). A tap at fixed
coordinates is a different tap on a different screen and a guaranteed flake on a farm.

## The failures only a device shows

- permission dialogs on first launch, and the OS remembering them differently per run;
- the keyboard covering the element you want to tap;
- safe areas and notches moving a button off screen;
- an app crash on launch, where the test hangs instead of failing.

Check `adb logcat` / device console before the test log when a run hangs.

## Rules

- Reset app state explicitly; do not rely on a fresh install.
- One assertion of intent per test; screenshot on failure with the device name.
- Prefer a small, fast smoke set on every PR and the full matrix nightly.
- If the flow needs a real payment sheet or a native dialog you cannot automate, say so and
  cover it manually. A fake pass is worse than a documented gap.
