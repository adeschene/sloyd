import { formatLength, type Units } from '../units/length';

/**
 * The words of pinned box joints (fu 490, pinned box joints spec D7, D8): THE one home. Lengths through `units/length.ts` with
 * the document's units (inv 52). Owed: the user's copy review.
 */

export const BOX_PIN_FIELD = 'Pin diameter';
export const BOX_PIN_BUTTON = 'Pin the corners';
export const BOX_PIN_NO_CORNER = 'Pin the corners needs two box-jointed parts that meet at a corner — select both.';
export const BOX_PIN_POSITIVE = 'The pin diameter must be more than zero.';

/** An uneven corner (spec D6). */
export const boxPinUneven = (a: string, b: string) =>
  `${a} and ${b} meet at an uneven corner, which Pin the corners can't pin yet.`;

/** A pin over half the thinner part (spec D7, refusal 4). */
export const boxPinTooThick = (a: string, b: string, d: number, max: number, units: Units) =>
  `A ${formatLength(d, units)} pin is too thick for the corner of ${a} and ${b} — at most ${formatLength(max, units)}, half the thinner part.`;

/** A written bore that faults (spec D7, refusal 5). */
export const boxPinFaulted = (part: string) =>
  `A pin through ${part}'s fingers would run into other work on it — try a smaller pin, or clear the corner.`;

/** A corner the write-back would leave unpinned (spec D7, refusal 6). */
export const boxPinLink = (a: string, b: string) =>
  `${a} and ${b} can't both take the pin as linked — select every part their links share, or unlink one.`;

/** The success note, one per corner. */
export const boxPinnedLine = (a: string, b: string, d: number, units: Units) =>
  `Pinned ${a} and ${b} with a ${formatLength(d, units)} pin.`;
