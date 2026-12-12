import { defineConfig } from 'vitest/config';

export default defineConfig({
  test: {
    environment: 'node',
    include: ['lib/**/*.test.ts', 'background/**/*.test.ts', 'tests/**/*.test.ts'],
    coverage: {
      include: ['lib/**/*.ts', 'background/**/*.ts'],
      exclude: ['**/*.test.ts'],
    },
  },
});
