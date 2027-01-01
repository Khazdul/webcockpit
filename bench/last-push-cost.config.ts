import { defineConfig, devices } from '@playwright/test';
import { LEGACY_STATE } from '../tests/e2e/legacy-state';

// The cost of the prepared last push in play (stage 89, ADR 0184 addendum):
//
//   WC_E2E_PORT=5198 npx playwright test -c bench/last-push-cost.config.ts
//
// One worker, alone on the machine. Never the owner's 5173: the default is
// 5198. WC_LP_MODES (default `off,on`), WC_LP_SIZES (default `1000,3000`),
// WC_LP_MEASURE_S (default 45) and WC_LP_OUT (a JSON file of the results).
const port = Number(process.env.WC_E2E_PORT ?? 5198);

export default defineConfig({
  testDir: '.',
  testMatch: /last-push-cost\.spec\.ts$/,
  workers: 1,
  reporter: 'list',
  timeout: 30 * 60_000,
  globalSetup: '../tests/e2e/legacy-state.ts',
  use: { baseURL: `http://localhost:${port}`, storageState: LEGACY_STATE },
  webServer: {
    command: `npm run dev -- --port ${port} --strictPort`,
    url: `http://localhost:${port}`,
    reuseExistingServer: true,
  },
  projects: [
    { name: 'chromium', use: { ...devices['Desktop Chrome'] } },
    { name: 'firefox', use: { ...devices['Desktop Firefox'] } },
  ],
});
