import { defineConfig } from 'vitest/config';

// Security-rules tests talk to the Firestore emulator, so they run separately
// from the fast unit tests: `npm run test:rules` starts the emulator for them.
export default defineConfig({
  test: {
    include: ['rules-tests/**/*.test.ts'],
    environment: 'node',
    fileParallelism: false,
    testTimeout: 20_000,
    hookTimeout: 30_000,
  },
});
