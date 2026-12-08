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

/** The FIRST kind `b` stores, in this order: a spline miter slot, a biscuit miter slot, a key kerf, a face biscuit slot. Stored
 *  is what counts (faulted ones too, as `hasMiterSlots` and kin read them). A part with none never reaches a caller. */
function slotJointWords(b: Pick<Board, 'miterSlots' | 'miterKeys' | 'biscuitSlots'>): string {
  const slots = miterSlotsOf(b);
  if (slots.some((s) => !isBiscuitSlot(s))) return 'spline slots';
  if (slots.length > 0) return 'biscuit slots';
  if (hasMiterKeys(b)) return 'key kerfs';
  if (hasBiscuitSlots(b)) return 'biscuit slots';
  throw new Error('slotJointWords: a part with no miter slot, key kerf or face biscuit slot');
}

/** `<part> has <what>, so joinery leaves its size and place alone`; `b` is the part as `flatDocument` resolved it. */
export const slotJointedLeftAlone = (part: string, b: Pick<Board, 'miterSlots' | 'miterKeys' | 'biscuitSlots'>) =>
  `${part} has ${slotJointWords(b)}, so joinery leaves its size and place alone`;
