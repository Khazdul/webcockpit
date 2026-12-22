import { defineConfig } from 'vitest/config';

// `npx vitest run --config native/vitest.config.ts`, from the repository's root.
export default defineConfig({
  define: { __WC_VERSION__: '"test"', __WC_COMMIT__: '"test"' },
  test: { include: ['native/tests/**/*.test.ts'], environment: 'node' },
});
