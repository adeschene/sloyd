import type { Dimension } from './types';

/**
 * The two small word builders every bench line shares (biscuits Task 9): imports nothing, so `holeText`, `rectTenonText`,
 * `splineText` and `biscuitText` can all read them without a cycle. `holeText.endWord` and `rectTenonText.checked` re-export these.
 */

/** The noun for an end: a length's `end`, any other dimension's `side`. */
export const endWord = (d: Dimension) => (d === 'length' ? 'end' : 'side');

/** A bench line with its kept faults NOTED: ` — check: <first>` and `(and N more)` (mortises; miter slots, fu 787). */
export const checked = (base: string, words: readonly string[]) =>
  words.length === 0 ? base : `${base} — check: ${words[0]!}${words.length > 1 ? ` (and ${words.length - 1} more)` : ''}`;
