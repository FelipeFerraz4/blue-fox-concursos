import { defineConfig } from 'vitest/config';

// Mesmo padrão do starter ESM do NestJS 12: globals (describe/it/expect/vi) e specs ao lado do código.
export default defineConfig({
  resolve: { tsconfigPaths: true },
  test: {
    globals: true,
    root: './',
    include: ['src/**/*.spec.ts'],
    coverage: { include: ['src/**/*.ts'], exclude: ['src/generated/**', 'src/main.ts'] },
  },
});
