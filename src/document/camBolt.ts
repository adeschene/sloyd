// The cam-and-bolt recogniser (cam-and-bolt spec §3.1): the ONE place a face bore (the cam) and an edge bore (the bolt)
// meeting on purpose are recognised. By SHAPE, on `Hole` instances (count and pitch line up hole for hole); nothing is
// stored. A leaf over holes.ts (holes.ts must never import this). Every comparison is conservative: a borderline pair is
// NOT a pair, so it stays a `meets-hole` fault.
import type { Board, HoleRow } from './types';
import { DIMENSION_ORDER } from './geometry';
import { DIP_MIN, HOLE_EPS, HOLE_SEGMENTS, camFloorCase, holeInstances, pointCandidate, tiltedHole } from './holes';
import type { CamFloorCase, Hole } from './holes';

const idx = (d: Hole['axis']) => DIMENSION_ORDER.indexOf(d);

/** Clause 1 for one hole: square, headless, blind. */
const plain = (h: Hole): boolean => !tiltedHole(h) && h.head === undefined && !h.through;

/** Clauses 2–6 with `f` the face bore and `e` the edge bore. */
function meets(f: Hole, e: Hole): boolean {
  if (!plain(f) || !plain(e)) return false;
  if (e.axis === f.axis) return false;
  const a = idx(f.axis);
  const b = idx(e.axis);
  const c = 3 - a - b;
  const R = f.radius;
  const r = e.radius;
  // 3: E's axis passes through F's axis.
  if (Math.abs(e.centre[c]! - f.centre[c]!) > HOLE_EPS) return false;
  // 4: E's cross-section lies inside F's span: strictly clear of the mouth plane; the floor side is `camFloorCase` (fu 599): clear,
  // touching or dipping all pair, a centre line at or past the floor never.
  const floor: CamFloorCase = camFloorCase(f, e);
  if (floor === 'past-centre') return false;
  if (!(f.dir * (e.centre[a]! - f.centre[a]!) - r > HOLE_EPS)) return false;
  // 5: E is narrower.
  if (!(r < R - HOLE_EPS)) return false;
  // 6: E's whole bottom disc is in F's air, and E's mouth is outside F.
  const s = e.centre[b]! + e.dir * e.depth - f.centre[b]!;
  // A DIPPING pair reads the INSCRIBED radius (the 48-gon's flat is nearer the axis than R).
  const Rb = floor === 'dipping' ? R * Math.cos(Math.PI / HOLE_SEGMENTS) : R;
  if (!(s * s + r * r <= Rb * Rb - HOLE_EPS)) return false;
  return e.dir * (f.centre[b]! - e.centre[b]!) > R + HOLE_EPS;
}

/**
 * A NEAR MISS, never a pair (fu 599; read only where a `meets-hole` fault is worded): `x` and `y` fail clauses 2–6 only because
 * the bolt's centre line is at or past the cam's FLOOR (`camFloorCase` `past-centre`: the cam is shallower than the bolt's
 * centre, `t`). Then the cam's hole and `past`, the depth the cam must reach: `t + DIP_MIN` (exceeded strictly) when a DIPPING pair would
 * satisfy clause 6 (the inscribed radius) at that depth, else `t + r − DIP_MIN` (a touching or clear pair; there `past` itself pairs, δ = DIP_MIN). Confirmed with
 * `meets` on a cam a hair deeper; every depth past `past` up to the cam's bound pairs (dipping, touching, clear as it deepens:
 * the set is upward-closed). Null otherwise — already a pair, or failing any other clause. Conservative: a borderline answer is null.
 */
export function camFloorPast(x: Hole, y: Hole): { cam: Hole; past: number } | null {
  for (const [f, e] of [[x, y], [y, x]] as const) {
    if (!plain(f) || !plain(e) || e.axis === f.axis || meets(f, e)) continue;
    if (camFloorCase(f, e) !== 'past-centre') continue;   // the floor is not what fails
    const a = idx(f.axis);
    const t = f.dir * (e.centre[a]! - f.centre[a]!);
    const r = e.radius;
    const b = idx(e.axis);
    const s = e.centre[b]! + e.dir * e.depth - f.centre[b]!;
    const inscribed = f.radius * Math.cos(Math.PI / HOLE_SEGMENTS);
    const past = s * s + r * r <= inscribed * inscribed - HOLE_EPS ? t + DIP_MIN : t + r - DIP_MIN;
    if (meets({ ...f, depth: past + 1e-6, reach: past + 1e-6 }, e)) return { cam: f, past };
  }
  return null;
}

/** Each paired hole maps to its partner, both directions; an unpaired hole is absent (clauses 1–7). */
export function camPartners(holes: readonly Hole[]): Map<Hole, Hole> {
  const cands: [Hole, Hole][] = [];
  const count = new Map<Hole, number>();
  for (const f of holes) {
    for (const e of holes) {
      if (f === e || !meets(f, e)) continue;
      cands.push([f, e]);
      count.set(f, (count.get(f) ?? 0) + 1);
      count.set(e, (count.get(e) ?? 0) + 1);
    }
  }
  // 7: one to one. A hole in more than one candidate takes all of its candidates with it.
  const bad = new Set<Hole>();
  for (const [h, n] of count) if (n > 1) bad.add(h);
  const out = new Map<Hole, Hole>();
  for (const [f, e] of cands) {
    if (bad.has(f) || bad.has(e)) continue;
    out.set(f, e);
    out.set(e, f);
  }
  return out;
}

/** The face bore is the cam: it is the cam iff clause 6 holds with it as F. */
export function camRole(h: Hole, mate: Hole): 'cam' | 'bolt' {
  return meets(h, mate) ? 'cam' : 'bolt';
}

const pairedRows = (board: Board): { cam: HoleRow; bolt: HoleRow; ids: [string, string] }[] => {
  const rows = board.holes ?? [];
  const byId = new Map(rows.map((r) => [r.id, r]));
  const holes = rows.flatMap((r) => holeInstances(board, r));
  const partner = camPartners(holes);
  const out: { cam: HoleRow; bolt: HoleRow; ids: [string, string] }[] = [];
  for (const row of rows) {
    const mine = holes.filter((h) => h.row === row.id);
    if (mine.length === 0) continue;
    const mates = mine.map((h) => partner.get(h));
    if (mates.some((m) => m === undefined)) continue;
    const other = mates[0]!.row;
    if (other === row.id || mates.some((m) => m!.row !== other)) continue;
    if (!holes.filter((h) => h.row === other).every((h) => partner.has(h))) continue;
    if (holes.filter((h) => h.row === other).length !== mine.length) continue;
    if (camRole(mine[0]!, mates[0]!) !== 'cam') continue;
    out.push({ cam: row, bolt: byId.get(other)!, ids: [row.id, other] });
  }
  return out;
};

/** WHOLE pairs of rows (every hole of each row pairs with a hole of the other, counts equal), in the cam row's order. */
export function camPairRows(board: Board): { cam: HoleRow; bolt: HoleRow }[] {
  return pairedRows(board).map(({ cam, bolt }) => ({ cam, bolt }));
}

interface IdsMemo { length: number; width: number; thickness: number; ids: ReadonlySet<string> }
const idsMemo = new WeakMap<object, IdsMemo>();

/** Ids of rows with at least one paired hole. Memoised on the `board.holes` array AND the board's size (a `max`-anchored
 *  row resolves against it, so a resize that keeps the array changes the answer). */
export function camRowIds(board: Board): ReadonlySet<string> {
  const key = board.holes;
  if (key === undefined) return new Set();
  const hit = idsMemo.get(key);
  if (hit && hit.length === board.length && hit.width === board.width && hit.thickness === board.thickness) return hit.ids;
  const holes = key.flatMap((r) => holeInstances(board, r));
  const ids = new Set<string>();
  for (const h of camPartners(holes).keys()) ids.add(h.row);
  idsMemo.set(key, { length: board.length, width: board.width, thickness: board.thickness, ids });
  return ids;
}

/** Pointed bottoms spec §6: a cam-paired hole is never pointed (its floor is the cam's own geometry). Each paired hole
 *  that carries a `point` is copied without it; every other hole is the SAME object, and an array with nothing to drop is
 *  returned as is (identity, inv 50). Pairing reads no point, so pairing before or after dropping agrees. */
export function dropPairedPoints(holes: readonly Hole[]): Hole[] {
  if (!holes.some((h) => h.point !== undefined)) return holes as Hole[];
  const partner = camPartners(holes);
  if (![...partner.keys()].some((h) => h.point !== undefined)) return holes as Hole[];
  return holes.map((h) => {
    if (h.point === undefined || !partner.has(h)) return h;
    const { point: _p, ...flat } = h;
    return flat;
  });
}

/** THE row-level decider (pointed bottoms spec §6): a stored point is used only on a blind, straight row (`pointCandidate`)
 *  that is not cam-paired (`camRowIds`). Text and Properties ask it; hole geometry carries it as `Hole.point`. */
export function pointHonoured(board: Board, row: HoleRow): boolean {
  return pointCandidate(row) && !camRowIds(board).has(row.id);
}

/** Each paired hole copied with a `mate` built from its partner (its geometry, the partner's role); every other hole is
 *  returned unchanged, the same object, so an unpaired part gains no key (inv 50, byte for byte). */
export function withMates(holes: readonly Hole[]): Hole[] {
  holes = dropPairedPoints(holes);
  const partner = camPartners(holes);
  if (partner.size === 0) return holes as Hole[];
  return holes.map((h) => {
    const m = partner.get(h);
    if (!m) return h;
    return {
      ...h,
      mate: {
        role: camRole(m, h), axis: m.axis, dir: m.dir, centre: [m.centre[0], m.centre[1], m.centre[2]],
        radius: m.radius, depth: m.depth,
      },
    };
  });
}

/**
 * Spec Amended R11 (the user's ruling 2026-10-30: refused): true when a hole that was half of a recognised pair on `before`
 * is still there on `after` (the same row and index) but no longer paired — the cam moved away, the bolt shortened short
 * of it, one station of a row moved. Such an edit adds no fault (the bores no longer meet), so the fault rule alone would
 * accept it and the joint would quietly become two plain holes. A hole that goes away (fewer fittings, a deleted row) is
 * not separated. Read by the Holes panel's edit, before any mutation.
 */
export function separatesPair(before: Board, after: Board): boolean {
  const keyOf = (h: Hole) => `${h.row}\u0000${h.index}`;
  const instances = (b: Board) => b.holes.flatMap((r) => holeInstances(b, r));
  const was = new Set([...camPartners(instances(before)).keys()].map(keyOf));
  if (was.size === 0) return false;
  const now = instances(after);
  const paired = new Set([...camPartners(now).keys()].map(keyOf));
  return now.some((h) => was.has(keyOf(h)) && !paired.has(keyOf(h)));
}
