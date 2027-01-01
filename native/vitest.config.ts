import { defineConfig } from 'vitest/config';

// `npx vitest run --config native/vitest.config.ts`, from the repository's root.
export default defineConfig({
  define: { __WC_VERSION__: '"test"', __WC_COMMIT__: '"test"' },
  // `css`: the docks read drawings out of the web's style sheets (`?raw`).
  // `globalSetup`: takes the run's own folder out of /tmp again (21 MB a run, and /tmp is memory).
  // `maxWorkers`: half of the threads. The tests that make the map's land work a core each for seconds; one on every thread
  // made each of them slower than its limit (5 s a test, 10 s a hook) and the whole run no shorter (32 s and 28 to 38 s).
  // The limits are three times vitest's: several sessions share the machine at times, and slow is no fault.
  test: { maxWorkers: '50%', testTimeout: 15_000, hookTimeout: 30_000, globalSetup: ['tests/setup/clean-tmp.ts'], include: ['native/tests/**/*.test.ts'], environment: 'node', css: true },
});
