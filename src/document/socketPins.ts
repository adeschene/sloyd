import type { Board, Dimension, HoleRow } from './types';
import type { V3 } from './angleCuts';
import { DIMENSION_ORDER } from './geometry';
import { hasSocketPin, holeEnvelope, holeInstances, radiusAlong, type Hole } from './holes';
import { honouredHoles } from './holeFaults';
import { camRowIds } from './camBolt';
import { hasMortisePin, MIN_PIN_SKIN, mortiseHulls, mortisePinHoles, mortisesOf } from './mortises';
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

/** The pin's crossing with its socket (fu 1106, staked pins spec K5, K7): the socket's first bore, its UNIT bit `u`, the axis
 *  point `s` the pin crosses (`pinAt` ALONG the bit from the row's own mouth: a hole's `bit` is not unit on a tilted row), the
 *  pin's unit direction `e` (into the part from `pinFrom`), `sin θ` between the pin and the socket axis, and `L`, the socket's
 *  length along its bit (`depth` when blind, `reach·|bit|` when through). Null for an unpinned or unusable row. */
function crossing(b: Pick<Board, Dimension>, r: HoleRow): { h: Hole; u: V3; s: V3; e: V3; sin: number; L: number } | null {
  if (!hasSocketPin(r) || !usable(r)) return null;
  const h = holeInstances(b, r)[0];
  if (!h) return null;
  const len = Math.hypot(h.bit[0], h.bit[1], h.bit[2]);
  const u: V3 = [h.bit[0] / len, h.bit[1] / len, h.bit[2] / len];
  const at = r.pinAt as number;
  const s: V3 = [h.centre[0] + at * u[0], h.centre[1] + at * u[1], h.centre[2] + at * u[2]];
  const i = DIMENSION_ORDER.indexOf(r.pinAcross as Dimension);
  const e: V3 = [0, 0, 0];
  e[i] = r.pinFrom === 'min' ? 1 : -1;
  const sin = Math.sqrt(Math.max(0, 1 - u[i]! * u[i]!));
  return { h, u, s, e, sin, L: h.through ? h.reach * len : h.depth };
}

/**
 * A socket row's pin bore as a `Hole` (spec R3), board-local, NOT judged (`socketPinFaults` decides; `pinHoles` draws only a clean
 * one): a bore of `pinDiameter` along `pinAcross`, its mouth on the `pinFrom` face, right through the part or STOPPED `pinDepth`
 * deep (fu 1106, staked pins spec K2, K5), its axis crossing the row's FIRST bore's axis `pinAt` in from the row's OWN mouth ALONG
 * the bit (builder check Q3; fu 1106: along the unit bit, which a tilted row needs). Row `pin:<row id>`, index 0. Null for an
 * unpinned row or one whose numbers are unusable.
 */
export function socketPinHole(b: Pick<Board, Dimension>, r: HoleRow): Hole | null {
  const c = crossing(b, r);
  if (!c) return null;
  const across = r.pinAcross as Dimension;
  const i = DIMENSION_ORDER.indexOf(across);
  const centre: V3 = [...c.s];
  const dir = r.pinFrom === 'min' ? 1 : -1;
  centre[i] = dir > 0 ? 0 : b[across];
  const bit: V3 = [0, 0, 0];
  bit[i] = dir;
  const stopped = r.pinDepth !== undefined;
  const depth = stopped ? (r.pinDepth as number) : b[across];
  return { row: `pin:${r.id}`, index: 0, axis: across, dir, centre, radius: (r.pinDiameter as number) / 2, depth, through: !stopped, bit, reach: depth };
}

/** The distance from the pin's `pinFrom` face, along the pin, to the socket's FAR wall where the pin crosses it (fu 1106, staked
 *  pins spec K7, K10): the axis point's distance plus the socket's radius there over `sin θ`. THE one home (the stop's fault and
 *  the panel's default read it). Null for an unpinned or unusable row. */
export function socketPinFarWall(b: Pick<Board, Dimension>, r: HoleRow): number | null {
  const c = crossing(b, r);
  if (!c || c.sin <= EPS) return null;
  const i = DIMENSION_ORDER.indexOf(r.pinAcross as Dimension);
  const fromFace = r.pinFrom === 'min' ? c.s[i]! : b[r.pinAcross as Dimension] - c.s[i]!;
  return fromFace + radiusAlong(c.h, r.pinAt as number) / c.sin;
}

/**
 * fu 1122 (b): the pin leaves its socket somewhere across it, not only on the axis. The pin runs along a part dimension other than
 * the row's face, so it is PARALLEL to the face the socket enters (and to a through socket's far face): its distance below that
 * face is the same all along it, `a·cos α` for α the bit's angle from the face's normal (`|u[face]|`). So it breaks the mouth
 * face unless `a·cos α > r`, and a through socket's far face unless `(L − a)·cos α > r`. A blind socket's floor is square to the
 * bit at `L`; across the socket the pin's axial reach grows by the wall's `R·|cot θ|`: its deepest point, on the far side of its
 * circle where it meets the wall, is `a + R·|cot θ| + r/sin θ` (a reamed wall `R₀ − k·s` solved for that `s`), which must stay
 * short of `L`. On an untilted row (cos α = sin θ = 1, cot θ = 0) these are the old axis tests `a ± r`; on a tilted row each is at
 * least as strict, so a pin the old test faulted still faults. The 1e-9 margins are the old test's.
 */
function leavesSocket(r: HoleRow, c: { h: Hole; u: V3; sin: number; L: number }, a: number, rad: number): boolean {
  const ca = Math.abs(c.u[DIMENSION_ORDER.indexOf(r.face)]!);
  if (a * ca - rad <= EPS) return true;
  if (c.h.through) return (c.L - a) * ca - rad <= EPS;
  const cot = Math.sqrt(Math.max(0, 1 - c.sin * c.sin)) / c.sin;
  const k = c.h.taper ?? 0;
  const deepest = (a + radiusAlong(c.h, 0) * cot + rad / c.sin) / (1 + k * cot);
  return deepest >= c.L - EPS;
}

export type SocketPinFault = 'not-plain' | 'bad-axis' | 'leaves-socket' | 'too-wide' | 'stops-short' | 'breaks-out' | 'meets';

/**
 * THE socket pin decider (spec R5), NEVER a kind of `holeFaults`. Empty for an unpinned row. In order:
 * - `not-plain`: the row is not one plain bore (`count` 1, no head or exit head, not `open`, not a cam row);
 * - `bad-axis`: `pinAcross` is the row's own `face`;
 * - `leaves-socket`: a pin number not finite and positive, a side not min or max, or the pin leaving the socket anywhere across it
 *   (`leavesSocket`, fu 1122 (b): the mouth face, a through socket's far face, a blind floor at the wall; on an untilted row the
 *   old axis tests `pinAt ± r` inside the socket's length); θ the angle between the pin and the socket axis, 90° on an untilted row
 *   (fu 1106, staked pins spec K7: a tilted row is no longer a fault);
 * - `too-wide`: `pinDiameter ≥` the socket's diameter at `pinAt + r/sin θ` (`radiusAlong` on a reamed row);
 * - `stops-short` (fu 1106, K7): a STOPPED pin's `pinDepth < socketPinFarWall + pinDiameter` (it must cross the socket and bear one
 *   diameter past its far wall, the rect stopped pin's S4 rule); `breaks-out`: less than `MIN_PIN_SKIN` left past its tip;
 * - `meets`: the pin's bounding prism meets another stored hole's (`honouredHoles`, the row's own skipped), another mortise's
 *   pieces, a pinned mortise's pin bore, another socket's pin bore (read RAW, so two crossing pins each report it), or a tenon pin's
 *   bore on the same part, round (`roundPinHole`) or rect (`tenonPinHoles`), read RAW (fu 1110 (c); one-sided: the tenon pin's own
 *   decider has no `meets`, as with a mortise pin), touching included (the rect `mortisePinFaults` rule).
 */
export function socketPinFaults(b: Board, r: HoleRow): SocketPinFault[] {
  if (!hasSocketPin(r)) return [];
  const out: SocketPinFault[] = [];
  if (r.count !== 1 || r.head !== undefined || r.exitHead !== undefined || r.open === true || camRowIds(b).has(r.id)) out.push('not-plain');
  if (r.pinAcross === r.face) out.push('bad-axis');
  const c = crossing(b, r);
  if (!c || c.sin <= EPS) {
    if (!out.includes('bad-axis')) out.push('leaves-socket');
    return out;
  }
  const d = r.pinDiameter as number, a = r.pinAt as number, rad = d / 2;
  // Along the (tilted) socket axis the pin spans `r / sin θ` each side of its crossing (fu 1106, K7); its WIDTH square to both
  // axes is `d` whatever the angle, so `too-wide` reads the socket's diameter at the narrow side of that span.
  const ext = rad / c.sin;
  if (leavesSocket(r, c, a, rad)) out.push('leaves-socket');
  if (d >= 2 * radiusAlong(c.h, a + ext) - EPS) out.push('too-wide');
  if (r.pinDepth !== undefined) {
    const far = socketPinFarWall(b, r);
    if (far !== null && r.pinDepth < far + d - 1e-9) out.push('stops-short');
    if (b[r.pinAcross as Dimension] - r.pinDepth < MIN_PIN_SKIN - 1e-9) out.push('breaks-out');
  }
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
