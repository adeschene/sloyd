import type { Board } from './types';
import { isBiscuitSlot } from './biscuitModel';
import { miterSlotsOf } from './miterSlots';
import { hasMiterKeys } from './miterKeys';
import { hasBiscuitSlots } from './biscuitSlots';

/**
 * Why joinery leaves a part with miter slots, key kerfs or face biscuit slots alone (fu 970 D2): never grown, trimmed or moved,
 * as a tenoned or mortised one (`rectTenonText.ts` `rectJointedLeftAlone`). The skip reason and, at the ruled-out line's place,
 * the pre-call's note (`recipes.ts` `leftAloneReason`, after the box-joint, dovetail and rect-joint sentences). It produces no
 * length, so it imports nothing from `units`.
 */

/** Every kind `b` stores, in this order, each by its STORED count (faulted ones too, as `hasMiterSlots` and kin read them): spline
 *  slots, biscuit slots (a biscuit miter slot and a face biscuit slot are ONE kind), key kerfs. One takes `a`, two or more the
 *  plural; the kinds join as `a, b and c` (copy review fu 970, as fu 972's `rectJointWords`). A part with none never reaches a caller. */
function slotJointWords(b: Pick<Board, 'miterSlots' | 'miterKeys' | 'biscuitSlots'>): string {
  const slots = miterSlotsOf(b);
  const splines = slots.filter((s) => !isBiscuitSlot(s)).length;
  const biscuits = slots.length - splines + (hasBiscuitSlots(b) ? b.biscuitSlots!.length : 0);
  const kerfs = hasMiterKeys(b) ? b.miterKeys!.length : 0;
  const kind = (n: number, noun: string) => (n === 1 ? `a ${noun}` : `${noun}s`);
  const words = ([[splines, 'spline slot'], [biscuits, 'biscuit slot'], [kerfs, 'key kerf']] as const)
    .filter(([n]) => n > 0).map(([n, noun]) => kind(n, noun));
  if (words.length === 0) throw new Error('slotJointWords: a part with no miter slot, key kerf or face biscuit slot');
  return words.length === 1 ? words[0]! : `${words.slice(0, -1).join(', ')} and ${words[words.length - 1]}`;
}

/** `<part> has <what>, so joinery leaves its size and place alone`; `b` is the part as `flatDocument` resolved it. */
export const slotJointedLeftAlone = (part: string, b: Pick<Board, 'miterSlots' | 'miterKeys' | 'biscuitSlots'>) =>
  `${part} has ${slotJointWords(b)}, so joinery leaves its size and place alone`;
