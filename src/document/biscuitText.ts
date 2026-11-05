import type { BiscuitSize, CutFrom } from './types';
import type { MiterSlotFault } from './miterSlots';

/**
 * The words for biscuits (biscuits spec §3.3, §8.3, §9): THE one home (invariant 19) of every biscuit sentence. Copy draft, copy
 * review owed. Imports only types: `splineText.ts` reads these when a slot is a biscuit slot, so this module must never import
 * `splineText.ts` (a cycle). A later sentence that needs `endMiter` writes it out here, as `splineAlreadyDowelled` does there.
 * No length is printed (a biscuit slot is named by its size, the joiner's setting), so no `→ units` edge; one that prints a length
 * takes it (inv 52).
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

/** A biscuit slot's Plans key line (biscuits spec §5, `featureKeys.ts` kind `'biscuit'`): `Biscuit slot #<size>`. No end words
 *  (a corner's two parts share the line, as a spline slot's key), no length (the size says it). */
export const biscuitSlotKeyText = (size: BiscuitSize) => `Biscuit slot #${size}`;

/** A biscuit slot's note under the part diagram's figure (biscuits spec §9, Ruling R3; inv 19: the HTML note, never a measured
 *  label): `#<size> biscuit slot in the miter at the length <end> end`, `<end>` as stored. Its KEPT faults (`miterSlotFaults` on
 *  the part the slot is stored on, passed in, so this module stays free of the decider) noted as `miterSlotLine` notes a spline
 *  slot's: ` — check: <phrase>` with `BISCUIT_FAULT_PHRASE`, then `(and N more)`. */
export function biscuitSlotNote(size: BiscuitSize, end: CutFrom, faults: readonly MiterSlotFault[]): string {
  const base = `${biscuitSlotNoun(size)} in the miter at the length ${end} end`;
  return faults.length === 0 ? base : `${base} — check: ${BISCUIT_FAULT_PHRASE[faults[0]!]}${faults.length > 1 ? ` (and ${faults.length - 1} more)` : ''}`;
}

/** The where-used holder of a marked biscuit type's derived count (biscuits spec §7): `Biscuit joints: 4` on the cut list. */
export const BISCUIT_JOINTS_HOLDER = 'Biscuit joints';

/** The Materials dialog's note under a marked biscuit type (biscuits spec §7): its count is read from the joints, never typed. */
export const BISCUIT_TYPE_NOTE = 'Counted from the biscuit joints';
