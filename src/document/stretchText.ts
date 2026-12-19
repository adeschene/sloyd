import { formatLength, formatMm, isMetric, parseLength, type Units } from '../units/length';

/**
 * The stretch's copy (parametric-resize spec §4–§6; Global Constraints, verbatim): the ONE home of every refusal sentence.
 * Lengths through `units/length.ts` with the document's own units (inv 52). `<part>` and `<assembly>` are the node's own
 * name. The panel's words join this file with the panel (Task 5).
 */

/** The line is not strictly inside the selection's extent on its axis. */
export const STRETCH_LINE_INSIDE = 'The stretch line must be inside the selection.';
/** The typed overall size is not more than 0. */
export const STRETCH_SIZE_POSITIVE = 'The size must be more than 0.';
/** A spanning part's dimension on the axis is its thickness (spec §4.2). */
export const thicker = (part: string) => `${part} would get thicker — the line runs through its thickness; move the line.`;
/** A spanning part leans (inv 57: a lean's resize keeps a pivot a stretch can't honour). */
export const leansText = (part: string) => `${part} leans, so it can't be stretched — move the line off it.`;
/** A spanning part carries a compound end cut (inv 59). */
export const compoundText = (part: string) => `${part} has a compound end cut, so it can't be stretched — move the line off it.`;
/** One feature straddles the line (spec §5): `word` is `hole row`, `curve`, `round tenon`, `profile`, `cut`, or an angle
 *  cut's `kind`. */
export const crosses = (part: string, word: string) => `${part}'s ${word} crosses the stretch line — move the line.`;
/** A hole row the line runs between, re-laid only by whole pitches (fu 546): the stretch is not one. */
export const offPitch = (part: string, pitch: number, units: Units) =>
  `${part}'s hole row crosses the stretch line — stretch by a whole number of its ${pitchText(pitch, units)} pitch, or move the line.`;

/** A pitch as the user can type it back: a metric pitch in an imperial project that no fraction at its precision reaches gets
 *  its millimetres too (`1-1/4" (32 mm)`), since a length field reads `32mm` in either units (fu 546 review). */
function pitchText(pitch: number, units: Units): string {
  const text = formatLength(pitch, units);
  if (isMetric(units)) return text;
  const back = parseLength(text, units);
  return back !== null && Math.abs(back - pitch) <= 1e-9 ? text : `${text} (${formatMm(pitch, 1)})`;
}

/** A re-laid hole row past `HOLE_COUNT_MAX` (fu 546): the loader would drop it. */
export const rowTooLong = (part: string, max: number) =>
  `${part}'s hole row would have more than ${max} holes — stretch it less, or move the line.`;

/** A row whose hole count a stretch changes (fu 546), for the preview: the user sees holes added or dropped before pressing. */
export interface RowCount { part: string; from: number; to: number }
/** A box-jointed corner the line reaches (its zone on `dim`, or `d` is the corner's J). */
export const boxJointsAcross = (part: string) => `${part} has box joints across the stretch line — move the line.`;
/** A box-jointed corner stretched along its J without its mate (fu 547 residue, R3). */
export const boxJointMateStays = (part: string, mate: string) =>
  `${part}'s box joints meet ${mate}, which would not stretch with it — select both, or move the line.`;
/** A shrink along J leaving a box-jointed corner fewer than four fingers (fu 547 residue, R2; fu 489). */
export const boxJointsTooShort = (part: string) =>
  `${part} would be too short for its box joints — shrink less, or Box joint the corners again with narrower fingers.`;
/** An uneven corner's re-laid set with an even count (fu 547 residue, R2): the taller part holds a finger at both edges. */
export const boxJointsOdd = (part: string) =>
  `${part}'s box joints need an odd number of fingers at its uneven corner — stretch by a finger more or less, or move the line.`;
/** A dovetailed corner the line reaches on its `dim` (fu 547: along its J it re-lays itself, with its mate). */
export const dovetailsAcross = (part: string) => `${part} has dovetails across the stretch line — move the line.`;
/** A dovetailed corner stretched along its J without its mate (fu 547 R2). */
export const dovetailMateStays = (part: string, mate: string) =>
  `${part}'s dovetails meet ${mate}, which would not stretch with it — select both, or move the line.`;
/** A stretch along J that would fault a dovetail (fu 547 R3: a shrink crowding the tails). */
export const dovetailsTooNarrow = (part: string) =>
  `${part} would be too narrow for its dovetails — stretch less, or Dovetail the corners again with fewer tails.`;
/** A tenoned part spanning across its section (`d` is the width): the tenon is centred on it. */
export const tenonCentred = (part: string) =>
  `${part}'s round tenon is centred on its section, so it can't be stretched across it — move the line off it.`;
/** A spanning part with curves and a Stopped profile (its stations sit on the curved outline; fu 550: All round and End to
 *  end runs pass). */
export const curvesAndStopped = (part: string) =>
  `${part} has curves and a Stopped profile, so it can't be stretched — move the line off it.`;
/** A spanning part with a rectangular tenon, or with mortises (apron tenons spec §6, the planning call: refused unless it
 *  moves wholly as a placement; a per-feature rebase is a follow-up). New copy, to the copy-review follow-up. */
export const rectTenonsText = (part: string) => `${part} has tenons, so it can't be stretched — move the line off it.`;
export const splinedText = (part: string, kind: 'splined' | 'biscuited' | 'splined and biscuited' = 'splined') => `${part} has ${kind} miters, so it can't be stretched — move the line off it.`;
export const mortisesText = (part: string) => `${part} has mortises, so it can't be stretched — move the line off it.`;
/** A shrink by `amount` (either sign; its size is printed) would remove past the part's far end. */
export const tooShort = (part: string, amount: number, units: Units) =>
  `${part} is too short to shrink by ${formatLength(Math.abs(amount), units)} at this line.`;
/** A shrink (δ < 0) would move a node that starts INSIDE the removed band back past the line (Ruling 7). */
export const inRemovedBand = (node: string) => `${node} sits in the wood this shrink removes — move the line or shrink less.`;
/** The copies post-condition (spec §6): two placements of one definition would be lowered differently. */
export const copiesDiffer = (assembly: string) =>
  `${assembly} has copies this stretch would change differently — Make Unique first.`;
/** The links post-condition (spec §6): two users of one Shape would be lowered differently. */
export const linkDiffers = (part: string, other: string) =>
  `${part} is linked to ${other}, which this stretch changes differently — Unlink first.`;

/** The panel's words (Task 5; Global Constraints, verbatim). */
export const STRETCH_HEADING = 'Overall size';
/** The section's heading for ONE part (part-stretch spec C2): its panel already has `Size`. */
export const STRETCH_PART_HEADING = 'Stretch';
export const STRETCH_AT = 'Stretch at';
export const AXIS_LABEL: Record<0 | 1 | 2, string> = { 0: 'Width (X)', 1: 'Height (Y)', 2: 'Depth (Z)' };
export const FROM_WORD: Record<0 | 1 | 2, string> = { 0: 'from the left', 1: 'from the bottom', 2: 'from the back' };
export const STRETCH_MIDDLE = 'Middle';
export const STRETCH_GO = 'Stretch';
export const STRETCH_CANCEL = 'Cancel';

/** The preview line: `<from> → <to>: grows <names> · moves <n> · <m> stay`. `names` are the grown parts' names in plan
 *  order: the first 4, then ` +N`; none reads `grows nothing`. `moves` counts occurrences (the plan's list, undeduped). */
export function previewText(
  plan: { from: number; to: number; moves: readonly string[]; stays: readonly string[]; rows?: readonly RowCount[] }, names: string[],
  units: Units,
): string {
  return previewHead(plan, names, units) + rowsText(plan.rows ?? []);
}

/** ` · Side's hole row 16 → 18 holes`, one per distinct change, a repeat counted (` ×2`): two rows of one part alike read once. */
function rowsText(rows: readonly RowCount[]): string {
  const seen = new Map<string, number>();
  for (const r of rows) {
    const t = `${r.part}'s hole row ${r.from} → ${r.to} hole${r.to === 1 ? '' : 's'}`;
    seen.set(t, (seen.get(t) ?? 0) + 1);
  }
  return [...seen].map(([t, n]) => ` · ${t}${n > 1 ? ` ×${n}` : ''}`).join('');
}

function previewHead(
  plan: { from: number; to: number; moves: readonly string[]; stays: readonly string[] }, names: string[], units: Units,
): string {
  const grown = names.length === 0 ? 'nothing' : names.slice(0, 4).join(', ') + (names.length > 4 ? ` +${names.length - 4}` : '');
  const head = `${formatLength(plan.from, units)} → ${formatLength(plan.to, units)}: grows ${grown}`;
  // Nothing moved and nothing stayed (one part, fu 545 C5): the two counts would only read `moves 0 · 0 stay`.
  if (plan.moves.length === 0 && plan.stays.length === 0) return head;
  return `${head} · moves ${plan.moves.length} · ${plan.stays.length} stay`;
}
