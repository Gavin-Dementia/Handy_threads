import { defineConfig } from '@playwright/test';

export default defineConfig({
  testDir: 'e2e',
  fullyParallel: true,
  workers: 4,
  timeout: 15_000,
  use: {
    actionTimeout: 4_000,
    baseURL: 'http://localhost:4183',
    channel: 'chrome',
    viewport: { width: 1280, height: 900 },
  },
  webServer: {
    command: 'npx vite --port 4183 --strictPort',
    url: 'http://localhost:4183',
    reuseExistingServer: false,
  },
});
