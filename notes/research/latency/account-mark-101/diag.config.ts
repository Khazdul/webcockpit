// Stage 101 (the owner's addition, the account mark): a diagnostic run of the real account UI in Playwright's
// Firefox under `layout.frame_rate` 0, on a dev server of this checkout. Never port 5173.
//   WC_E2E_PORT=5680 npx playwright test -c notes/research/latency/account-mark-101/diag.config.ts
import { defineConfig } from '@playwright/test';
import { LEGACY_STATE } from '../../../../tests/e2e/legacy-state';

const port = Number(process.env.WC_E2E_PORT ?? 5680);
if (port === 5173) throw new Error('never 5173');
const fr0 = process.env.WC_FR0 !== '0';

export default defineConfig({
  testDir: '.',
  testMatch: /.*\.spec\.ts$/,
  reporter: 'list',
  workers: 1,
  timeout: 600_000,
  globalSetup: '../../../../tests/e2e/legacy-state.ts',
  use: { baseURL: `http://localhost:${port}`, storageState: LEGACY_STATE, headless: false, viewport: null },
  webServer: { command: `npm run dev -- --port ${port} --strictPort`, url: `http://localhost:${port}`, reuseExistingServer: true },
  projects: [
    {
      name: 'firefox',
      use: {
        browserName: 'firefox',
        launchOptions: {
          ...(process.env.WC_PROFILE ? { env: { ...process.env, MOZ_PROFILER_STARTUP: '1', MOZ_PROFILER_SHUTDOWN: process.env.WC_PROFILE, MOZ_PROFILER_STARTUP_FEATURES: 'js,stackwalk,cpu', MOZ_PROFILER_STARTUP_FILTERS: 'GeckoMain,Compositor,Renderer,WRRenderBackend,WRSceneBuilder,SwComposite', MOZ_PROFILER_STARTUP_INTERVAL: '1', MOZ_PROFILER_STARTUP_ENTRIES: String(16 * 1024 * 1024) } } : {}),
          firefoxUserPrefs: { 'dom.send_after_paint_to_content': true, ...(fr0 ? { 'layout.frame_rate': 0 } : {}), ...(process.env.WC_FLASH ? { 'nglayout.debug.paint_flashing': true } : {}) } },
      },
    },
  ],
});
