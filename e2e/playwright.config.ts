import { defineConfig, devices } from '@playwright/test';

// With E2E_BASE_URL set, the tests run against an already running stack (e.g. docker compose).
// Otherwise the backend and the Vite dev server are started against a migrated + seeded
// database given by DATABASE_URL.
const externalBaseUrl = process.env.E2E_BASE_URL;
const baseURL = externalBaseUrl ?? 'http://localhost:3100';
const apiUrl = process.env.E2E_API_URL ?? 'http://localhost:4100';

export default defineConfig({
  testDir: './tests',
  fullyParallel: false,
  workers: 1,
  retries: process.env.CI ? 1 : 0,
  reporter: process.env.CI ? [['list'], ['html', { open: 'never' }]] : 'list',
  use: { baseURL, trace: 'retain-on-failure' },
  projects: [{ name: 'chromium', use: { ...devices['Desktop Chrome'] } }],
  webServer: externalBaseUrl
    ? undefined
    : [
        {
          command: 'npm run dev',
          cwd: '../backend',
          url: `${apiUrl}/health`,
          reuseExistingServer: !process.env.CI,
          timeout: 60_000,
          env: {
            DATABASE_URL: process.env.DATABASE_URL ?? '',
            BACKEND_PORT: '4100',
            FRONTEND_ORIGIN: baseURL,
            LOG_LEVEL: 'warn',
          },
        },
        {
          command: 'npm run dev -- --port 3100 --strictPort',
          cwd: '../frontend',
          url: baseURL,
          reuseExistingServer: !process.env.CI,
          timeout: 60_000,
          env: { VITE_API_URL: apiUrl },
        },
      ],
});
