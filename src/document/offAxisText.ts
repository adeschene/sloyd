import type { Board } from './types';
import { swings } from './lean';

/**
 * A refusal written for a part that LEANS, in the words for the part it is about (diagonal stretchers spec D10): a level part at
 * an angle in plan (`swings`) is refused by the same `leans` gate, and "clear the lean" names a control it does not have. The
 * ONE home of those words; any other part's sentence is returned as it is.
 */
export function offAxisWords(b: Board, sentence: string): string {
  if (!swings(b)) return sentence;
  return sentence.replace(' leans', ' sits at an angle in plan').replace('it leans', 'it sits at an angle in plan')
    .replace('A leaning part', 'A part at an angle').replace('clear the lean', 'set its angle to 0');
}
