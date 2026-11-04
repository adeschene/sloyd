import type { Board, FlatDocument, MiterKey } from './types';
import type { V3 } from './angleCuts';
import { hasMiterKeys, keyEdge, keyPrism, miterKeysOf } from './miterKeys';
import { miterKeyFaults } from './miterKeyFaults';
import { slotFace } from './miterSlots';
import { ceilToGrid } from './splines';
import { toWorld } from './snapPoints';
import { partBounds } from './worldBounds';
import { TOUCH } from './checkTolerances';

/**
 * The KEY JOINT (keyed miters spec §6; invs 38, 39 (d)): THE recogniser, in the WORLD (`worldParts` entries, so the two parts
 * may sit in different assemblies or under mirrors), on `splineJoints`' structure. Nothing about the joint is stored: it is
 * read off two parts' key kerfs every time, and the key that fills it is derived (`keyOf`), never a part.
 *
 * The FIFTH exception to "holes are ignored by every check" (inv 38; the seated round tenon, the dowel joint, the seated rect
 * tenon and the spline joint are the others): a kerf is hole-like and never in the bodies, so it decides no overlap, contact,
 * footprint or weight there — except that a matched pair of kerfs joins its two parts in `partners` (inv 39 (d), toward the
 * floor only).
 *
 * Comparisons at 1e-9 (the kept normals) and at `TOUCH` (where the faces and the kerfs meet: the checks' own contact tolerance;
 * never a looser one).
 */

export interface KeyJoint {
  /** Board indices into `doc.boards`, `a < b`. */
  a: number;
  b: number;
  /** The kerf pairs, in `a`'s stored (canonical) kerf order: `ka` on `a`, `kb` on `b`. At least one (C3). */
  pairs: { ka: string; kb: string }[];
}

const EPS = 1e-9;
const sub = (p: readonly number[], q: readonly number[]): V3 => [p[0]! - q[0]!, p[1]! - q[1]!, p[2]! - q[2]!];
const dot = (p: readonly number[], q: readonly number[]) => p[0]! * q[0]! + p[1]! * q[1]! + p[2]! * q[2]!;
const world = (b: Board, p: readonly number[]): V3 => toWorld(b, { length: p[0]!, width: p[1]!, thickness: p[2]! });

/** A kerf in the world: its four MITER-FACE vertices (P and Q = P + depth·e, at the run's near and far faces), a point on its
 *  miter face's plane and the face's kept normal (into the wood). */
interface WorldKey { id: string; face: V3[]; o: V3; n: V3 }

/**
 * The kerf in world terms, null when it has no prism. Every point goes through `toWorld` (the turn, the lean, the min corner);
 * the normal is the world image of the miter face's part-local kept normal (`slotFace`'s `n`), as the difference of two `toWorld`
 * images (an affine map's linear part: inv 44's frame, never `board[dim] − u`).
 */
function worldKey(b: Board, k: MiterKey): WorldKey | null {
  const f = slotFace(b, k.end);
  const p = f && keyPrism(b, k);
  if (!f || !p) return null;
  const o = world(b, p.near[0]);
  const n = sub(world(b, [p.near[0][0] + f.n[0], p.near[0][1] + f.n[1], p.near[0][2] + f.n[2]]), o);
  return { id: k.id, face: [p.near[0], p.near[1], p.far[0], p.far[1]].map((q) => world(b, q)), o, n };
}

/** Every vertex of `p` within `TOUCH` of some vertex of `q`. */
const covered = (p: readonly V3[], q: readonly V3[]) => p.every((x) => q.some((y) => Math.hypot(...sub(x, y)) <= TOUCH));

/**
 * Whether world kerfs `x` (on part a) and `y` (on part b) are a KEY PAIR (spec §6), both already fault-free (condition 1):
 * 2. the miter faces coincide: the kept normals opposite to 1e-9 (each component of their sum), and `y`'s face within `TOUCH`
 *    of `x`'s plane;
 * 3. the two kerfs' four miter-face vertices coincide as SETS within `TOUCH`, both ways round (so the edges, the depths and the
 *    kerf runs agree to `TOUCH`).
 * The plane clause of 2 is implied by 3 (the vertices lie on the faces); it stays, as the spec states it, and is cheap. The
 * REVERSE cover is load-bearing (`isSplinePair`'s reason): when a kerf is 2·`TOUCH` or narrower, its near and far vertices can
 * both match ONE of `y`'s, so the forward cover passes a run far narrower than `y`'s.
 */
function isKeyPair(x: WorldKey, y: WorldKey): boolean {
  if (![0, 1, 2].every((k) => Math.abs(x.n[k]! + y.n[k]!) <= EPS)) return false;
  if (Math.abs(dot(x.n, sub(y.o, x.o))) > TOUCH) return false;
  return covered(x.face, y.face) && covered(y.face, x.face);
}

/**
 * Every key JOINT in `doc` (spec §6): each pair of parts (in world order, `a < b`) joined by ONE OR MORE key pairs (C3: one
 * glued key is a joint). Only FAULT-FREE kerfs take part (`miterKeyFaults`, the ONE decider, condition 1). Kerfs are matched in
 * world order — `a`'s kerfs in stored order, each against the later parts' kerfs in world and stored order — and each kerf is
 * used in at most ONE pair, the first match (`splineJoints`' rule). Only parts whose bounds come within `TOUCH` (`partBounds`,
 * the lean included) are compared, and a part with no fault-free kerf is skipped before any pair geometry. A frame-type end
 * may pair with a case-type end (C9: a key follows the edge). Empty for a key-free document.
 */
export function keyJoints(doc: FlatDocument): KeyJoint[] {
  const boards = doc.boards;
  const keys: (WorldKey[] | null)[] = boards.map((b) => {
    if (!hasMiterKeys(b)) return null;
    const ws = miterKeysOf(b).flatMap((k) => {
      if (miterKeyFaults(b, k, doc.bandTypes).length > 0) return [];
      const w = worldKey(b, k);
      return w ? [w] : [];
    });
    return ws.length > 0 ? ws : null;
  });
  const bounds = boards.map((b, k) => (keys[k] ? partBounds(b) : null));
  const near = (i: number, j: number) => {
    const p = bounds[i]!;
    const q = bounds[j]!;
    return [0, 1, 2].every((k) => p.min[k]! <= q.max[k]! + TOUCH && q.min[k]! <= p.max[k]! + TOUCH);
  };
  const used = boards.map(() => new Set<string>());
  const out: KeyJoint[] = [];
  for (let i = 0; i < boards.length; i += 1) {
    if (!keys[i]) continue;
    for (let j = i + 1; j < boards.length; j += 1) {
      if (!keys[j] || !near(i, j)) continue;
      const pairs: KeyJoint['pairs'] = [];
      for (const x of keys[i]!) {
        if (used[i]!.has(x.id)) continue;
        const y = keys[j]!.find((w) => !used[j]!.has(w.id) && isKeyPair(x, w));
        if (!y) continue;
        used[i]!.add(x.id);
        used[j]!.add(y.id);
        pairs.push({ ka: x.id, kb: y.id });
      }
      if (pairs.length >= 1) out.push({ a: i, b: j, pairs });
    }
  }
  return out;
}

/** The key of a joint pair (spec §6, C6): its BLANK, `base` × `height`, each rounded UP to the grid, `kerf` thick, and its
 *  material. */
export interface Key { base: number; height: number; kerf: number; material: Board['material'] }

/** The pair's two kerfs, resolved: part `a` and its kerf `ka`, part `b` and its kerf `kb`. */
function pairKeys(doc: FlatDocument, j: KeyJoint, k: number): { a: Board; ka: MiterKey; b: Board; kb: MiterKey } {
  const pair = j.pairs[k]!;
  const a = doc.boards[j.a]!;
  const b = doc.boards[j.b]!;
  return { a, ka: miterKeysOf(a).find((x) => x.id === pair.ka)!, b, kb: miterKeysOf(b).find((x) => x.id === pair.kb)! };
}

/**
 * The key of pair `k` of joint `j` (spec §6), derived, never stored, not a part. Its shape is the union of the two kerfs'
 * triangles: apex at the corner's edge, height `depth` along the shared `e` (the bisector), each half `depth · tan θ` wide
 * (the right triangle at Q, θ that part's wedge at the long point), so the base is `ka.depth·tan θa + kb.depth·tan θb` —
 * `2·depth·tan θ` when the two θ agree (every joinable square corner: C's observation), the general sum when a corner's miters
 * split it unevenly. The blank is that triangle's bounding rectangle, `base` × `height` (`ka.depth`), each rounded UP to the
 * planner's grid (`ceilToGrid`: 1/16", or 1 mm in a metric project; C6: a key is cut oversize and trimmed flush, never short),
 * `ka.kerf` thick (the pair's kerfs agree to `TOUCH` by the recogniser), in `ka`'s stored `material`, else part `a`'s (the
 * spline's rule: the material is never a joint condition).
 */
export function keyOf(doc: FlatDocument, j: KeyJoint, k: number): Key {
  const { a, ka, b, kb } = pairKeys(doc, j, k);
  // Both kerfs are fault-free (condition 1), so both edges exist.
  const ta = keyEdge(a, ka.end)!.theta;
  const tb = keyEdge(b, kb.end)!.theta;
  const base = ka.depth * Math.tan(ta) + kb.depth * Math.tan(tb);
  return { base: ceilToGrid(base, doc.units), height: ceilToGrid(ka.depth, doc.units), kerf: ka.kerf, material: ka.material ?? a.material };
}
