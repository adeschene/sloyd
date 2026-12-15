import type { Plug } from './plugs';
import { ceilToTick, formatLength, type Units } from '../units/length';

/**
 * The words for plugs as cut-list pieces (fu 573): THE one home (invariant 19) of the cut list's Plugs block. Lengths go through
 * `units/length.ts` with the document's units (inv 52). Words approved with the spec (2026-12-15).
 */

/** The Plugs block's heading, and its region's accessible name. */
export const PLUGS_HEADING = 'Plugs';

/** One Plugs row: `N × <diameter> dia × <length> long, <material>, cut with a <diameter> plug cutter; glue in with the grain
 *  matched, trim flush`. The diameter is the counterbore's, exact; the length is the BLANK's, rounded UP to the display tick
 *  (`ceilToTick`, as `pegRowLine`); `materialLabel` is the catalog label. */
export function plugRowLine(qty: number, p: Plug, materialLabel: string, units: Units): string {
  const dia = formatLength(p.diameter, units);
  return `${qty} × ${dia} dia × ${formatLength(ceilToTick(p.length, units), units)} long, ${materialLabel}, cut with a ${dia} plug cutter; glue in with the grain matched, trim flush`;
}

/** Fu 1097 (fu 1072's `pegSheetNote` analogue): the note under `Plug wood` when the plugs take the part's own sheet good (unpicked,
 *  `plugsOf`), which a plug cutter cannot make a face-grain plug from. `sheet` is the catalog label. A note only: nothing written.
 *  Words approved 2026-12-15. */
export const plugSheetNote = (sheet: string) => `${sheet} is a sheet, not solid wood: pick a solid wood for the plugs.`;
