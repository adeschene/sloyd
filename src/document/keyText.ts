import type { Board, MiterKey } from './types';
import { miterKeysOf, type MiterKeyFault } from './miterKeys';
import { endWord } from './holeText';
import { cap, endMiter } from './splineText';

/**
 * The words for keyed miters (keyed miters spec §4, §6, §7): THE one home (invariant 19) of the kerf's fault copy and, later,
 * the planner's and the cut list's sentences. Lengths, when a sentence carries one, go through `units/length.ts` with the
 * document's units (inv 52). An end is named `the miter at <Part>'s length <end> end` (SM-R17's form, `splineText.ts`'
 * `endMiter`). Copy draft, copy review owed.
 */

/** A kerf fault an edit would ADD (`addedMiterKeyFaults`), as the refusal: `name` is the keyed part's display name. */
export function keyFaultSentence(name: string, f: MiterKeyFault): string {
  switch (f) {
    case 'size': return `${name}'s key kerf needs a width and a depth more than zero.`;
    case 'no-miter': return `This would leave ${name}'s key kerf without its end miter — remove the key first.`;
    case 'off-face': return `This would leave ${name}'s key kerf off its miter face — move or remove the key first.`;
    case 'breaks-out': return `This would make ${name}'s key kerf break out of the part — move or remove the key first.`;
    case 'meets': return `This would run into ${name}'s key kerf — keep it clear or remove the key first.`;
  }
}

/** A kept fault's phrase (the checks' note, `keyFaultNote`; later the bench line's `— check:`). */
const FAULT_PHRASE: Record<MiterKeyFault, string> = {
  size: 'needs a width and a depth more than zero',
  'no-miter': 'has no end miter to sit in',
  'off-face': 'runs off its miter face',
  'breaks-out': 'breaks out of the part',
  meets: 'runs into another cut, hole or joint',
};

/** A KEPT kerf fault as the checks list it (`key-fault`, spec §9, beside `slot-fault`: one per kerf and fault kind), the kerf
 *  named by its end and, when that end has more than one kerf, its place among them in stored order (fu 779's reason:
 *  `problemKey` keys by message): `<name>'s key kerf[ <k> of <n>] in the miter at the length <end> end <phrase>.` `b` is the
 *  part the kerf is stored on. No length is printed. */
export function keyFaultNote(name: string, b: Pick<Board, 'miterKeys'>, k: Pick<MiterKey, 'id' | 'end'>, f: MiterKeyFault): string {
  const atEnd = miterKeysOf(b).filter((o) => o.end === k.end);
  const i = atEnd.findIndex((o) => o.id === k.id);
  const which = atEnd.length > 1 && i >= 0 ? ` ${i + 1} of ${atEnd.length}` : '';
  return `${name}'s key kerf${which} in the miter at the length ${k.end} ${endWord('length')} ${FAULT_PHRASE[f]}.`;
}

/** Key the miters: an end that already has kerfs (spec §7.3, draft `already keyed; remove its keys first`). */
export const keyAlready = (name: string, end: 'min' | 'max') => `${cap(endMiter(name, end))} is already keyed; remove its keys first.`;

/** Spline the miters: an end that already has kerfs (spec §4, C12; keys and splines on one miter are a non-goal, C8). The
 *  spec's one draft for both planners, so the same sentence as `keyAlready`. */
export const splineAlreadyKeyed = keyAlready;
