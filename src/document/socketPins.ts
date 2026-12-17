import type { Board, Dimension, HoleRow } from './types';
import type { V3 } from './angleCuts';
import { DIMENSION_ORDER } from './geometry';
import { hasSocketPin, holeEnvelope, holeInstances, radiusAlong, type Hole } from './holes';
import { honouredHoles } from './holeFaults';
import { camRowIds } from './camBolt';
import { hasMortisePin, mortiseHulls, mortisePinHoles, mortisesOf } from './mortises';
import { boreHull, hullsMeet } from './hulls';
import { roundPinHole, tenonsOf } from './roundTenons';
import { hasTenonPin, rectTenonsOf, tenonPinHoles } from './rectTenons';
import { EPS } from './tolerance';

/*
 * The socket's half of a pin through a round tenon (fu 1099 (d), round pins spec R3, R5): a hole row's own pin bore and its ONE
 * decider. Never a hole fault (`holeFaults` ignores the pin keys) and never part of `seatedIn` (spec R11).
 */

const finitePositive = (x: unknown): x is number => typeof x === 'number' && Number.isFinite(x) && x > 0;

/** The pin's numbers are usable: both positive and finite, the dimension not the row's face. */
function usable(r: HoleRow): boolean {
  return finitePositive(r.pinDiameter) && finitePositive(r.pinAt) && r.pinAcross !== undefined && r.pinAcross !== r.face
    && (r.pinFrom === 'min' || r.pinFrom === 'max');
}

/**
 * A socket row's pin bore as a `Hole` (spec R3), board-local, NOT judged (`socketPinFaults` decides; `pinHoles` draws only a clean
 * one): a bore of `pinDiameter` along `pinAcross`, its mouth on the `pinFrom` face, right through the part, its axis crossing the
 * row's FIRST bore's axis `pinAt` in from the row's OWN mouth along the bit (builder check Q3). Row `pin:<row id>`, index 0. Null
 * for an unpinned row or one whose numbers are unusable.
 */
export function socketPinHole(b: Pick<Board, Dimension>, r: HoleRow): Hole | null {
  if (!hasSocketPin(r) || !usable(r)) return null;
  const h = holeInstances(b, r)[0];
  if (!h) return null;
  const at = r.pinAt as number;
  const across = r.pinAcross as Dimension;
  const i = DIMENSION_ORDER.indexOf(across);
  const centre: V3 = [h.centre[0] + at * h.bit[0], h.centre[1] + at * h.bit[1], h.centre[2] + at * h.bit[2]];
  const dir = r.pinFrom === 'min' ? 1 : -1;
  centre[i] = dir > 0 ? 0 : b[across];
  const bit: V3 = [0, 0, 0];
  bit[i] = dir;
  const depth = b[across];
  return { row: `pin:${r.id}`, index: 0, axis: across, dir, centre, radius: (r.pinDiameter as number) / 2, depth, through: true, bit, reach: depth };
}

export type SocketPinFault = 'not-plain' | 'tilted' | 'bad-axis' | 'leaves-socket' | 'too-wide' | 'meets';

/**
 * THE socket pin decider (spec R5), NEVER a kind of `holeFaults`. Empty for an unpinned row. In order:
 * - `not-plain`: the row is not one plain bore (`count` 1, no head or exit head, not `open`, not a cam row);
 * - `tilted`: the row carries a tilt (v1 pins only an untilted socket, spec R1);
 * - `bad-axis`: `pinAcross` is the row's own `face`;
 * - `leaves-socket`: a pin number not finite and positive, a side not min or max, `pinAt − r ≤ 0`, or `pinAt + r ≥` the socket's
 *   depth (a through socket's: the part's face dimension; Claude's call beyond the spec's "blind": a pin past the far face of a
 *   through socket leaves it just as surely);
 * - `too-wide`: `pinDiameter ≥` the socket's diameter at `pinAt + r` (`radiusAlong` on a reamed row);
 * - `meets`: the pin's bounding prism meets another stored hole's (`honouredHoles`, the row's own skipped), another mortise's
 *   pieces, a pinned mortise's pin bore, another socket's pin bore (read RAW, so two crossing pins each report it), or a tenon pin's
 *   bore on the same part, round (`roundPinHole`) or rect (`tenonPinHoles`), read RAW (fu 1110 (c); one-sided: the tenon pin's own
 *   decider has no `meets`, as with a mortise pin), touching included (the rect `mortisePinFaults` rule).
 */
export function socketPinFaults(b: Board, r: HoleRow): SocketPinFault[] {
  if (!hasSocketPin(r)) return [];
  const out: SocketPinFault[] = [];
  if (r.count !== 1 || r.head !== undefined || r.exitHead !== undefined || r.open === true || camRowIds(b).has(r.id)) out.push('not-plain');
  if ((r.tiltAlong ?? 0) !== 0 || (r.tiltAcross ?? 0) !== 0) out.push('tilted');
  if (r.pinAcross === r.face) out.push('bad-axis');
  const h = holeInstances(b, r)[0];
  if (!usable(r) || !h) {
    if (!out.includes('bad-axis')) out.push('leaves-socket');
    return out;
  }
  const d = r.pinDiameter as number, a = r.pinAt as number, rad = d / 2;
  const depth = r.depth === 'through' ? b[r.face] : r.depth;
  if (a - rad <= EPS || a + rad >= depth - EPS) out.push('leaves-socket');
  if (d >= 2 * radiusAlong(h, a + rad) - EPS) out.push('too-wide');
  const pin = socketPinHole(b, r);
  if (pin) {
    const mine = boreHull(pin);
    const others = [
      ...honouredHoles(b).filter((o) => o.row !== r.id).flatMap((o) => holeEnvelope(o).map(boreHull)),
      ...mortiseHulls(b),
      ...mortisesOf(b).filter(hasMortisePin).flatMap((m) => mortisePinHoles(b, m).map(boreHull)),
      ...b.holes.filter((o) => o.id !== r.id).map((o) => socketPinHole(b, o)).filter((o): o is Hole => o !== null).map(boreHull),
      // A tenon pin's bore on the same part (fu 1110 (c)): a round tenon's or a rect tenon's, met only by a socket in its end.
      ...tenonsOf(b).map((t) => roundPinHole(b, t)).filter((o): o is Hole => o !== null).map(boreHull),
      ...rectTenonsOf(b).filter(hasTenonPin).flatMap((t) => tenonPinHoles(b, t).map(boreHull)),
    ];
    if (others.some((o) => hullsMeet(mine, o))) out.push('meets');
  }
  return out;
}
