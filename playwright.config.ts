import { defineConfig, devices } from '@playwright/test';

// Runs the demo store against the Node demo backend with the mock Qasimha (no key set). Ports come
// from the environment so the suite can run beside another demo; both servers are reused when they
// are already running.
const storePort = Number(process.env.DEMO_PORT) || 4240;
const backendPort = Number(process.env.DEMO_BACKEND_PORT) || 4340;
const mockPort = Number(process.env.MOCK_QASIMHA_PORT) || 4341;
const storeOrigin = `http://localhost:${storePort}`;
const backendUrl = `http://127.0.0.1:${backendPort}`;

export default defineConfig({
  testDir: './e2e',
  timeout: 30_000,
  fullyParallel: false,
  workers: 1,
  reporter: [['list']],
  use: {
    baseURL: storeOrigin,
    trace: 'retain-on-failure',
    screenshot: 'only-on-failure',
  },
  projects: [{ name: 'chromium', use: { ...devices['Desktop Chrome'] } }],
  webServer: [
    {
      command: 'node ../../sdks/node/examples/demo-merchant-server/server.mjs',
      url: `${backendUrl}/api/demo/info`,
      reuseExistingServer: true,
      env: {
        QASIMHA_API_KEY: '',
        PORT: String(backendPort),
        MOCK_QASIMHA_PORT: String(mockPort),
        STORE_ORIGIN: storeOrigin,
      },
    },
    {
      command: 'npx vite --config demo/vite.config.ts',
      url: storeOrigin,
      reuseExistingServer: true,
      timeout: 120_000,
      env: { DEMO_PORT: String(storePort), DEMO_BACKEND_URL: backendUrl },
    },
  ],
});
