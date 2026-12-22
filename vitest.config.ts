import path from 'node:path';
import { defineConfig } from 'vitest/config';

export default defineConfig({
  resolve: {
    alias: {
      '@': path.resolve(__dirname, 'src'),
      'server-only': path.resolve(__dirname, 'tests/helpers/server-only-mock.ts'),
    },
  },
  test: {
    environment: 'node',
    globals: false,
    fileParallelism: false,
    testTimeout: 15_000,
    setupFiles: ['tests/helpers/setup-env.ts'],
  },
});
