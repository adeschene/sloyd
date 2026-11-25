import { configDefaults, defineConfig } from 'vitest/config';
import react from '@vitejs/plugin-react';

export default defineConfig({
  plugins: [react()],
  test: {
    globals: true,
    environment: 'jsdom',
    setupFiles: ['./src/test-setup.ts'],
    // Agent worktrees (.claude/worktrees/*) hold whole copies of the repo, mid-mutation during a review (R15): never collect them.
    exclude: [...configDefaults.exclude, '.claude/**', 'tmp/**'],
  },
});
