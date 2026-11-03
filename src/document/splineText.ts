import type { MiterSlot } from './types';
import type { MiterSlotFault } from './miterSlots';
import { endWord } from './holeText';
import { formatLength, type Units } from '../units/length';

/**
 * The words for splined miters (splined miters spec §4, §7): THE one home (invariant 19) of the slot's fault copy and, later,
 * the planner's sentences. It takes the `→ units` edge (it produces strings a person reads with lengths in them): every length
 * goes through `units/length.ts` with the document's units (inv 52). Copy draft, copy review owed.
 */

/** A slot fault an edit would ADD (`addedMiterSlotFaults`), as the refusal: `name` is the slotted part's display name. */
export function slotFaultSentence(name: string, f: MiterSlotFault): string {
  switch (f) {
    case 'size': return `${name}'s spline slot needs a length, a kerf and a depth more than zero.`;
    case 'no-miter': return `This would leave ${name}'s spline slot without its end miter — remove the slot first.`;
    case 'off-face': return `This would leave ${name}'s spline slot off its miter face — move or remove the slot first.`;
    case 'breaks-out': return `This would make ${name}'s spline slot break out of the part — move or remove the slot first.`;
    case 'meets': return `This would run into ${name}'s spline slot — keep it clear or remove the slot first.`;
  }
}

/** One slot as a bench line (spec §9, the part diagram's note; inv 19): `Spline slot <long> × <kerf>, <depth> deep, in the
 *  <end> miter`, `<end>` in the tenon panels' end words (`min end` / `max end`, `endWord`). */
export function miterSlotLine(s: MiterSlot, units: Units): string {
  const f = (n: number) => formatLength(n, units);
  return `Spline slot ${f(s.long)} × ${f(s.short)}, ${f(s.depth)} deep, in the ${s.end} ${endWord('length')} miter`;
}

/** A KEPT slot fault as the checks list it (`slot-fault`, spec §9: one per slot and fault kind, as `hole-fault`), the slot named
 *  by its end: `<name>'s spline slot in the <end> end miter <phrase>.` No length is printed. */
export function slotFaultNote(name: string, s: Pick<MiterSlot, 'end'>, f: MiterSlotFault): string {
  const phrase: Record<MiterSlotFault, string> = {
    size: 'needs a length, a kerf and a depth more than zero',
    'no-miter': 'has no end miter to sit in',
    'off-face': 'runs off its miter face',
    'breaks-out': 'breaks out of the part',
    meets: 'runs into another cut, hole or joint',
  };
  return `${name}'s spline slot in the ${s.end} ${endWord('length')} miter ${phrase[f]}.`;
}
