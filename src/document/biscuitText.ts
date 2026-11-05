import type { BiscuitSize } from './types';
import type { MiterSlotFault } from './miterSlots';

/**
 * The words for biscuits (biscuits spec §3.3, §8.3, §9): THE one home (invariant 19) of every biscuit sentence. Copy draft, copy
 * review owed. Imports only types: `splineText.ts` reads these when a slot is a biscuit slot, so this module must never import
 * `splineText.ts` (a cycle). A later sentence that needs `endMiter` writes it out here, as `splineAlreadyDowelled` does there.
 * No length is printed yet, so no `→ units` edge; one that prints a length takes it (inv 52).
 */

/** A biscuit slot's noun with its size: `#10 biscuit slot`. */
export const biscuitSlotNoun = (size: BiscuitSize) => `#${size} biscuit slot`;

/** A kept biscuit slot fault's phrase (the checks' `slot-fault` note). `size` is the biscuit's fit or the arc's (spec §3.3):
 *  never the spline's `a length, a kerf and a depth` words. */
export const BISCUIT_FAULT_PHRASE: Record<MiterSlotFault, string> = {
  size: 'is the wrong size for its biscuit',
  'no-miter': 'has no end miter to sit in',
  'off-face': 'runs off its miter face',
  'breaks-out': 'breaks out of the part',
  meets: 'runs into another cut, hole or joint',
};

/** A biscuit slot fault an edit would ADD (`addedMiterSlotFaults`), as the refusal: `name` is the slotted part's display name. */
export function biscuitSlotFaultSentence(name: string, f: MiterSlotFault): string {
  switch (f) {
    case 'size': return `This would make ${name}'s biscuit slot the wrong size for its biscuit — remove the slot first.`;
    case 'no-miter': return `This would leave ${name}'s biscuit slot without its end miter — remove the slot first.`;
    case 'off-face': return `This would leave ${name}'s biscuit slot off its miter face — move or remove the slot first.`;
    case 'breaks-out': return `This would make ${name}'s biscuit slot break out of the part — move or remove the slot first.`;
    case 'meets': return `This would run into ${name}'s biscuit slot — keep it clear or remove the slot first.`;
  }
}
