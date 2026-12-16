import { defineConfig, devices } from '@playwright/test';
import dotenv from 'dotenv';
import path from 'path';

// Load settings (BASE_URL, ...) from this project's own .env file.
dotenv.config({ path: path.resolve(__dirname, '.env'), quiet: true });

const BASE_URL = process.env.BASE_URL ?? 'http://localhost:3000';

export default defineConfig({
  testDir: './tests',

  // Tests are atomic, so they can all run in parallel.
  fullyParallel: true,
  forbidOnly: !!process.env.CI,
  retries: process.env.CI ? 2 : 0,
  workers: process.env.CI ? 1 : undefined,

  // Locally: a readable list + an HTML report.
  // On CI also: GitHub annotations (failures shown inline on the PR), a JUnit
  // file, and a JSON file that scripts/slack-report.mjs turns into the Slack post.
  reporter: process.env.CI
    ? [
        ['list'],
        ['github'],
        ['html', { open: 'never' }],
        ['junit', { outputFile: 'reports/junit.xml' }],
        ['json', { outputFile: 'reports/results.json' }],
      ]
    : [['list'], ['html', { open: 'never' }]],

  // Timeout for auto-retrying assertions (expect(locator).toHaveText(...) etc.).
  expect: { timeout: 5_000 },

  use: {
    baseURL: BASE_URL,
    // Locators use data-testid only: page.getByTestId('...').
    testIdAttribute: 'data-testid',
    trace: 'retain-on-failure',
    screenshot: 'only-on-failure',
    // On CI every test is recorded, so the published report has a video of
    // each journey (passed or failed). Locally only failures keep a video.
    video: process.env.CI ? 'on' : 'retain-on-failure',
  },

  // Starts the ShipTest app if it isn't already running on BASE_URL.
  webServer: {
    command: 'npm run dev -- --port 3000',
    // The app lives one folder up: ship-app/ (this suite is ship-app/e2e/).
    cwd: path.resolve(__dirname, '..'),
    url: BASE_URL,
    // Locally reuse an app you already started; on CI always start a fresh one.
    reuseExistingServer: !process.env.CI,
    timeout: 120_000,
  },

  projects: [
    { name: 'chromium', use: { ...devices['Desktop Chrome'] } },
  ],
});
