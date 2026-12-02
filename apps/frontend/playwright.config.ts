import { defineConfig, devices } from '@playwright/test';

const browserChannel =
  process.env.PLAYWRIGHT_CHANNEL ||
  (process.platform === 'win32' ? 'msedge' : undefined);

const isDeployedOnly =
  process.argv.includes('deployed-e2e') ||
  process.argv.includes('--project=deployed-e2e');

export default defineConfig({
  fullyParallel: false,
  forbidOnly: Boolean(process.env.CI),
  retries: process.env.CI ? 1 : 0,
  reporter: [['list'], ['html', { open: 'never' }]],
  use: {
    ...devices['Desktop Chrome'],
    ...(browserChannel ? { channel: browserChannel } : {}),
    trace: 'on-first-retry',
    screenshot: 'only-on-failure',
    viewport: { width: 1366, height: 860 },
  },
  projects: [
    {
      name: 'panel-critical',
      testDir: './e2e/panel',
      workers: 2,
      use: {
        baseURL: 'http://127.0.0.1:4173',
      },
    },
    {
      name: 'deployed-e2e',
      testDir: './e2e/deployed',
      workers: 1,
      timeout: 60_000,
      use: {
        baseURL: process.env.E2E_PANEL_URL || 'https://vetconecta.inf.uct.cl',
      },
    },
  ],
  webServer:
    isDeployedOnly || process.env.PLAYWRIGHT_NO_WEBSERVER
      ? undefined
      : [
          {
            command: 'npx vite --host 127.0.0.1 --port 4173',
            url: 'http://127.0.0.1:4173/login',
            reuseExistingServer: !process.env.CI,
            timeout: 60_000,
          },
        ],
});
