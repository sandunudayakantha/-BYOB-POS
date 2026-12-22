import { defineConfig, devices } from '@playwright/test';

const pythonBin = process.env.PYTHON_BIN || '.venv/bin/python';

export default defineConfig({
  testDir: './e2e',
  fullyParallel: false,
  workers: 1,
  retries: process.env.CI ? 1 : 0,
  reporter: [['list'], ['html', { open: 'never' }]],
  timeout: 45_000,
  use: {
    baseURL: 'http://127.0.0.1:5174',
    trace: 'retain-on-failure',
    screenshot: 'only-on-failure',
  },
  projects: [
    {
      name: 'chromium',
      use: { ...devices['Desktop Chrome'] },
    },
  ],
  webServer: [
    {
      command: `${pythonBin} scripts/run_e2e_server.py`,
      cwd: '../backend',
      url: 'http://127.0.0.1:8001/api/v1/health',
      reuseExistingServer: !process.env.CI,
      timeout: 60_000,
    },
    {
      command: 'VITE_API_BASE_URL=http://127.0.0.1:8001/api/v1 npx vite --host 127.0.0.1 --port 5174 --bypass-lock',
      url: 'http://127.0.0.1:5174',
      reuseExistingServer: !process.env.CI,
      timeout: 60_000,
    },
  ],
});
