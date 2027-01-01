import { statSync } from 'node:fs';
import { defineConfig, devices } from '@playwright/test';
import { LEGACY_STATE } from './tests/e2e/legacy-state';

// WC_E2E_PORT: another dev server port (parallel worktrees each run their own).
// A linked worktree (its .git is a file) must name its own: 5173 is the main checkout's server,
// reused where it runs, so the tests would run against another tree's code.
if (!process.env.WC_E2E_PORT && statSync(new URL('./.git', import.meta.url), { throwIfNoEntry: false })?.isFile()) {
  throw new Error('This is a git worktree: set WC_E2E_PORT to a dev server port of its own (5173 is the main checkout\'s).');
}
const port = Number(process.env.WC_E2E_PORT ?? 5173);

export default defineConfig({
  testDir: 'tests/e2e',
  fullyParallel: true,
  reporter: 'list',
  // Every spec starts as an existing install with the pre-ADR 0078 defaults (legacy-state.ts).
  globalSetup: './tests/e2e/legacy-state.ts',
  use: { baseURL: `http://localhost:${port}`, storageState: LEGACY_STATE },
  webServer: {
    command: `npm run dev -- --port ${port} --strictPort`,
    url: `http://localhost:${port}`,
    reuseExistingServer: true,
  },
  projects: [
    { name: 'firefox', use: { ...devices['Desktop Firefox'] }, testIgnore: /phone[^/\\]*\.spec\.ts$/ },
    { name: 'chromium', use: { ...devices['Desktop Chrome'] }, testIgnore: /phone[^/\\]*\.spec\.ts$/ },
    // Stage 19 (ADR 0075): a phone (touch, mobile viewport) runs only the phone specs.
    { name: 'phone', use: { ...devices['Pixel 7'] }, testMatch: /phone[^/\\]*\.spec\.ts$/ },
  ],
});
