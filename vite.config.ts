import { configDefaults, defineConfig } from 'vitest/config';
import react from '@vitejs/plugin-react';

export default defineConfig({
  plugins: [react()],
  test: {
    globals: true,
    environment: 'jsdom',
    setupFiles: ['./src/test-setup.ts'],
    // Two workers, not the default of one per spare core: the full suite beside a typecheck ran this 8GB host out of memory (2026-12-22).
    maxWorkers: 2,
    // Agent worktrees (.claude/worktrees/*) hold whole copies of the repo, mid-mutation during a review (R15): never collect them.
    exclude: [...configDefaults.exclude, '.claude/**', 'tmp/**'],
  },
});
