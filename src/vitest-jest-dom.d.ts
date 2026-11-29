/**
 * jest-dom's matchers on Vitest 5's `expect` (runtime-deps round). Vitest 5 types an assertion as `Assertion<R, T>` and no
 * longer reads the global `jest.Matchers` that jest-dom 7 augments, so its matchers (`toBeInTheDocument`,
 * `toHaveTextContent`, …) are declared here on Vitest's own `Matchers<R, T>`, as Vitest 5's migration guide prescribes.
 * Types only: the runtime matchers are still registered by `test-setup.ts`' `import '@testing-library/jest-dom'`.
 * jest-dom 8 ships this itself; it can replace this file once it is two weeks old (D18).
 */
import 'vitest';
import type { TestingLibraryMatchers } from '@testing-library/jest-dom/matchers';

declare module 'vitest' {
  interface Matchers<R extends void | Promise<void> = void | Promise<void>, T = unknown> extends TestingLibraryMatchers<unknown, R> {}
}
