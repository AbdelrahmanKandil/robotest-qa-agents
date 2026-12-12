import { defineConfig } from '@playwright/test';
export default defineConfig({
  testDir: './tests',
  timeout: 30000,
  retries: 0,
  reporter: [['json', { outputFile: 'reports/results.json' }], ['list']],
  use: {
    baseURL: 'https://robotestai.com',
    screenshot: 'on',
    video: 'retain-on-failure',
    trace: 'retain-on-failure',
  },
});
