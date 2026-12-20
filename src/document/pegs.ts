import type { Board, FlatDocument } from './types';
import { drawbore, mortiseJoints } from './mortiseJoints';
import { mortisePinHoles, mortisesOf } from './mortises';
import { rectTenonsOf } from './rectTenons';
import { ceilToGrid } from './splines';
import { roundPin, tenonJoints } from './tenonJoints';
import { tenonsOf } from './roundTenons';
import { hasSocketPin } from './holes';
import { socketPinHole } from './socketPins';
import { boxPinSet, boxPinnedCorners } from './boxPins';

/**
 * Drawbore pegs as cut-list pieces (fu 1057, drawbore pegs spec): THE one home of a peg's BLANK. No peg count, size or product is
 * stored (inv 55's spirit); every peg is derived from a DRAWBORED joint (`drawbore(...).state === 'drawbored'`: a half, a misaligned
 * or an unpinned joint gets none), one per bore of the mortise's pin (`mortisePinHoles`: a pair gives two), each at its own bore's
 * depth. The peg is the mortise's picked wood (`pegMaterial`, fu 1067, stored on the mortise only), else the MORTISED part's (`b.material`). Weight needs nothing: a pin never enters a body (inv 50), so the
 * peg's wood is already in the part. Words are `pegText.ts`'; this file imports no `units` value (the `→ units` edge rule).
 *
 * A ROUND pin (fu 1108, round pegs spec D1) gives one peg per joint whose `roundPin` is `pinned` or `drawbored` (a round pin is
 * one bore; draw 0 is a peg too), at the socket's pin bore depth (`socketPinHole`: right across the socketed part, or to its stop, `pinDepth`, fu 1106), of the socket
 * row's picked wood (`pegMaterial`), else the SOCKETED part's. Rect pegs come first, then round, each in joint order.
 *
 * A PINNED box-joint corner (fu 490, pinned box joints spec D5; `boxPinnedCorners`, `boxPins.ts`) gives one peg, its run the corner's
 * J, of the corner's first part's wood (`ends[0]`, document order); after the round ones, in corner order.
 */

/** The drive-and-trim allowance added to a bore's depth (the peg stands proud of the bore and is pointed at one end). */
const PEG_DRIVE = 1;
/** The blank's section over the bore: square stock, `diameter + PEG_OVER`, planed or turned to plate to the bore. */
const PEG_OVER = 1 / 16;

/** One peg's blank: `length` rounded UP to the document's grid (never short), a square `section`, the bore's `diameter` it plates
 *  to, `material` the mortise's pick, else the mortised part's. */
export interface Peg { length: number; section: number; diameter: number; material: string }

/** Whether `b` has a pinned mortise (the gate: only then are the joints walked). */
export const hasPins = (b: Board) => mortisesOf(b).some((m) => m.pinDiameter !== undefined) || b.holes.some(hasSocketPin)
  || (b.cuts.length > 0 && b.holes.some((r) => boxPinSet(b, r) !== null));

/** Every peg of `flat` (hidden parts and every Definition copy count, inv 43): joint order (`mortiseJoints`), then bore order;
 *  empty when no part carries a pin. */
export function pegsOf(flat: FlatDocument): Peg[] {
  if (!flat.boards.some(hasPins)) return [];
  const out: Peg[] = [];
  const joined = flat.boards.some((b) => mortisesOf(b).some((m) => m.pinDiameter !== undefined) || b.holes.some(hasSocketPin));
  for (const j of joined ? mortiseJoints(flat) : []) {
    const a = flat.boards[j.tenonPart]!, b = flat.boards[j.mortisePart]!;
    const t = rectTenonsOf(a).find((x) => x.id === j.tenon), m = mortisesOf(b).find((x) => x.id === j.mortise);
    if (!t || !m || m.pinDiameter === undefined || drawbore(a, t, b, m)?.state !== 'drawbored') continue;
    for (const h of mortisePinHoles(b, m)) {
      out.push({ length: ceilToGrid(h.depth + PEG_DRIVE, flat.units), section: m.pinDiameter + PEG_OVER, diameter: m.pinDiameter, material: m.pegMaterial ?? b.material });
    }
  }
  for (const j of joined ? tenonJoints(flat) : []) {
    const a = flat.boards[j.a]!, b = flat.boards[j.b]!;
    const t = tenonsOf(a).find((x) => x.id === j.tenon), r = b.holes.find((x) => x.id === j.row);
    if (!t || !r || !hasSocketPin(r)) continue;
    const state = roundPin(a, t, b, r)?.state;
    const h = socketPinHole(b, r);
    if ((state !== 'pinned' && state !== 'drawbored') || !h) continue;
    const d = r.pinDiameter as number;
    out.push({ length: ceilToGrid(h.depth + PEG_DRIVE, flat.units), section: d + PEG_OVER, diameter: d, material: r.pegMaterial ?? b.material });
  }
  // Fu 490 (pinned box joints spec D5): one peg per PINNED corner, its run the corner's J, the corner's first part's wood.
  for (const p of boxPinnedCorners(flat.boards)) {
    const d = p.diameter;
    out.push({ length: ceilToGrid(p.run + PEG_DRIVE, flat.units), section: d + PEG_OVER, diameter: d, material: flat.boards[p.bores[0].part]!.material });
  }
  return out;
}
