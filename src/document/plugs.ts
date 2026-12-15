import type { Board, FlatDocument } from './types';
import { ceilToGrid } from './splines';

/**
 * Plugs as cut-list pieces (fu 573, plugs spec): THE one home of a plug's BLANK. No plug count, size or product is stored (inv
 * 55's spirit): a counterbore row stores only `plug: true` (schema 64), and every hole of such a row takes one plug. The plug is
 * the counterbore's diameter (a plug cutter of that size), its depth plus `PLUG_PROUD` rounded UP to the document's grid, and the
 * row's picked `plugMaterial` (fu 1084, schema 67), else the part's own wood. Weight needs nothing (holes are ignored in weight, inv 63). Not packed in Buying (spec §4: cut from offcuts).
 * Words are `plugText.ts`'; this file imports no `units` value (the `→ units` edge rule).
 */

/** How far a plug stands proud before it is trimmed flush. */
const PLUG_PROUD = 1 / 8;

/** One plug's blank: `diameter` the counterbore's (the plug cutter's size, exact), `length` rounded UP to the grid (never short),
 *  `material` the row's picked plug wood (fu 1084), else the part's. */
export interface Plug { diameter: number; length: number; material: string }

/** Whether `b` has a plugged counterbore row, either end (the cut list's gate; fu 1087 the far end). */
export const hasPlugs = (b: Board) => b.holes.some((r) => r.plug === true || r.exitPlug === true);

/** Every plug of `flat` (hidden parts and every Definition copy count, inv 43): board order, then row order, one entry per hole
 *  of a plugged counterbore row (the mouth's plug, then the far side's, fu 1087); empty when no part has one. */
export function plugsOf(flat: FlatDocument): Plug[] {
  const out: Plug[] = [];
  for (const b of flat.boards) {
    for (const r of b.holes) {
      if (r.plug === true && r.head === 'counterbore' && r.headDiameter !== undefined && r.headDepth !== undefined) {
        const p: Plug = { diameter: r.headDiameter, length: ceilToGrid(r.headDepth + PLUG_PROUD, flat.units), material: r.plugMaterial ?? b.material };
        for (let i = 0; i < r.count; i += 1) out.push({ ...p });
      }
      // Fu 1087 (exit plug spec §5): a plugged far-side counterbore adds its own blank per hole, sized from the EXIT counterbore.
      if (r.exitPlug === true && r.exitHead === 'counterbore' && r.exitHeadDiameter !== undefined && r.exitHeadDepth !== undefined) {
        const p: Plug = { diameter: r.exitHeadDiameter, length: ceilToGrid(r.exitHeadDepth + PLUG_PROUD, flat.units), material: r.plugMaterial ?? b.material };
        for (let i = 0; i < r.count; i += 1) out.push({ ...p });
      }
    }
  }
  return out;
}
