import type { Axis, Edge } from './align';
import type { Guide } from './types';
import { formatLength, type Units } from '../units/length';

/** Align and space evenly's copy (align spec §6): every string the Align section shows. No lengths, so no `units`. */
export const AXIS_WORDS: Record<Axis, { min: string; centre: string; max: string; letter: 'X' | 'Y' | 'Z' }> = {
  0: { min: 'Left', centre: 'Centre', max: 'Right', letter: 'X' },
  1: { min: 'Bottom', centre: 'Middle', max: 'Top', letter: 'Y' },
  2: { min: 'Back', centre: 'Centre', max: 'Front', letter: 'Z' },
};

/** `Align left (X)` — a button's accessible name. */
export const alignLabel = (axis: Axis, edge: Edge) => `Align ${AXIS_WORDS[axis][edge].toLowerCase()} (${AXIS_WORDS[axis].letter})`;
/** `Space evenly along Y`. */
export const spaceLabel = (axis: Axis) => `Space evenly along ${AXIS_WORDS[axis].letter}`;
/** The section's words: its heading, the space-evenly row's label and its buttons (`Along X`). */
export const ALIGN_HEADING = 'Align';
export const SPACE_EVENLY = 'Space evenly';
export const alongWord = (axis: Axis) => `Along ${AXIS_WORDS[axis].letter}`;
/** `to Left side (selected first)`. */
export const anchorNote = (name: string) => `to ${name} (selected first)`;
/** Align's target (fu 534): the select's accessible name, its fixed choices and a guide's option text. */
export const ALIGN_TO = 'Align to';
export const TO_FIRST = 'Selected first';
export const TO_FLOOR = 'Floor';
export const TO_VALUE = 'A value';
/** The typed value's field label, and the note under the head when every selected item moves. */
export const VALUE_LABEL = 'Coordinate';
export const MOVES_ALL = 'every selected part moves';
/** `Point at 12", 0, 3"`, or `Line along X at Y 3", Z 0` (the guides list's own coordinates, X, Y, Z order). */
export function guideTargetText(g: Guide, units: Units): string {
  if (g.axis === undefined) return `Point at ${g.at.map((n) => formatLength(n, units)).join(', ')}`;
  const fixed = (['x', 'y', 'z'] as const).map((a, i) => ({ a, i })).filter(({ a }) => a !== g.axis)
    .map(({ a, i }) => `${a.toUpperCase()} ${formatLength(g.at[i]!, units)}`);
  return `Line along ${g.axis.toUpperCase()} at ${fixed.join(', ')}`;
}

/** Equal centres (fu 535): the row's label, its buttons' accessible names, and its refusal. */
export const EQUAL_CENTRES = 'Equal centres';
export const pitchLabel = (axis: Axis) => `Space centres evenly along ${AXIS_WORDS[axis].letter}`;
export const overlapText = (axis: Axis) => `These parts would overlap with equal centres along ${AXIS_WORDS[axis].letter}.`;
/** A typed spacing (fu 536): the row's label, the kind select's name and choices, the field's label, a button's accessible name, the note. */
export const SPACE_AT = 'Space at';
export const SPACING_KIND = 'Spacing kind';
export const GAP = 'Gap';
export const PITCH = 'Pitch';
export const SPACING = 'Spacing';
export const spaceAtLabel = (axis: Axis, mode: 'gap' | 'pitch') => `Space at the typed ${mode} along ${AXIS_WORDS[axis].letter}`;
export const LOWEST_STAYS = 'the lowest part along the axis stays';
/** The refusal: the inner items do not fit between the outer two. */
export const noRoomText = (first: string, last: string, axis: Axis) =>
  `These parts don't fit between ${first} and ${last} along ${AXIS_WORDS[axis].letter}.`;
