import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { createRequire } from 'node:module';

// The last resort: drive the tracker's own UI like a person. Opt-in per provider, because a
// client workspace has a different layout and a fallback that fires unexpectedly is worse than
// a clear failure. A UI result always says it went through the UI, and a UI write is only
// reported as done after the result is read back.
const require = createRequire(import.meta.url);

export class BrowserUnavailable extends Error {}

export function browserConfig(config, role) {
  const b = config.integrations?.[role]?.browser;
  return b && b.enabled ? b : null;
}

export async function browserTransport({ provider, config, role, action, params = {}, cwd, log = () => {} }) {
  const cfg = browserConfig(config, role);
  if (!cfg) throw new BrowserUnavailable(`browser fallback is not enabled for ${role}; set integrations.${role}.browser.enabled in qa.config.json`);
  let playwright;
  try { playwright = require('playwright'); }
  catch { throw new BrowserUnavailable('browser fallback needs playwright installed (npm i -D playwright && npx playwright install chromium)'); }
  if (!cfg.url) throw new BrowserUnavailable(`browser fallback for ${role} needs integrations.${role}.browser.url`);

  const statePath = join(cwd, '.auth', `${provider.id}.json`);
  const browser = await playwright.chromium.launch({ headless: cfg.headless !== false });
  const context = await browser.newContext(existsSync(statePath) ? { storageState: statePath } : {});
  const page = await context.newPage();
  try {
    if (!existsSync(statePath)) {
      const user = process.env[`${provider.id.toUpperCase()}_UI_USER`];
      const pass = process.env[`${provider.id.toUpperCase()}_UI_PASS`];
      if (!user || !pass) throw new BrowserUnavailable(`no saved session for ${provider.id} and no ${provider.id.toUpperCase()}_UI_USER/_UI_PASS in .env`);
      await page.goto(cfg.url);
      await page.getByLabel(cfg.login?.userLabel ?? 'Email').fill(user);
      await page.getByLabel(cfg.login?.passLabel ?? 'Password').fill(pass);
      await page.getByRole('button', { name: cfg.login?.submit ?? 'Sign in' }).click();
      await page.getByTestId(cfg.login?.landmark ?? 'app-root').waitFor();
      mkdirSync(join(cwd, '.auth'), { recursive: true });
      await context.storageState({ path: statePath });
      log(`saved session for ${provider.id} in .auth/ (gitignored, it is a bearer token)`);
    }

    const impl = provider.browser?.[action];
    if (!impl) throw new BrowserUnavailable(`${provider.id} has no browser implementation for ${action}`);
    const result = await impl({ page, cfg, params });
    return { transport: 'browser', verified: false, note: 'through the UI: slower and more fragile than the API', ...result };
  } finally {
    await context.close();
    await browser.close();
  }
}

// A UI write is only done when reading it back shows the change. Anything else is a claim.
export async function writeAndVerify({ page, write, readBack, expect }) {
  await write();
  const seen = await readBack();
  const ok = expect(seen);
  return { verified: ok, seen, note: ok ? 'write verified by reading the result back' : 'write NOT verified: the UI did not show the change' };
}
