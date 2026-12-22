import type { BandType, Board, Cut, CutFrom, Dimension, Region, Shape, SloydDocument, StoredBoard } from './types';
import { pinOfZone } from './boxPins';
import { honouredHoles, openNotch } from './holeFaults';
import type { Units } from '../units/length';
import { clippedRegion, cutsThatRemoveStock, reachedRegion } from './cuts';
import { axisDimensions, axisFrame, boardExtents, endFacing, positionAxisOf, spanToWorldOffset } from './geometry';
import { EndCutIntoError, resizeEnd } from './resizeEnd';
import { leans } from './lean';
import { holeRegion, holeTouchesBox, type Hole } from './holes';
import { TOUCH } from './checkTolerances';
import { mirrorDim } from './frames';
import { SHARED_KEYS, sharedOf } from './links';
import { resolveBoard } from './shapes';
import { offAxisWords } from './offAxisText';
import { displayNames, flatDocument, instancesOn, parentPath, partAt, worldParts } from './tree';
import { biscuitJoints } from './splines';
import { storageKey, writeBackParts } from './treeEdit';
import { notClear, slabOn, type ClearKind, type JointZone } from './jointClear';
import { storableMortise, storableRow } from './holeRebase';
import { EPS } from './tolerance';
import type { MOVE_OUT_COPY, OverlapKind } from './cornerText';
import { partBounds } from './worldBounds';
import type { Bounds } from './geometry';

/**
 * The corner planner (box-joints spec §3, §6; dovetails spec §3.1, §6): the ONE home of corner finding, the exact run-out
 * of both parts to the other's outside face, the corner-region refusals and the linked-Shape planning that every corner
 * joint shares. A joint kind (`JointKind`) supplies only what is its own: the features it refuses, how its old joint is
 * removed from an end, the per-corner layout, the cuts or features it adds at an end, its Shape-local signature and any
 * show-face slab it leaves solid. Whether an angle cut, curve, edge profile or band is clear of the joint is the ONE
 * predicate's (`jointClear.ts` `notClear`; joints on featured parts spec §4.1).
 * Pure: no store. Imports only a TYPE from `units` (CLAUDE.md, the `→ units` edge rule); every sentence comes through the
 * kind's `CornerCopy` (shared wording in `cornerText.ts`).
 */


/** One part end in one corner: the world axis `k` it runs along into the corner, the world side its end faces, where
 *  that end is judged on `k` (`at`: its face, a stored lip backed off, `reach`), the other part's OUTSIDE face on `k`
 *  (`far`) and the other part's thickness (the joint's depth). */
export interface CornerEnd { part: Board; k: number; side: -1 | 1; at: number; far: number; depth: number }
/** A corner: its two ends (in selection order) and the joint line `J`, the third world axis. `uneven` (uneven corners
 *  spec §3.1): present only on an uneven corner of a kind with `unevenCorners`, set by step 3 before any hook runs. */
export interface Corner { ends: [CornerEnd, CornerEnd]; J: number; uneven?: Uneven }

/**
 * An uneven corner (uneven corners spec §3.1, plan Global Constraints), in WORLD terms on the joint line `J`: side `hi`'s J
 * span (less its stored J lips, as the heights test reads it) contains the other side's, which is the `shared` span the
 * joint is laid out over; `below` and `above` are how far Hi runs past it at J's world min and max, each exactly `0` when
 * 1e-9 or less (at least one is more).
 */
export interface Uneven { hi: 0 | 1; shared: [number, number]; below: number; above: number }
/*
 * How `below` and `above` are recorded (uneven corners spec, Amended (build) UC-SD4 as corrected; the final-review fix):
 * identical geometry stores IDENTICAL margins wherever it sits, because they are stored (`plainMin`/`plainMax`, a box
 * joint's `base`) and the cut list compares them exactly (inv 40). A world subtraction is an ulp off at most heights.
 * - One-sided (one end equal to 1e-9): that margin is `0`, and the other is `HiJ − LoJ`, the two parts' STORED J sizes
 *   (less their stored J lips, as `heightOn` reads them), never a difference of world positions.
 * - Two-sided: `below` is the world subtraction, snapped to the display lattice (1/64" imperial, 0.1 mm = `k / 254"`
 *   metric, `onLattice`) when within 1e-9 of it, else left raw; `above` is `(HiJ − LoJ) − below`.
 * Each is then `0` when 1e-9 or less. `shared` stays Lo's world span. A two-sided placement OFF the lattice can still
 * store an ulp-different `below` at another height (cost recorded in UC-SD4).
 */

/** `v` (inches) snapped to the nearest 1/64" (imperial) or 0.1 mm (metric) when within 1e-9 of it, else `v` exactly. */
function onLattice(v: number, units: Units): number {
  const perInch = units.display === 'metric-mm' ? 254 : 64;
  const snapped = Math.round(v * perInch) / perInch;
  return Math.abs(v - snapped) <= EPS ? snapped : v;
}

/** Hi's plain margins part-local (uneven corners spec §3.3, plan Global Constraints): `[below, above]` on the part's own J
 *  min and max when its J min faces world min (`endFacing`), else swapped; each key present only when more than 1e-9.
 *  `hi` is Hi's world board (a moved clone turns as its original). Box joints reuse it (Task 8). */
export function unevenMargins(hi: Board, J: number, u: Uneven): { plainMin?: number; plainMax?: number } {
  const [mn, mx] = endFacing(hi, J, -1) === 'min' ? [u.below, u.above] : [u.above, u.below];
  return { ...(mn > EPS ? { plainMin: mn } : {}), ...(mx > EPS ? { plainMax: mx } : {}) };
}

/** One jointed end's run-out, in part terms: the run dimension `d` and its end, the move (`k`, `side`, the new size,
 *  `far`) and the depth. Kind-free: what a kind adds at the end is the kind's (`JointKind.addAt`). Replayed on a Shape's
 *  own board for a linked part. `lip` (lipped fronts spec §3.1): how far an OUTSET end runs past the other part's outside
 *  face (`JointKind.outset`), present only when > 0; the end's corner region is the last `depth + lip` of the run. */
export interface EndOp { k: number; side: -1 | 1; d: Dimension; end: CutFrom; size: number; depth: number; far: number; lip?: number }

/**
 * How a Shape's own board differs from a user's frame at one end, from the user's own `mirrored` flag along `mirrorDim`
 * (all false for an unmirrored user, and for every world part's own call). `dim`: the mirror runs along the end's run
 * dimension (the end itself is flipped; `addAt` already receives the Shape-local end). `j`: it runs along the end's joint
 * line, the part's non-thickness dimension other than `d` (a phase or an odd end is flipped). `thickness`: it runs along
 * the part's thickness (a face named on the thickness axis is flipped).
 */
export interface EndFlips { dim: boolean; j: boolean; thickness: boolean }
export const NO_FLIPS: EndFlips = Object.freeze({ dim: false, j: false, thickness: false });

/** The flips a user's own flag puts on `op`'s end (`EndFlips`). */
export function flipsOf(u: Board, op: EndOp): EndFlips {
  const m = u.mirrored === true;
  return {
    dim: m && op.d === mirrorDim(u),
    j: m && positionAxisOf(op.d, 'thickness') === mirrorDim(u),
    thickness: m && mirrorDim(u) === 'thickness',
  };
}

/**
 * A kind's copy for every sentence the corner planner can return (verbatim per kind; the shared wording lives in
 * `cornerText.ts`). `F` is the kind's plain-stock feature word, which must include `'lean'` (a leaning candidate refuses
 * with it before the per-part feature test).
 */
export interface CornerCopy<F extends string> {
  noCorner: string;
  mirrored(part: string): string;
  containers(a: string, b: string): string;
  heights(a: string, b: string): string;
  /** A candidate corner neither of whose J spans contains the other's (uneven corners spec §3.1): read only for a kind with
   *  `unevenCorners`, in place of `heights`. */
  staggered(a: string, b: string): string;
  /** The success note's line for an uneven corner (uneven corners spec §5.3): `hi` runs `below` / `above` (world, on J;
   *  each exactly 0 when none) past `lo`; `vertical` when J is world Y. Optional: a kind without it gets no such line. */
  plain?(hi: string, lo: string, below: number, above: number, units: Units, vertical: boolean): string;
  twoCorners(part: string): string;
  threeWay(part: string): string;
  plainStock(part: string, f: F | 'lean'): string;
  cutInTheWay(part: string): string;
  holeInTheWay(part: string): string;
  /** An angle cut, curve, edge profile or band not clear of a moved end's corner region or a J strip (joints on featured
   *  parts spec §4.1): the first `notClear` entry's kind. */
  featureInTheWay(part: string, f: ClearKind): string;
  linkedMate(part: string, mate: string): string;
  linkedDisagree(parts: readonly string[]): string;
  linkSplit(parts: readonly string[]): string;
  ignored(part: string): string;
  length(part: string, delta: number, units: Units): string;
  /** A part whose size along the joint-line world axis changed (the J move, step 4b): optional, for a kind with `jLips`. */
  height?(part: string, delta: number, units: Units, upright: boolean): string;
  /** A part whose corners would give it two different J moves (lipped fronts spec §3.5): optional, for a kind with `jLips`
   *  (the kind's `agree` refuses those cases first, so it is a backstop). */
  lipsDisagree?(part: string): string;
  /** Re-plan past a thinned part (fu 982 (a)): optional, for a kind with `restored` (`cornerText.ts` `MOVE_OUT_COPY`). */
  moveOut?: typeof MOVE_OUT_COPY;
}

/**
 * A corner joint kind. `P` is one corner's plan: whatever `planCorner` decides for the corner (a layout, and each side's
 * part-local facts read off the WORLD corner, e.g. a phase or an odd end). Side 0 is the corner's first end, side 1 its
 * second.
 * - `featureOf`: the first feature a part may not carry for this kind, or null (joints on featured parts spec §4.1: a lean,
 *   a round tenon or the other corner kind; angle cuts, curves, profiles and bands are judged by `notClear` instead).
 * - `endRefusal` (optional; butt biscuits spec §12 C10): what END `end` of dimension `d` of world part `b` may not carry, as the
 *   refusal sentence (`name` its display name), or null. Read in step 4 per end, on the corner's ORIGINAL part, right after
 *   `featureOf` and before the end's old joint is removed or the end moves: a feature on the end itself, which the move would carry
 *   off (a feature set out from the end is `resizeEnd`'s to rebase).
 * - `jointedDims`: the dimensions of this kind's joints STORED on a part (dovetails' `dim`, finger sets' `dim`), read by step
 *   3's three-way refusal (fu 509) and the restored retry's gate (fu 982), so this kind's only.
 * - `crossJoints` (optional; mixed corner joints, fu 503, review finding 1): the OTHER corner kind's joints stored on `b`, as
 *   its word and their ends; read by the move-out's D4.3 (`moveOutPlan`), which `featureOf` guarded while it named the other kind.
 * - `crossDimRefusal` (optional; mixed corner joints spec R2, fu 503): the OTHER corner kind stored on `b` on a dimension other
 *   than `d` (the one this action joints), as the refusal sentence, or null. Read in step 3 right after `jointedDims`' test: a
 *   part may carry both kinds only at the ends of ONE dimension (no three-way corner); the per-end rule is `endRefusal`'s.
 * - `removeAt`: remove this kind's existing joint at one end (before the end moves).
 * - `planCorner`: the corner's plan, or a refusal sentence. Called after every end has moved, once per corner in corner
 *   order, each followed at once by `addAt` for side 0 then side 1. `nameOf` gives a world part's display name.
 * - `addAt`: add the joint at `end` of `b` for `side`. For a world part `b` is its moved clone, `end` its own end and
 *   `flips` NO_FLIPS. For a Shape's own board `end` is already Shape-local and `flips` are the representative user's
 *   (`flipsOf`); the kind applies `j`/`thickness` to anything it reads on those axes. Ids are minted here.
 * - `signature`: the kind's part of one end's Shape-local signature, compared EXACTLY between linked users (after the
 *   generic run dimension and Shape-local end, before the depth and the final size).
 * - `inset` (optional; half-blind dovetails spec §3.1): how far end `side` of corner `c` stops short of the other part's
 *   outside face, or a refusal sentence. Called for every corner end after step 3's refusals and before step 4 (before ANY
 *   end moves), so it reads the corner's ORIGINAL parts (`CornerEnd.part`). A number `L > 0` builds that end's `EndOp` with
 *   `far = e.far − e.side·L` (moved `L` back into the other part), the size from that `far`, and `depth = e.depth − L`;
 *   absent, or 0, leaves the `EndOp` exactly as without the hook (box joints do not implement it).
 * - `outset` (optional; lipped fronts spec §3.1): how far end `side` of corner `c` runs PAST the other part's outside face,
 *   or a refusal sentence. Called right after `inset` for every corner end (step 3a), on the ORIGINAL parts. A number
 *   `L > 0` builds that end's `EndOp` with `far = e.far + e.side·L` (moved `L` outward), the size from that `far`,
 *   `depth = e.depth` and `lip = L`; absent, or 0, leaves the `EndOp` exactly as without the hook. Never non-zero on an end
 *   whose `inset` is non-zero.
 * - `storedLip` (optional; lipped fronts spec §3.1): the STORED lip at the world end of `b` along `k` facing `side` (0 when
 *   none). The candidate test (`reach`) judges that end at `end − side·storedLip`, so a re-plan finds a corner whose end
 *   already runs past the other part. Only a stored lip is read, never one decided in this action.
 * - `agree` (optional; lipped fronts spec §4): one look at every corner of the action, after every `inset` and `outset`
 *   (step 3a), before any end moves; a string refuses. (A per-corner hook cannot see whether a part's other end is
 *   re-planned in the same action.)
 * - `storedJLips` (optional; lipped fronts spec §3.5): the world amounts `[below, above]` that `b`'s STORED J lips add on
 *   world axis `J` (`[0, 0]` when none). Step 3's heights test judges `b`'s J span less them. Only stored lips are read.
 * - `jLips` (optional; lipped fronts spec §3.5): per corner (step 3a, after its `inset` and `outset`), the J move of side
 *   `side`'s part: its world J faces end EXACTLY at the other part's J span widened by `below` and `above` (step 4b), or
 *   null (no J lips stored and none new: nothing moves), or a refusal sentence. Every corner of one part gives the same
 *   answer once `agree` has passed (a kind's agreement carries every case where they would differ).
 * - `unevenCorners` (optional; uneven corners spec §3.1): the kind takes an UNEVEN corner, one part's J span (less its
 *   stored J lips) containing the other's: step 3 records it on the corner (`Corner.uneven`) instead of refusing, and a
 *   staggered pair refuses with `copy.staggered`. The kind lays its joint out over `uneven.shared` and leaves Hi's wood past it
 *   plain (`unevenMargins`). Without it every uneven pair refuses with `copy.heights`, exactly as before.
 * - `slab` (optional; joints on featured parts spec §3.2, §4.1): the show-face slab end `side` of corner `c` leaves solid, as
 *   its `lap` and the part-local thickness face it sits on (`outside`, on the end's part's WORLD board), or null. From the
 *   PLAN (nothing is stored yet): dovetails give it for the pins end of a half-blind or lipped corner; every other end, and
 *   every box joint, none. Read in step 4 on the corner's ORIGINAL parts (a moved clone turns as its original).
 * - `restored` (optional; fu 982 (a) D1): the kind's misfit decider's restored-thickness retry for a pair `cornerCandidate`
 *   rejects: the corner with one part replaced by its restored TWIN (the same id, a new object; the planner finds it by
 *   identity), or null. Asked only when one of the two parts stores a joint of this kind (`jointedDims`). A corner it
 *   returns is never planned as it stands: the thinned part is MOVED onto the other end (step 3b) and the pair re-tested.
 */
export interface JointKind<P, F extends string = string> {
  copy: CornerCopy<F>;
  featureOf(b: Board): F | null;
  endRefusal?(b: Board, d: Dimension, end: CutFrom, name: string): string | null;
  jointedDims(b: Board): Dimension[];
  crossDimRefusal?(b: Board, d: Dimension, name: string): string | null;
  crossJoints?(b: Board): { word: string; ends: { dim: Dimension; end: CutFrom }[] };
  removeAt(b: Board, d: Dimension, end: CutFrom): void;
  planCorner(c: Corner, ops: [EndOp, EndOp], doc: SloydDocument, nameOf: (b: Board) => string): P | string;
  addAt(b: Board, op: EndOp, end: CutFrom, plan: P, side: 0 | 1, flips: EndFlips): void;
  signature(plan: P, side: 0 | 1, flips: EndFlips): unknown[];
  inset?(c: Corner, side: 0 | 1, doc: SloydDocument, nameOf: (b: Board) => string): number | string;
  outset?(c: Corner, side: 0 | 1, doc: SloydDocument, nameOf: (b: Board) => string): number | string;
  storedLip?(b: Board, k: number, side: -1 | 1): number;
  agree?(corners: readonly Corner[], doc: SloydDocument, nameOf: (b: Board) => string): string | null;
  storedJLips?(b: Board, J: number): [number, number];
  jLips?(c: Corner, doc: SloydDocument, nameOf: (b: Board) => string): { side: 0 | 1; below: number; above: number } | null | string;
  unevenCorners?: true;
  slab?(c: Corner, side: 0 | 1, doc: SloydDocument, nameOf: (b: Board) => string): { lap: number; outside: CutFrom } | null;
  restored?(a: Board, b: Board): Corner | null;
  /** The part's STORED zones of this kind with their exemptions (fu 660): what its kept-overlap notes judge. A re-plan exempts a
   *  feature already in the stored zone at the SAME end (`keptAt`), so an overlap a later edit left is kept, never refused. */
  storedZones?(b: Board): NotedZone[];
}

/** A joint zone with what its judgement exempts (fu 506): `through`, the run depth a cut running straight through the end along
 *  `dim` must pass (`cutRunsThrough`), or null for a lipped front's J strip (no exemption); `own`, the ids of the joint's own cuts
 *  (a finger set's notches). */
export interface NotedZone { z: JointZone; through: number | null; own: readonly string[] }

/** The features of `b` meeting zone `n` (fu 506, fu 660): the four kinds `notClear` judges, then the hole rows (`holeTouchesBox`)
 *  and the stock-removing cuts (`meetsRegion` over the cut's `reachedRegion`, less the run-through and own-cut exemptions), in that
 *  order. Mortises are judged by `jointOverlap.ts` (a mortised part never reaches the corner planner, `featureOf`). The ONE zone
 *  reading the kept-overlap notes and the planner's `keptAt` share. */
export function zoneHits(b: Board, n: NotedZone, bandTypes: readonly BandType[]): { kind: OverlapKind; id: string }[] {
  // Fu 490 (pinned box joints spec D3a): a box-pin bore at THIS zone's set is the joint's own, never an overlap.
  const pins = new Set(b.holes.filter((r) => pinOfZone(b, r, n.z.dim, n.z.end)).map((r) => r.id));
  const holes = honouredHoles(b).filter((h) => !pins.has(h.row) && holeTouchesBox(h, n.z.region)).map((h) => h.row);
  const cuts = cutsThatRemoveStock(b).filter((c) => !n.own.includes(c.id)
    && meetsRegion(reachedRegion(b, c), n.z.region)
    && !(n.through !== null && cutRunsThrough(b, c, n.z.dim, n.z.end, n.through)));
  return [...notClear(b, [n.z], bandTypes), ...[...new Set(holes)].map((id) => ({ kind: 'hole' as const, id })),
    ...cuts.map((c) => ({ kind: 'cut' as const, id: c.id }))];
}

/** The kept overlaps of `b`'s STORED zones (`zones`), keyed `kind|id|dim|end` (fu 660): the planner exempts exactly these at the
 *  same end, so an overlap already there is kept and anything else (a new feature, one only a deeper re-plan reaches, one at the
 *  other end) is judged as on a first plan. A part with no stored zone gives the empty set: a first plan is unchanged. */
function keptAt(b: Board, zones: readonly NotedZone[], bandTypes: readonly BandType[]): ReadonlySet<string> {
  const out = new Set<string>();
  for (const n of zones) for (const f of zoneHits(b, n, bandTypes)) out.add(`${f.kind}|${f.id}|${n.z.dim}|${n.z.end}`);
  return out;
}

/** The planned corners. `parts` maps every jointed WORLD part (its occurrence id) to its full new world board; another
 *  placement of a definition follows through the write-back (inv 46). A Shape's users all carry the Shape's ONE new set
 *  of shared fields, read through their own flags. `lengths` and `ignored` are success-note lines, in part order; `plain`
 *  (uneven corners spec §5.3) one `copy.plain` line per uneven corner, in corner order, which each kind places after its
 *  jointed line(s) and before `lengths`. */
export interface CornerPlan<P> {
  parts: Map<string, Board>;
  corners: { a: string; b: string; plan: P }[];
  ignored: string[];
  lengths: string[];
  plain: string[];
  /** One `copy.moveOut.moved` line per part moved out onto its partners' ends (fu 982 (a) D5), in selection order. */
  moved: string[];
}

/** The phase order (box-joints spec, Amended 2026-10-27): the part whose run axis comes first in Z, X, Y takes the
 *  leading role (box joints: a finger at the start edge). Indexed by world axis. */
export const RUN_RANK: readonly number[] = [1, 2, 0];

const thicknessAxis = (b: Board) => axisDimensions(b).indexOf('thickness');
const spanOn = (b: Board, k: number): [number, number] => [b.position[k]!, b.position[k]! + boardExtents(b)[k]!];

/** `b`'s span on the joint line `J` as the heights test judges it (lipped fronts spec §3.5): less its STORED J lips
 *  (`kind.storedJLips`), and nothing else. A part with none (and every box-joint part) reads `spanOn` exactly. */
function heightOn<P, F extends string>(b: Board, J: number, kind: JointKind<P, F>): [number, number] {
  const s = spanOn(b, J);
  const [below, above] = kind.storedJLips?.(b, J) ?? [0, 0];
  return below === 0 && above === 0 ? s : [s[0] + below, s[1] - above];
}

/** `p`'s end along `k` (the other part's thickness axis) facing `q`, when it lies in `q`'s thickness slab to `TOUCH`
 *  (spec §3.1). The facing side and `q`'s far face are judged by the parts' centres on `k`. An end with a STORED lip
 *  (`kind.storedLip`, lipped fronts spec §3.1) is judged `lip` back from its face, where the joint is. */
function reach<P, F extends string>(p: Board, q: Board, k: number, kind?: JointKind<P, F>): CornerEnd | null {
  const [p0, p1] = spanOn(p, k);
  const [q0, q1] = spanOn(q, k);
  const side: -1 | 1 = (p0 + p1) / 2 < (q0 + q1) / 2 ? 1 : -1;
  const lip = kind?.storedLip?.(p, k, side) ?? 0;
  const end = (side === 1 ? p1 : p0) - (lip > 0 ? side * lip : 0);
  if (end < q0 - TOUCH || end > q1 + TOUCH) return null;
  return { part: p, k, side, at: end, far: side === 1 ? q1 : q0, depth: q.thickness };
}

/** The RESTORED twin of `b` at thickness `t` (fu 514 C1, fu 982 (b), fu 979 review): `b` resized keeping the face of its slab
 *  TOWARD `toward` (the part whose end enters it, or whose end it enters: by `toward`'s centre on `b`'s thickness axis). A part's
 *  end runs past a thinned part only when the face toward it was kept (Properties keeps the STORED min corner: the world min on
 *  an unturned, unmirrored placement, byte for byte as before, the world max on a copy mirrored or turned across the thickness
 *  axis), so the genuine restoration always keeps that face. Keeping the OTHER face would grow `b` into `toward`'s run, a phantom
 *  that engages: a flush neighbour of different stock then "met" an orphaned end, or hid one (measured by the fu 979 review). */
export function restoredToward(b: Board, t: number, toward: Board): Board {
  const k = thicknessAxis(b);
  const [b0, b1] = spanOn(b, k);
  const [o0, o1] = spanOn(toward, k);
  if ((o0 + o1) / 2 <= (b0 + b1) / 2) return { ...b, thickness: t };
  const atMax = [...b.position] as [number, number, number];
  atMax[k] = b.position[k]! + b.thickness - t;
  return { ...b, thickness: t, position: atMax };
}

/** A corner end is FLUSH with its partner's OUTSIDE face (fu 891, the user's ruling 2026-11-29): `at` (`reach`'s own, never
 *  re-derived) within `TOUCH` of `far`. The ONE predicate: the box-joint corner pairing (`boxJoints.ts` `fingerCorners`)
 *  requires it of both ends; the planner (`planCorners`, `touchingNeighbours`) uses it only to choose between the corners
 *  ONE end is in, because before planning a butt end sits on its partner's NEAR face by design. An end pushed further
 *  into the partner than `TOUCH` (a side nudged after planning) is no longer an assembled corner and pairs nothing. */
export function flushWithFar(e: CornerEnd): boolean {
  return Math.abs(e.at - e.far) <= TOUCH;
}

/** An end ENGAGES the part `P` it meets (fu 982 (a) review; fu 983): `e`'s part's slab (its thickness span) overlaps `P`'s span
 *  on that axis by more than `TOUCH`, as at every CUT corner (a jointed part's run reaches the other part's outside face, a
 *  lapped run to its lap plane). A neighbouring assembly set flush against `P`'s end face (drawers side by side or back to back)
 *  puts an end on that plane, but its slab only touches `P`'s run. A BUTT corner fails it for the end that runs past (its slab
 *  lies beyond the butting part's end), so only readers of cut corners judge both ends (`engagedCorner`); the planner judges
 *  the move-out's one end (`moveOutPlan`) and never a candidate. */
function engages(e: CornerEnd, P: Board): boolean {
  const k = thicknessAxis(e.part);
  const [x0, x1] = spanOn(e.part, k);
  const [q0, q1] = spanOn(P, k);
  return Math.min(x1, q1) - Math.max(x0, q0) > TOUCH;
}

/** Both ends of a CUT corner engage their partners (`engages`): the misfit deciders' filter (fu 983), run on the parts the corner
 *  was found on (a restored twin included) before `touchingNeighbours`. */
export const engagedCorner = (c: Corner): boolean => engages(c.ends[0], c.ends[1].part) && engages(c.ends[1], c.ends[0].part);

/**
 * Does any part MEET `x`'s jointed end (`dim`, `end`)? THE orphan meeting test (fu 979, orphaned joints spec D1): some other
 * part `y` in `boards` (WORLD parts; leaning parts on either side never meet, inv 57) whose corner with `x` (`cornerCandidate`,
 * with `kind` when given so a lipped corner pairs) holds THAT end and ENGAGES (`engagedCorner`, fu 983: a flush neighbour that
 * only touches the end is no partner): as they are, or with ONE side restored (`restoredToward`, keeping its face toward the other), as the misfit
 * deciders' retries restore either part: `y` to a thickness in `cutFor` (what this end was cut for: `y` thinned on its max
 * side, or a turned copy's), or `x` to one of `cutForOf(y)` (what `y`'s stored joints were cut for: `x` itself thinned). So an
 * end a misfit note reads is always met. A world-box prefilter (padded by `TOUCH` and the twins' growth) skips parts nowhere
 * near; it never decides.
 */
export function meetsEnd<P, F extends string>(
  x: Board, dim: Dimension, end: CutFrom, cutFor: readonly number[], boards: readonly Board[],
  cutForOf: (y: Board) => readonly number[], kind?: JointKind<P, F>,
): boolean {
  if (leans(x)) return false;
  const xs = [0, 1, 2].map((k) => spanOn(x, k));
  const holds = (xc: Board, c: Corner | null): boolean => {
    if (c === null || !engagedCorner(c)) return false;
    const e = c.ends.find((v) => v.part === xc);
    return e !== undefined && axisDimensions(x)[e.k] === dim && endFacing(xc, e.k, e.side) === end;
  };
  const grows = (b: Board, ts: readonly number[]) => ts.filter((t) => Math.abs(t - b.thickness) > EPS);
  for (const y of boards) {
    if (y.id === x.id || leans(y) || thicknessAxis(y) === thicknessAxis(x)) continue;
    const ty = grows(y, cutFor);
    const tx = grows(x, cutForOf(y));
    const pad = 2 * TOUCH + Math.max(0, ...ty.map((t) => t - y.thickness), ...tx.map((t) => t - x.thickness));
    if (!xs.every(([a0, a1], k) => {
      const [b0, b1] = spanOn(y, k);
      return b0 - pad <= a1 && a0 <= b1 + pad;
    })) continue;
    if (holds(x, cornerCandidate(x, y, kind))) return true;
    for (const t of ty) {
      if (holds(x, cornerCandidate(x, restoredToward(y, t, x), kind))) return true;
    }
    for (const t of tx) {
      const twin = restoredToward(x, t, y);
      if (holds(twin, cornerCandidate(twin, y, kind))) return true;
    }
  }
  return false;
}

/** A part end's identity across corners (the step-3 "one end in two corners" key, with the part). */
const endIdentity = (e: CornerEnd): string => `${e.part.id}:${e.k}:${e.side}`;

/**
 * Touching neighbours (fu 891, Claude's call 2026-11-30): two assemblies set flush side by side or back to back put a
 * part's end at the shared plane, on its own partner's FAR face and the neighbour's NEAR face at once, so `cornerCandidate`
 * finds it in two corners and the selection refused (`copy.twoCorners`), planned or not. For every end in TWO OR MORE
 * candidates: when exactly ONE of them holds it flush with its partner's outside face (`flushWithFar`), every other candidate
 * holding that end is dropped (an end flush with one part's outside face is that part's corner; it only touches the other).
 * No other end and no other candidate is judged, so a selection that did not refuse before is byte for byte unchanged
 * (an end in two candidates always refused at step 3). Returns the end left in NO candidate (both ways dropped through its
 * partners' ends): the caller refuses it as two corners, never silently losing that corner. Also the dovetail misfit decider's
 * (`dovetails.ts` `dovetailMisfits`, fu 514), which drops every corner holding such an end instead of refusing.
 */
export function touchingNeighbours(corners: readonly Corner[]): Corner[] | CornerEnd {
  const holding = new Map<string, { at: number; e: CornerEnd }[]>();
  corners.forEach((c, at) => {
    for (const e of c.ends) holding.set(endIdentity(e), [...(holding.get(endIdentity(e)) ?? []), { at, e }]);
  });
  const dropped = new Set<number>();
  for (const held of holding.values()) {
    if (held.length < 2) continue;
    const flush = held.filter(({ e }) => flushWithFar(e));
    if (flush.length !== 1) continue;
    for (const { at, e } of held) if (!flushWithFar(e)) dropped.add(at);
  }
  for (const held of holding.values()) {
    if (held.length >= 2 && held.every(({ at }) => dropped.has(at))) return held[0]!.e;
  }
  return corners.filter((_, at) => !dropped.has(at));
}

/**
 * A candidate corner (spec §3.1's first and third tests): perpendicular thickness axes, each end in the other's slab.
 * Also (my reading of "make a corner", box joints Task 3 report): the two spans along `J` must OVERLAP (beyond 1e-9).
 * Without it a part far along the joint line (a shelf beside a drawer, a drawer stacked above another) whose ends happen
 * to line up would be a candidate and refuse the whole selection with the heights sentence.
 * Shared with the box-joint corner pairing (`boxJoints.ts` `fingerCorners`, uneven-corners spec, Amended 2026-11-29, PR-2),
 * which passes no `kind`: no stored lips (a box joint has none), so the test is the planner's own, never re-derived.
 */
export function cornerCandidate<P, F extends string>(a: Board, b: Board, kind?: JointKind<P, F>): Corner | null {
  const ta = thicknessAxis(a);
  const tb = thicknessAxis(b);
  if (ta === tb) return null;
  const J = 3 - ta - tb;
  const [ja, jb] = [spanOn(a, J), spanOn(b, J)];
  if (Math.min(ja[1], jb[1]) - Math.max(ja[0], jb[0]) <= EPS) return null;
  const ea = reach(a, b, tb, kind);
  const eb = ea && reach(b, a, ta, kind);
  return ea && eb ? { ends: [ea, eb], J } : null;
}

/** Remove the kind's joint at `op`'s end and move that end (spec §3.2, §3.5): the exact new size, never grid-rounded
 *  (inv 25). `side` is the world side to move (`op.side`, or its opposite on a mirrored Shape's own board). False when
 *  `resizeEnd` refuses a cut stored into the moving end that cannot be re-faced (it is in the corner region). */
function moveEnd<P, F extends string>(kind: JointKind<P, F>, b: Board, op: EndOp, end: CutFrom, side: -1 | 1, exact: boolean): boolean {
  kind.removeAt(b, op.d, end);
  const was = b[op.d];
  if (!tryResize(b, op.k, side, op.size - was)) return false;
  b[op.d] = op.size;
  // A world part's moving MIN face lands EXACTLY on the other part's outside face (its max face is `position + size`,
  // the size computed from that face). A Shape's own board has no world position to keep.
  if (exact && side === -1) b.position[op.k] = op.far;
  return true;
}

/** Whether the loader keeps every hole row's (and mortise's) re-anchored numbers after the moves (`tenonGrow`'s and Level
 *  the ends' rule): one failing it sat in wood a move trimmed off, and storing it would drop it silently on the next load (code
 *  review R11, A-1). Refused with `holeInTheWay`, before any mutation (inv 41). A mortise is refused earlier anyway
 *  (`featureOf`); a FACE SLOT is not judged here: the kind's planner confirms every face slot on the trial parts
 *  (`faceSlotJointRefusal`, fu 857), which refuses a trimmed-off slot in the slot's own words. */
const storable = (b: Board): boolean => b.holes.every(storableRow) && (b.mortises ?? []).every(storableMortise);

/** `resizeEnd`, false on its one refusal (rebaseCuts): a cut stored into the moving end that cannot be re-faced. */
function tryResize(b: Board, k: number, side: -1 | 1, amount: number): boolean {
  try {
    resizeEnd(b, k, side, amount);
  } catch (e) {
    if (e instanceof EndCutIntoError) return false;
    throw e;
  }
  return true;
}

/** A part's J move (lipped fronts spec §3.5, step 4b): its world faces on the joint line `J` end exactly at `lo` and `hi`,
 *  `below` and `above` past the other part's J span (the lips). */
interface JMove { J: number; lo: number; hi: number; below: number; above: number }

/** The J strips a moved part carries (step 4b), part-local: the `below` (`above`) lip inside its world-min (max) J face, the
 *  whole of its other two dimensions. */
function jStrips(b: Board, move: JMove): Region[] {
  const jd = axisDimensions(b)[move.J]!;
  const out: Region[] = [];
  for (const [side, L] of [[-1, move.below], [1, move.above]] as const) {
    if (!(L > 0)) continue;
    const r = { length: [0, b.length], width: [0, b.width], thickness: [0, b.thickness] } as Region;
    r[jd] = endFacing(b, move.J, side) === 'min' ? [0, L] : [b[jd] - L, b[jd]];
    out.push(r);
  }
  return out;
}

/** Two part-local regions overlap by more than 1e-9 on every dimension: the corner planner's meeting test (`cutInTheWay`),
 *  and the store's finger-cut judgement's through `boxJoints.ts` `fingerCutInZone` (final review item 5: one home). */
export const meetsRegion = (r: Region, R: Region): boolean => (['length', 'width', 'thickness'] as Dimension[])
  .every((x) => Math.min(r[x][1], R[x][1]) - Math.max(r[x][0], R[x][0]) > EPS);
/** One J face move made: the world side and the amount it grew (negative: shrank), replayed on a Shape's own board. */
interface JStep { J: number; side: -1 | 1; amount: number }

/**
 * Move `b`'s world J faces EXACTLY to `move` (step 4b): the min face, then the max face, each through `resizeEnd` on `J`
 * (its rebase keeps every feature's world place) and only when its target differs from where it is (`!==`). The size is
 * `hi − lo` and a moved min face lands exactly on `lo` (inv 25). The steps made, or null on `resizeEnd`'s one refusal.
 */
function moveJ(b: Board, move: JMove): JStep[] | null {
  const { J, lo, hi } = move;
  const [p0, p1] = spanOn(b, J);
  const steps: JStep[] = [];
  if (lo !== p0) steps.push({ J, side: -1, amount: p0 - lo });
  if (hi !== p1) steps.push({ J, side: 1, amount: hi - p1 });
  for (const s of steps) if (!tryResize(b, J, s.side, s.amount)) return null;
  if (steps.length > 0) {
    b[axisDimensions(b)[J]!] = hi - lo;
    b.position[J] = lo;
  }
  return steps;
}

const flipEnd = (e: CutFrom): CutFrom => (e === 'min' ? 'max' : 'min');

/** How far back from its end a moved end's corner region reaches: `depth`, plus an outset end's lip (lipped fronts spec
 *  §3.1: the joint and the end rabbet). `depth + 0` is `depth` exactly. */
const regionRun = (op: EndOp): number => op.depth + (op.lip ?? 0);

/** The corner region of a moved end (spec §3.5, box joints task brief step 4): the last `regionRun` of the run dimension
 *  at that end, full thickness, full `J` dimension. */
function cornerRegion(b: Board, op: EndOp): Region {
  const L = b[op.d];
  const jd = positionAxisOf(op.d, 'thickness');
  const run = regionRun(op);
  const r = { [op.d]: op.end === 'min' ? [0, run] : [L - run, L], thickness: [0, b.thickness], [jd]: [0, b[jd]] };
  return r as Region;
}

/**
 * A cut that may stay in a corner region (spec §3.5): one running straight THROUGH the corner along the run dimension
 * (`across` = the run dimension, as §3.5 words it: a drawer bottom's groove), from the end face to past the region's
 * inner face. Anything else meeting the region beyond 1e-9 refuses: a rabbet across the end (any width, any depth; the
 * recogniser ignores a partial-thickness one), a tenon's cheeks, a hand-made notch.
 */
function cutInTheWay(b: Board, op: EndOp, kept: (kind: OverlapKind, id: string) => boolean = () => false): boolean {
  const R = cornerRegion(b, op);
  return cutsThatRemoveStock(b).some((c) => {
    if (kept('cut', c.id) || !meetsRegion(reachedRegion(b, c), R)) return false;
    return !cutRunsThrough(b, c, op.d, op.end, regionRun(op));
  });
}

/**
 * The ONE "runs straight through the corner" predicate (box-joints spec §3.5, dovetails spec §3.6): cut `c` on part `b`
 * runs along the run dimension `d` (`across === d`) and its clipped region reaches from the `end` face (within 1e-9) to
 * past the corner region's inner face, `depth` back from it (by more than 1e-9) — a drawer bottom's groove. The corner
 * planner (`cutInTheWay`) and the dovetail zone check (`dovetailCutRefusal`) both read it.
 */
export function cutRunsThrough(b: Board, c: Cut, d: Dimension, end: CutFrom, depth: number): boolean {
  if (c.across !== d) return false;
  const r = clippedRegion(b, c);
  const L = b[d];
  return end === 'min'
    ? r[d][0] <= EPS && r[d][1] > depth + EPS
    : r[d][1] >= L - EPS && r[d][0] < L - depth - EPS;
}

/** The stored part at a world occurrence (its Shape reference and own flag). */
const storedOf = (doc: SloydDocument, id: string): StoredBoard => partAt(doc, id)!;

/** `world` with every shared field read from `shape` through the stored part's own flag (box joints Spec difference 3
 *  revised): exactly what the Shape's users will resolve to, so `regroupShapes` keeps them together by construction. */
function withShapeFields(world: Board, stored: StoredBoard, shape: Shape): Board {
  const r = resolveBoard(new Map([[shape.id, shape]]), stored)! as unknown as Record<string, unknown>;
  const out: Record<string, unknown> = { ...world };
  for (const k of SHARED_KEYS) {
    if (k in r) out[k] = r[k];
    else delete out[k];
  }
  return out as unknown as Board;
}

/** A Shape's shared fields (its own arrays), for its own board. */
function shapeFields(s: Shape): Omit<Shape, 'id'> {
  const { id: _id, ...rest } = s;
  void _id;
  return rest;
}

/**
 * Plan the corners among the selected world parts `ids` for one joint `kind` (box-joints spec §3, §6). Every refusal is
 * decided here, before any mutation (on clones), in this order (a kind's own input refusals come before the call):
 * 2. A part reached through a mirrored instance.
 * 3. The candidate corners (spec §3.1: thickness axes perpendicular and each end in the other's slab, to `TOUCH`); none
 *    refuses. A leaning candidate refuses with the plain-stock lean sentence. Then touching neighbours (fu 891,
 *    `touchingNeighbours`): an end in two or more candidates, exactly one holding it flush with its partner's outside face,
 *    keeps only that one; an end so left in none refuses as two corners. Per candidate: its parts in different
 *    containers, then a different span along `J` (1e-9; each part's span less its STORED J lips, `kind.storedJLips`,
 *    lipped fronts spec §3.5: nothing else, so a flush part taller than the other still refuses). For a kind with
 *    `unevenCorners` (uneven corners spec §3.1) a span CONTAINING the other (each end inside to 1e-9) is no refusal: the
 *    corner is uneven (`Corner.uneven`); only a staggered pair refuses (`copy.staggered`). Then one end in two corners, then
 *    a part jointed at ends of two different dimensions, or at a dimension other than one its STORED joints of this kind
 *    are on (`kind.jointedDims`, fu 509; no three-way corners), or beside the other kind stored on another dimension
 *    (`kind.crossDimRefusal`, fu 503).
 *    (A candidate end with a stored lip is judged `lip` back from its face: `kind.storedLip`.)
 * 3a. Per corner, then per side (0, 1), the kind's `inset` then its `outset` when it has them (a string refuses); then per
 *    corner the kind's `jLips` (a string refuses); then, once, the kind's `agree` over every corner (a string refuses). All
 *    before any end moves. A part's J move is taken from its first corner's `jLips` (corner order).
 * 4. Per jointed part, then per end: a feature it may not carry (`kind.featureOf`: a lean, a round tenon, the other corner
 *    kind), then one that END may not carry (`kind.endRefusal`, C10: a face biscuit slot ON it, fu 857); then that end's
 *    old joint is removed (`kind.removeAt`), the end moved exactly to the other part's outside face
 *    (`resizeEnd`, whose rebase keeps every feature's world place), or to `inset` short of it, or to `outset` past it, and
 *    the corner region judged AFTER the move: a cut not running through it, then a hole touching it, then (joints on
 *    featured parts spec §4.1) an angle cut, a curve, an edge profile, a band, through `notClear` with the end's planned
 *    show-face slab (`kind.slab`), the first not clear refusing with `copy.featureInTheWay`.
 * 4b. Then, for a part with a J move (lipped fronts spec §3.5), its world J faces moved EXACTLY to the other part's J span
 *    `[T0 − below, T1 + above]` (each moving J face first read by `kind.endRefusal` as an end of the J dimension;
 *    `moveJ`: `resizeEnd` on `J` with its rebase, a face already on its target not moved);
 *    `resizeEnd`'s one refusal returns the cut-in-the-way sentence. Each J strip is judged as a corner region (cuts, holes,
 *    then `notClear` with the slab and the `dim`/`end` of the corner end whose `jLips` gave the move).
 * 5. Per corner, `kind.planCorner` (a string refuses), then `kind.addAt` for each side.
 * 6. Linked parts: every user of a jointed part's Shape must be jointed at the same Shape-local ends (through its own
 *    `mirrored` flag along `mirrorDim`), with the same `kind.signature` (through its flips), depth and new sizes along the
 *    run and J (each at 1e-9); else the mate or disagreement sentence. The Shape's new shared fields are planned ONCE on
 *    the Shape's own board (a non-mirrored user's frame, the ends flipped for a mirrored one, and the J move replayed with
 *    its sides flipped by `flips.j`; ids minted once), and every user's world after-state reads them through its flag.
 * Last, the link post-condition: the plan is written (`writeCorners`) and every Shape with two or more users must still
 * hold them all; else `copy.linkSplit`.
 * Selected ids that are not world parts are skipped.
 */
export function planCorners<P, F extends string>(
  doc: SloydDocument, ids: readonly string[], kind: JointKind<P, F>,
): CornerPlan<P> | string {
  const { copy } = kind;
  const world = worldParts(doc);
  const byId = new Map(world.map((b) => [b.id, b]));
  const picked = [...new Set(ids)].flatMap((id) => byId.get(id) ?? []);
  const names = displayNames(doc);
  const nameOf = (b: Board) => names.get(b.id) ?? b.name;

  // 2. A part inside a mirrored copy (as stretchers: any mirrored instance on the chain).
  for (const b of picked) {
    const c = parentPath(b.id);
    if (c !== null && (instancesOn(doc, c) ?? []).some((i) => i.mirrored === true)) return copy.mirrored(nameOf(b));
  }

  // 3b (fu 982 (a)). A part thinned on the MAX side of its corners, recognised ONLY through `kind.restored`, moves out onto its
  // partners' ends (D2) after the move's own refusals (D4.1–D4.3); the corners are then found on the moved part as on any other.
  const moving = moveOutPlan(doc, world, picked, kind, nameOf);
  if (typeof moving === 'string') return moving;
  const sel = moving === null ? picked : picked.map((b) => moving.boards.get(b.id) ?? b);

  // 3. The corners.
  const corners: Corner[] = [];
  for (let i = 0; i < sel.length; i += 1) {
    for (let j = i + 1; j < sel.length; j += 1) {
      const c = cornerCandidate(sel[i]!, sel[j]!, kind);
      if (c) corners.push(c);
    }
  }
  if (corners.length === 0) return copy.noCorner;
  // A LEANING candidate was found by its pre-lean box (inv 57 R2: never its extent); §3.1 premises unleaned parts, so
  // it refuses with the plain-stock lean sentence before any test that reads that box further.
  for (const { ends } of corners) {
    const leaning = ends.find((e) => leans(e.part));
    if (leaning) return offAxisWords(leaning.part, copy.plainStock(nameOf(leaning.part), 'lean'));
  }
  // Touching neighbours (fu 891): an end at the shared plane of two flush assemblies keeps only the corner it is flush
  // in, BEFORE the per-candidate tests (two drawers in two assemblies would otherwise refuse as `containers`).
  const kept = touchingNeighbours(corners);
  if (!Array.isArray(kept)) return copy.twoCorners(nameOf(kept.part));
  corners.splice(0, corners.length, ...kept);
  for (const c of corners) {
    const { ends: [ea, eb], J } = c;
    if (parentPath(ea.part.id) !== parentPath(eb.part.id)) return copy.containers(nameOf(ea.part), nameOf(eb.part));
    const [sa, sb] = [heightOn(ea.part, J, kind), heightOn(eb.part, J, kind)];
    if (Math.abs(sa[0] - sb[0]) > EPS || Math.abs(sa[1] - sb[1]) > EPS) {
      if (!kind.unevenCorners) return copy.heights(nameOf(ea.part), nameOf(eb.part));
      // Uneven corners spec §3.1: one span containing the other (each end inside to 1e-9) is an uneven corner, else staggered.
      const contains = (h: [number, number], l: [number, number]) => h[0] <= l[0] + EPS && h[1] >= l[1] - EPS;
      const hi: 0 | 1 | null = contains(sa, sb) ? 0 : contains(sb, sa) ? 1 : null;
      if (hi === null) return copy.staggered(nameOf(ea.part), nameOf(eb.part));
      const [h, l] = hi === 0 ? [sa, sb] : [sb, sa];
      const [hp, lp] = hi === 0 ? [ea.part, eb.part] : [eb.part, ea.part];
      // The margins from STORED sizes, never world positions alone (`Uneven`'s doc: identical drawers must store
      // identical margins at any height, or their rows split in the cut list, which compares exactly, inv 40).
      const size = (b: Board) => {
        const [lb, la] = kind.storedJLips?.(b, J) ?? [0, 0];
        return boardExtents(b)[J]! - lb - la;
      };
      const extra = size(hp) - size(lp);
      const [rawBelow, rawAbove] = [l[0] - h[0], h[1] - l[1]];
      const below = rawBelow <= EPS ? 0 : rawAbove <= EPS ? extra : onLattice(rawBelow, doc.units);
      const zeroed = (v: number) => (v <= EPS ? 0 : v);
      c.uneven = { hi, shared: [l[0], l[1]], below: zeroed(below), above: zeroed(extra - below) };
    }
  }
  const endsOf = new Map<string, CornerEnd[]>();   // world id -> its jointed ends, corner order
  for (const c of corners) for (const e of c.ends) endsOf.set(e.part.id, [...(endsOf.get(e.part.id) ?? []), e]);
  const cornerOf = new Map<CornerEnd, { c: Corner; side: 0 | 1 }>();   // each end's corner and side (`kind.slab`)
  for (const c of corners) c.ends.forEach((e, side) => cornerOf.set(e, { c, side: side as 0 | 1 }));
  const jointed = sel.filter((b) => endsOf.has(b.id));
  for (const b of jointed) {
    const keys = endsOf.get(b.id)!.map((e) => `${e.k}:${e.side}`);
    if (new Set(keys).size < keys.length) return copy.twoCorners(nameOf(b));
  }
  for (const b of jointed) {
    if (new Set(endsOf.get(b.id)!.map((e) => e.k)).size > 1) return copy.threeWay(nameOf(b));
    // Also beside a joint of this kind ALREADY stored on another dimension (fu 509): the check above reads only this
    // action's corners, so a second action could joint a part's other dimension. A re-plan on the same one is untouched.
    const d = axisDimensions(b)[endsOf.get(b.id)![0]!.k]!;
    if (kind.jointedDims(b).some((x) => x !== d)) return copy.threeWay(nameOf(b));
    // Mixed corner joints R2 (fu 503): nor beside the OTHER kind stored on another dimension.
    const cross = kind.crossDimRefusal?.(b, d, nameOf(b)) ?? null;
    if (cross !== null) return cross;
  }

  // 3a. The kind's insets (half-blind spec §3.1) and outsets (lipped fronts spec §3.1), then its agreement, all decided
  // before any end moves; only a non-zero inset or outset is kept.
  const insets = new Map<CornerEnd, number>();
  const outsets = new Map<CornerEnd, number>();
  for (const c of corners) {
    for (const side of [0, 1] as const) {
      const L = kind.inset ? kind.inset(c, side, doc, nameOf) : 0;
      if (typeof L === 'string') return L;
      if (L > 0) insets.set(c.ends[side], L);
      const O = kind.outset ? kind.outset(c, side, doc, nameOf) : 0;
      if (typeof O === 'string') return O;
      if (O > 0) {
        if (L > 0) throw new Error('planCorners: an end cannot be both inset and outset');
        outsets.set(c.ends[side], O);
      }
    }
  }
  // Each corner's J move (lipped fronts spec §3.5), asked here with the insets, its refusal before the agreement's.
  const asked: { c: Corner; j: { side: 0 | 1; below: number; above: number } | null }[] = [];
  if (kind.jLips) {
    for (const c of corners) {
      const j = kind.jLips(c, doc, nameOf);
      if (typeof j === 'string') return j;
      asked.push({ c, j });
    }
  }
  const disagree = kind.agree ? kind.agree(corners, doc, nameOf) : null;
  if (disagree !== null) return disagree;
  // ONE J move per part, from its first corner in corner order (step 4b). A later corner's must agree with it at 1e-9 (its
  // tail part is another part, whose J span the heights test accepted at 1e-9: an ulp off after a moved group's delta), and
  // the first is kept. Once `agree` has passed a real disagreement cannot happen; were it to, the kind's disagree sentence.
  const jMoves = new Map<string, JMove>();   // world id -> the move of its J faces
  const jFrom = new Map<string, CornerEnd>();  // world id -> the corner end whose `jLips` gave its J move (its J strips' zone)
  for (const { c, j } of asked) {
    if (j === null) continue;
    const p = c.ends[j.side].part;
    const [t0, t1] = spanOn(c.ends[j.side === 0 ? 1 : 0].part, c.J);
    const move: JMove = { J: c.J, lo: t0 - j.below, hi: t1 + j.above, below: j.below, above: j.above };
    const seen = jMoves.get(p.id);
    if (seen === undefined) {
      jMoves.set(p.id, move);
      jFrom.set(p.id, c.ends[j.side]);
    } else if (seen.J !== move.J || seen.below !== move.below || seen.above !== move.above
      || Math.abs(seen.lo - move.lo) > EPS || Math.abs(seen.hi - move.hi) > EPS) {
      if (copy.lipsDisagree) return copy.lipsDisagree(nameOf(p));
      throw new Error('planCorners: one part given two J moves');
    }
  }

  // 4. Per part end: plain stock, the old joint removed, the move, the corner region.
  // An end's show-face slab on `b`'s thickness (joints on featured parts spec §3.2): the kind's, from the PLAN, as a range.
  const slabOf = (e: CornerEnd, b: Board): [number, number] | null => {
    const { c, side } = cornerOf.get(e)!;
    const sl = kind.slab?.(c, side, doc, nameOf) ?? null;
    return sl === null ? null : slabOn(b.thickness, sl.lap, sl.outside);
  };
  const ops = new Map<CornerEnd, EndOp>();
  const planned = new Map<string, Board>();   // world id -> working clone
  const jSteps = new Map<string, JStep[]>();  // world id -> the J face moves made (replayed on a Shape's own board)
  for (const b of jointed) {
    const f = kind.featureOf(b);
    if (f) return copy.plainStock(nameOf(b), f);
    // fu 660 (the user's ruling, reversing JF-SD3): a feature already in this kind's STORED zone at an end is a kept overlap there,
    // exempt at THAT end; read on the stored part, before any move. Empty on a part with no joint of this kind: a first plan is unchanged.
    const keptKeys = kind.storedZones ? keptAt(b, kind.storedZones(b), doc.bandTypes) : new Set<string>();
    const keptHere = (d: Dimension, end: CutFrom) => (k: OverlapKind, id: string) => keptKeys.has(`${k}|${id}|${d}|${end}`);
    const clone = structuredClone(b);
    for (const e of endsOf.get(b.id)!) {
      const d = axisDimensions(b)[e.k]!;
      const end = endFacing(b, e.k, e.side);
      const endRefused = kind.endRefusal?.(b, d, end, nameOf(b)) ?? null;
      if (endRefused !== null) return endRefused;
      const [p0, p1] = spanOn(clone, e.k);
      // An inset end stops `L` short of the other part's outside face: `far` moves `L` back into it (so a moving MIN face
      // lands exactly there, `moveEnd`), the size is computed from that `far`, and the depth is `L` less. An outset end
      // runs `O` past it: `far` moves `O` outward, the size from that `far`, the depth unchanged, and the op carries `lip`.
      const L = insets.get(e);
      const O = outsets.get(e);
      const far = L !== undefined ? e.far - e.side * L : O !== undefined ? e.far + e.side * O : e.far;
      const size = e.side === 1 ? far - p0 : p1 - far;
      const op: EndOp = {
        k: e.k, side: e.side, d, end, size, depth: L === undefined ? e.depth : e.depth - L, far, ...(O === undefined ? {} : { lip: O }),
      };
      if (!moveEnd(kind, clone, op, end, e.side, true)) return copy.cutInTheWay(nameOf(b));
      const kept = keptHere(d, end);
      if (cutInTheWay(clone, op, kept)) return copy.cutInTheWay(nameOf(b));
      const R = cornerRegion(clone, op);
      // Fu 490 (pinned box joints spec D3a): a box-pin bore at this end's STORED set is the joint's own (a re-plan keeps it).
      const pinHere = (row: string) => { const r = b.holes.find((x) => x.id === row); return r !== undefined && pinOfZone(b, r, d, end); };
      if (honouredHoles(clone).some((h) => !kept('hole', h.row) && !pinHere(h.row) && holeTouchesBox(h, R))) return copy.holeInTheWay(nameOf(b));
      // A FRESH object each time (final review item 1): `clone` is moved in place, and the views `notClear` reads are memoised
      // per part object (`geometryBoard`, `bandRegions`), so a second judgement of the same clone would read the part as it
      // was before this move (a profile or band that follows a moved face judged where it was).
      const [hit] = notClear({ ...clone }, [{ region: R, slab: slabOf(e, clone), dim: d, end }], doc.bandTypes).filter((x) => !kept(x.kind, x.id));
      if (hit) return copy.featureInTheWay(nameOf(b), hit.kind);
      ops.set(e, op);
    }
    // 4b. The J move (lipped fronts spec §3.5), after every run end of the part has moved.
    const move = jMoves.get(b.id);
    if (move) {
      // Fix round 1 (butt biscuits C10): each J face that moves is an end of the J dimension for `endRefusal` (a face slot ON it
      // would move with it; one set out from it `moveJ`'s `resizeEnd` rebases, fu 857), judged on the ORIGINAL part before the move.
      const [q0, q1] = spanOn(clone, move.J);
      const jd = axisDimensions(b)[move.J]!;
      for (const [side, moves] of [[-1, move.lo !== q0], [1, move.hi !== q1]] as const) {
        const jRefused = moves ? kind.endRefusal?.(b, jd, endFacing(b, move.J, side), nameOf(b)) ?? null : null;
        if (jRefused !== null) return jRefused;
      }
      const steps = moveJ(clone, move);
      if (steps === null) return copy.cutInTheWay(nameOf(b));
      // Each J strip the move leaves (the `below`/`above` lip inside each lipped J face, the whole run and thickness) judged
      // as a corner region is, with no run-through exemption (the controller's ruling): `resizeEnd`'s rebase runs a cut that
      // ran out at the moving face into the lip, and a hole or a cut near the old face can end up under the J rabbet.
      const strips = jStrips(clone, move);
      // The strips are named by the end whose J move they are (as the kept-overlap notes name them): its kept overlaps are exempt.
      const from = jFrom.get(b.id)!;
      const fop = ops.get(from)!;
      const kept = keptHere(fop.d, fop.end);
      for (const R of strips) {
        if (cutsThatRemoveStock(clone).some((c) => !kept('cut', c.id) && meetsRegion(reachedRegion(clone, c), R))) return copy.cutInTheWay(nameOf(b));
        if (honouredHoles(clone).some((h) => !kept('hole', h.row) && holeTouchesBox(h, R))) return copy.holeInTheWay(nameOf(b));
      }
      // The four feature kinds (joints on featured parts spec §4.1): each strip with the slab of the end whose J move it is
      // (the lipped entry's: a feature inside the slab stays clear, the J rabbet is behind it), named by that end.
      const zones: JointZone[] = strips.map((region) => ({ region, slab: slabOf(from, clone), dim: fop.d, end: fop.end }));
      const [hit] = notClear({ ...clone }, zones, doc.bandTypes).filter((x) => !kept(x.kind, x.id));   // a fresh object, as in step 4
      if (hit) return copy.featureInTheWay(nameOf(b), hit.kind);
      jSteps.set(b.id, steps);
    }
    // After EVERY move (the run ends and the J move): a hole row in the wood a move trimmed off comes out of
    // `resizeEnd`'s rebase with a negative station or inset, which the loader DROPS (code review R11, A-1).
    if (!storable(clone)) return copy.holeInTheWay(nameOf(b));
    planned.set(b.id, clone);
  }

  // 5. The kind's plan and its joint, per corner.
  const out: CornerPlan<P>['corners'] = [];
  const placed = new Map<CornerEnd, { plan: P; side: 0 | 1; corner: Corner }>();
  for (const c of corners) {
    const [ea, eb] = c.ends;
    const plan = kind.planCorner(c, [ops.get(ea)!, ops.get(eb)!], doc, nameOf);
    if (typeof plan === 'string') return plan;
    for (const [e, side] of [[ea, 0], [eb, 1]] as const) {
      const op = ops.get(e)!;
      placed.set(e, { plan, side, corner: c });
      kind.addAt(planned.get(e.part.id)!, op, op.end, plan, side, NO_FLIPS);
    }
    out.push({ a: ea.part.id, b: eb.part.id, plan });
  }

  // 6. Linked parts: one Shape, planned once, read by every user through its own flag.
  const parts = new Map<string, Board>();
  const byShape = new Map<string, Board[]>();
  for (const b of jointed) {
    if (b.shape === undefined) parts.set(b.id, planned.get(b.id)!);
    else byShape.set(b.shape, [...(byShape.get(b.shape) ?? []), b]);
  }
  const shapes = new Map(doc.shapes.map((s) => [s.id, s]));
  const keyedUsers = (sid: string) => world.filter((w) => w.shape === sid);
  for (const [sid, users] of byShape) {
    // Every stored user of the Shape (by storage key) needs a jointed occurrence.
    const jointedKeys = new Set(users.map((u) => storageKey(doc, u.id)));
    const mate = keyedUsers(sid).find((w) => !jointedKeys.has(storageKey(doc, w.id)));
    if (mate) return copy.linkedMate(nameOf(users[0]!), nameOf(mate));
    const localEnd = (u: Board, op: EndOp): CutFrom => (flipsOf(u, op).dim ? flipEnd(op.end) : op.end);
    // Per Shape-local end: [the run dimension, the Shape-local end, ...the kind's signature (through the user's flips),
    // the depth, the lip (0 unless outset), the run dimension's FINAL size, the joint line's FINAL size, and the end's plain
    // margins Shape-local] (an op's own `size` is the size after that end's move, which depends on the order the ends were
    // planned in; the J size moves only on a J move, step 4b, lipped fronts spec §3.5). The margins (uneven corners spec
    // §3.3): `unevenMargins` of the end's part when its corner is uneven and it is Hi, else none, as `[plainMin ?? 0,
    // plainMax ?? 0]`, swapped under the user's `j` flip.
    const marginsOf = (u: Board, e: CornerEnd, op: EndOp): [number, number] => {
      const { side, corner } = placed.get(e)!;
      const m = corner.uneven !== undefined && corner.uneven.hi === side ? unevenMargins(e.part, corner.J, corner.uneven) : {};
      const pair: [number, number] = [m.plainMin ?? 0, m.plainMax ?? 0];
      return flipsOf(u, op).j ? [pair[1], pair[0]] : pair;
    };
    const sigOf = (u: Board) => endsOf.get(u.id)!.map((e) => {
      const op = ops.get(e)!;
      const { plan, side } = placed.get(e)!;
      const after = planned.get(u.id)!;
      return [
        op.d, localEnd(u, op), ...kind.signature(plan, side, flipsOf(u, op)), op.depth, op.lip ?? 0,
        after[op.d], after[positionAxisOf(op.d, 'thickness')], ...marginsOf(u, e, op),
      ];
    }).sort((x, y) => (`${x[0]}${x[1]}` < `${y[0]}${y[1]}` ? -1 : 1));
    const endsKey = (u: Board) => JSON.stringify(sigOf(u).map((s) => [s[0], s[1]]));
    const first = users[0]!;
    const missing = users.find((u) => endsKey(u) !== endsKey(first));
    if (missing) return copy.linkedMate(nameOf(first), nameOf(missing));
    // Everything but the two sizes and the two margins compares exactly; each of those is a world subtraction (`e.far - p0`,
    // `hi − lo`, `Hi1 − Lo1`), so the same part at another world offset can plan it an ulp off (the recognised-number
    // ruling's class), and each compares at 1e-9 (the margins: the controller's ruling, uneven corners Task 3 fix round 1).
    // The Shape still takes the representative's sizes and margins below, and the link post-condition guards the result.
    const TOLERANCED = 4;
    const sameSig = (x: ReturnType<typeof sigOf>, y: ReturnType<typeof sigOf>) => x.length === y.length && x.every((s, i) => {
      const t = y[i]!;
      const n = s.length;
      return n === t.length && JSON.stringify(s.slice(0, -TOLERANCED)) === JSON.stringify(t.slice(0, -TOLERANCED))
        && s.slice(-TOLERANCED).every((v, k) => Math.abs((v as number) - (t[n - TOLERANCED + k] as number)) <= EPS);
    });
    if (users.some((u) => !sameSig(sigOf(u), sigOf(first)))) return copy.linkedDisagree(users.map(nameOf));
    // The Shape's own board: a user's frame with the Shape's own features; a mirrored user's ends are flipped along
    // mirrorDim, and its world side with them (the turn is the same); so is what the kind reads along a flipped axis.
    const rep = users.find((u) => u.mirrored !== true) ?? first;
    const shape = shapes.get(sid)!;
    const own: Board = structuredClone({ ...rep, ...shapeFields(shape) });
    const repEnds = endsOf.get(rep.id)!;
    for (const e of repEnds) {
      const op = ops.get(e)!;
      const side = flipsOf(rep, op).dim ? (op.side === 1 ? -1 : 1) : op.side;
      if (!moveEnd(kind, own, op, localEnd(rep, op), side, false)) return copy.cutInTheWay(nameOf(rep));
    }
    // The J move replayed (step 4b): the same face moves, each world side flipped when the user's mirror runs along J; the
    // size the world clone's (a Shape's own board has no world position to keep).
    const steps = jSteps.get(rep.id) ?? [];
    if (steps.length > 0) {
      const j = flipsOf(rep, ops.get(repEnds[0]!)!).j;
      for (const s of steps) {
        if (!tryResize(own, s.J, j ? (s.side === 1 ? -1 : 1) : s.side, s.amount)) return copy.cutInTheWay(nameOf(rep));
      }
      const jd = axisDimensions(own)[steps[0]!.J]!;
      own[jd] = planned.get(rep.id)![jd];
    }
    if (!storable(own)) return copy.holeInTheWay(nameOf(rep));
    for (const e of repEnds) {
      const op = ops.get(e)!;
      const { plan, side } = placed.get(e)!;
      kind.addAt(own, op, localEnd(rep, op), plan, side, flipsOf(rep, op));
    }
    const next: Shape = { id: sid, ...sharedOf(own) };
    for (const u of users) parts.set(u.id, withShapeFields(planned.get(u.id)!, storedOf(doc, u.id), next));
  }

  // The success-note lines: a length line per resized part, an ignored line per selected part in no corner.
  const lengths: string[] = [];
  for (const b of jointed) {
    const d = axisDimensions(b)[endsOf.get(b.id)![0]!.k]!;
    const delta = parts.get(b.id)![d] - b[d];
    if (Math.abs(delta) > EPS) lengths.push(copy.length(nameOf(b), delta, doc.units));
    const J = jMoves.get(b.id)?.J;
    if (J !== undefined && copy.height) {
      const jd = axisDimensions(b)[J]!;
      const dj = parts.get(b.id)![jd] - b[jd];
      if (Math.abs(dj) > EPS) lengths.push(copy.height(nameOf(b), dj, doc.units, J === 1));
    }
  }
  const ignored = sel.filter((b) => !endsOf.has(b.id)).map((b) => copy.ignored(nameOf(b)));
  // One plain-wood line per uneven corner (uneven corners spec §5.3), in corner order, naming Hi then Lo.
  const plain: string[] = [];
  for (const { ends, J, uneven } of corners) {
    if (uneven === undefined || !copy.plain) continue;
    const [hi, lo] = [ends[uneven.hi].part, ends[uneven.hi === 0 ? 1 : 0].part];
    plain.push(copy.plain(nameOf(hi), nameOf(lo), uneven.below, uneven.above, doc.units, J === 1));
  }

  // The link post-condition (box joints Spec difference 3 revised): every Shape with two or more users keeps them all.
  const after = writeCorners(doc, parts);
  // fu 982 (a) D4.4: no contact of any moved occurrence broken by the move, judged on the written document.
  if (moving !== null) {
    // fu 989: D4.3's joints, judged on the written document (before D4.4, the spec's order): a biscuit joint the move breaks refuses.
    const lost = lostJoint(doc, after, world, moving.moves);
    if (lost !== null) return kind.copy.moveOut!.feature(nameOf(lost.P), lost.by, 'biscuit slots', nameOf(lost.X), doc.units);
    const broken = moveOutContact(doc, world, worldParts(after), moving, kind, nameOf);
    if (broken !== null) return broken;
  }
  for (const s of doc.shapes) {
    const users = world.filter((w) => w.shape === s.id);
    const keys = [...new Set(users.map((u) => storageKey(doc, u.id)))];
    if (keys.length < 2) continue;
    const now = new Set(users.map((u) => {
      const p = partAt(after, u.id);
      return p && 'shape' in p && !('length' in p) ? p.shape : `plain:${u.id}`;
    }));
    if (now.size > 1) return copy.linkSplit(users.map(nameOf));
  }
  const moved = moving === null ? [] : picked.filter((b) => moving.moves.has(b.id)).map((b) => {
    const m = moving.moves.get(b.id)!;
    return kind.copy.moveOut!.moved(nameOf(b), m.by, m.partners.map((id) => nameOf(byId.get(id)!)).sort(), doc.units);
  });
  return { parts, corners: out, ignored, lengths, plain, moved };
}

/** One part's move out (fu 982 (a) D2): along world axis `k` by `by` (signed), onto the ends of `partners` (world ids). */
interface MoveOut { k: number; by: number; partners: string[] }

/**
 * Step 3b (fu 982 (a), spec D1–D4.3): the parts of the selection to move out, as moved world boards, or null (none: the plan is
 * byte for byte as before), or a refusal. A pair `cornerCandidate` rejects, one of whose parts stores a joint of this kind and
 * neither of which leans, is given to `kind.restored`; a corner it returns names the thinned part `P` (its twin, by identity)
 * and the other end, whose `far` is the twin's outside face: `P` moves along that end's axis by `far − P's face on that side`,
 * only OUTWARD (the end's own side) and more than `EPS`, and only for an end whose part ENGAGES `P` (`moveFor`, the ONE test, read
 * by the pair loop and the closure alike). Then, per moved part in selection order: its corners must agree on the
 * move (D4.1, `EPS`); no unselected part may hold a corner with it, recognised or restored (D4.2; another occurrence of a
 * selected part's storage is not unselected: a Definition edit moves every copy); and it carries no joint feature that pairs
 * with another part (D4.3, CONSERVATIVE).
 */
function moveOutPlan<P, F extends string>(
  doc: SloydDocument, world: readonly Board[], sel: readonly Board[], kind: JointKind<P, F>, nameOf: (b: Board) => string,
): { boards: Map<string, Board>; moves: Map<string, MoveOut> } | string | null {
  const mo = kind.copy.moveOut;
  if (!kind.restored || !mo) return null;
  // Once per board (`jointedDims` recognises a kind's stored joints, not a cheap read): a pair is asked about only when one part has any.
  const hasJoint = new Map<Board, boolean>();
  const has = (b: Board) => {
    let v = hasJoint.get(b);
    if (v === undefined) {
      v = kind.jointedDims(b).length > 0;
      hasJoint.set(b, v);
    }
    return v;
  };
  // A pair's restored move: the thinned part `P` (the twin, by identity), the other end `e` (running past it) and `by`, P's shift
  // onto `e.far` (the twin's outside face), only OUTWARD and more than `EPS`; null otherwise. Also null unless `e`'s part ENGAGES P:
  // its slab (its thickness span) overlaps P's span on that axis by more than `TOUCH`, as at every planned corner (P's run reaches
  // the other part's outside face). A neighbouring assembly set flush against P's old outside face (a drawer side by side or back
  // to back) puts an end on that plane, but its slab only touches P's run (measured: without this every flush-neighbour layout
  // refused as a closure; a flush-elsewhere rule instead dropped real partners, both ends being flush twice, fu 982 (a) review).
  const moveFor = (a: Board, b: Board): { P: Board; e: CornerEnd; by: number } | null => {
    if (!(has(a) || has(b)) || leans(a) || leans(b) || cornerCandidate(a, b, kind)) return null;
    const r = kind.restored!(a, b);
    if (r === null) return null;
    const twin: 0 | 1 = r.ends[0].part === a ? 1 : 0;
    const P = twin === 0 ? a : b;
    const e = r.ends[twin === 0 ? 1 : 0];
    const [p0, p1] = spanOn(P, e.k);
    const by = e.far - (e.side === 1 ? p1 : p0);
    // Defensive (unreachable today, fu 982 (a) M1): an INWARD shift needs the end inside P's slab, where `cornerCandidate` passed.
    if (Math.sign(by) !== e.side || Math.abs(by) <= EPS) return null;
    return engages(e, P) ? { P, e, by } : null;
  };
  const found = new Map<string, { P: Board; k: number; by: number[]; partners: string[] }>();
  for (let i = 0; i < sel.length; i += 1) {
    for (let j = i + 1; j < sel.length; j += 1) {
      const m = moveFor(sel[i]!, sel[j]!);
      if (m === null) continue;
      const seen = found.get(m.P.id) ?? { P: m.P, k: m.e.k, by: [], partners: [] };
      seen.by.push(m.by);
      seen.partners.push(m.e.part.id);
      found.set(m.P.id, seen);
    }
  }
  if (found.size === 0) return null;
  const order = sel.filter((b) => found.has(b.id)).map((b) => found.get(b.id)!);
  for (const { P, by } of order) if (by.some((x) => Math.abs(x - by[0]!) > EPS)) return mo.disagree(nameOf(P));
  const selected = new Set(sel.map((b) => storageKey(doc, b.id)));
  for (const { P } of order) {
    for (const X of world) {
      if (selected.has(storageKey(doc, X.id)) || leans(X)) continue;
      // A corner it holds as it stands (X's end in P's slab, engaging it: a mixed corner, e.g. a half-blind end within its lap, that
      // the move would change; conservative, unreached by today's fixtures), or one past it that would move it.
      const held = has(X) && cornerCandidate(X, P, kind)?.ends.some((x) => x.part === X && engages(x, P));
      if (held || moveFor(X, P) !== null) return mo.closure(nameOf(P), nameOf(X));
    }
  }
  for (const { P, by } of order) {
    // The kind's plain-stock rule first (fu 989 review): a part it refuses anyway is never told to move itself by hand.
    const f = kind.featureOf(P);
    if (f) return kind.copy.plainStock(nameOf(P), f);
    const X = holeAgainst(P, world, doc);
    if (X !== null) return mo.feature(nameOf(P), Math.abs(by[0]!), 'holes', nameOf(X), doc.units);
    // D4.3, the OTHER corner kind (fu 503, review finding 1; CONSERVATIVE, as holes): it moves with P, so P's corner there would
    // part. Named by the part meeting that end as it stands (`meetsEnd`, one board at a time), else unnamed: a misfit or an
    // orphan there is refused too, never moved silently.
    const cross = kind.crossJoints?.(P);
    if (cross && cross.ends.length > 0) {
      const delta = Math.abs(by[0]!);
      const meets = world.find((y) => y.id !== P.id && cross.ends.some((e) => meetsEnd(P, e.dim, e.end, [], [y], () => [])));
      return meets ? mo.feature(nameOf(P), delta, cross.word, nameOf(meets), doc.units) : mo.carried(nameOf(P), delta, cross.word, doc.units);
    }
  }
  const boards = new Map<string, Board>();
  const moves = new Map<string, MoveOut>();
  for (const { P, k, by, partners } of order) {
    const position = [...P.position] as Board['position'];
    position[k] = P.position[k]! + by[0]!;
    boards.set(P.id, { ...P, position });
    moves.set(P.id, { k, by: Math.abs(by[0]!), partners });
  }
  return { boards, moves };
}

/** A hole's board-local box, cut back to the part along an open notch's edge dimension (fu 1098); any other hole's box as given. */
function notchClipped(b: Board, h: Hole, r: Region): Region {
  const edge = openNotch(b, h);
  if (edge === null) return r;
  const [lo, hi] = r[edge.dim];
  return { ...r, [edge.dim]: [Math.max(lo, 0), Math.min(hi, b[edge.dim])] };
}

/**
 * D4.3, holes (fu 989, CONSERVATIVE): the first other world part that a hole meets across EVERY world occurrence `O` of `P`'s
 * storage (a Definition edit moves every copy, as D4.4 judges): a hole of `O` whose bore's world box comes within `TOUCH` of the
 * part's `partBounds`, or a hole of the part whose bore reaches `O`'s (a pilot drilled into `P`'s edge from the part under it). Null
 * when none does. Such a hole may pair with something no recogniser reads (a cam's bolt, a screw pilot), which the move would carry
 * off; a hole of `P` reaching no other part (a pull's bore, a slide's screw holes on an outside face, shelf-pin rows) pairs with
 * nothing and moves with `P`. Only `P`'s own storage is skipped: a corner partner counts (its end runs into `P`'s slab, so a hole
 * in the joint reaches it and refuses). A LEANING part's holes are taken as its whole extent (its bores' boxes are not placed here).
 * An open notch's box stops at the part (`notchClipped`, fu 1098): its air past the open edge reaches nothing, so a part standing off
 * that edge refuses only as it would for a closed hole at the edge (within `TOUCH`).
 */
function holeAgainst(P: Board, world: readonly Board[], doc: SloydDocument): Board | null {
  const key = storageKey(doc, P.id);
  const mine = world.filter((O) => storageKey(doc, O.id) === key);
  const others = world.filter((X) => storageKey(doc, X.id) !== key);
  if (!mine.some((O) => O.holes.length > 0) && !others.some((X) => X.holes.length > 0)) return null;
  const boxes = new Map<Board, readonly Bounds[]>();
  const holeBoxes = (b: Board): readonly Bounds[] => {
    let out = boxes.get(b);
    if (out) return out;
    if (b.holes.length === 0) out = [];
    else if (leans(b)) out = [partBounds(b)];
    else {
      const frame = axisFrame(b);
      out = honouredHoles(b).map((h) => {
        // Fu 1098: an open notch's air past its open edge reaches nothing; its box stops at the part (`openNotch`, inv 50), so it
        // reaches what a closed hole at that edge reaches. Every other hole keeps its whole box (one that breaks out still reaches).
        const r = notchClipped(b, h, holeRegion(h));
        const spans = [0, 1, 2].map((k) => spanToWorldOffset(b, k, r[frame[k]!.dim]).map((v) => b.position[k]! + v));
        return { min: spans.map((x) => x[0]!) as Bounds['min'], max: spans.map((x) => x[1]!) as Bounds['max'] };
      });
    }
    boxes.set(b, out);
    return out;
  };
  const reach = (hs: readonly Bounds[], xb: Bounds) =>
    hs.some((h) => [0, 1, 2].every((k) => h.min[k]! <= xb.max[k]! + TOUCH && h.max[k]! >= xb.min[k]! - TOUCH));
  for (const O of mine) {
    const ob = partBounds(O);
    for (const X of others) if (reach(holeBoxes(O), partBounds(X)) || reach(holeBoxes(X), ob)) return X;
  }
  return null;
}

/**
 * D4.3, joints (fu 989): the first biscuit joint with an occurrence of a moved part's storage that the written plan (`after`) no
 * longer recognises, as the moved part and the other part; null when every one holds. Judged on the written document as D4.4 is
 * (every copy moves). Why biscuits alone: a moved part is a corner part, so the kind's plain-stock rule (`featureOf`) has already
 * refused any round or rect tenon, mortise, miter slot or key kerf on it, and a bore that pairs (a dowel, a seated tenon's socket)
 * has its mouth on the partner, which `holeAgainst` refuses first; a face biscuit slot is the one joint feature left. A slot that
 * pairs with nothing moves with its part.
 */
function lostJoint(
  doc: SloydDocument, after: SloydDocument, world: readonly Board[], moves: ReadonlyMap<string, MoveOut>,
): { P: Board; X: Board; by: number } | null {
  const movedKey = new Map([...moves].map(([id, m]) => [storageKey(doc, id), { P: world.find((b) => b.id === id)!, by: m.by }]));
  if (![...movedKey.values()].some(({ P }) => (P.biscuitSlots ?? []).length > 0)) return null;
  const pairs = (d: SloydDocument) => {
    const f = flatDocument(d);
    return biscuitJoints(f).map((j) => ({ a: f.boards[j.a]!.id, b: f.boards[j.b]!.id, key: JSON.stringify(j.pairs) }));
  };
  const now = new Set(pairs(after).map((l) => `${l.a}|${l.b}|${l.key}`));
  const byId = new Map(world.map((b) => [b.id, b]));
  for (const l of pairs(doc)) {
    if (now.has(`${l.a}|${l.b}|${l.key}`)) continue;
    for (const [mine, other] of [[l.a, l.b], [l.b, l.a]] as const) {
      const m = movedKey.get(storageKey(doc, mine));
      if (m) return { P: m.P, X: byId.get(other)!, by: m.by };
    }
  }
  return null;
}

/** Two world boxes: APART (some axis's gap more than `TOUCH`), OVERLAPPING (every axis more than `TOUCH` deep) or TOUCHING. */
function contactOf(a: Bounds, b: Bounds): 'apart' | 'touching' | 'overlapping' {
  const gaps = [0, 1, 2].map((k) => Math.max(a.min[k]! - b.max[k]!, b.min[k]! - a.max[k]!));
  if (gaps.some((g) => g > TOUCH)) return 'apart';
  return gaps.every((g) => g < -TOUCH) ? 'overlapping' : 'touching';
}

/**
 * D4.4 (fu 982 (a)): for EVERY world occurrence of a moved part's storage (a Definition edit moves every copy), against every
 * other world part, the contact (`contactOf`, on `partBounds`, so a leaning part reads its real extent) before the plan and after
 * it (`after`, the written world): the same, or APART → TOUCHING; anything else refuses, `into` when it is now OVERLAPPING. Null
 * when every contact holds. Its own corner partners are judged too: their ends run through its slab before and after (their
 * boxes OVERLAP both times), so they never refuse it (measured: excluding them changed no outcome, fu 982 (a) M11).
 */
function moveOutContact<P, F extends string>(
  doc: SloydDocument, world: readonly Board[], after: readonly Board[], moving: { moves: Map<string, MoveOut> }, kind: JointKind<P, F>,
  nameOf: (b: Board) => string,
): string | null {
  const mo = kind.copy.moveOut!;
  const before = new Map(world.map((b) => [b.id, partBounds(b)]));
  const now = new Map(after.map((b) => [b.id, partBounds(b)]));
  const keyOf = new Map(world.map((b) => [b.id, storageKey(doc, b.id)]));
  for (const [pid, m] of moving.moves) {
    const P = world.find((b) => b.id === pid)!;
    for (const O of world) {
      if (keyOf.get(O.id) !== keyOf.get(pid)) continue;
      for (const X of world) {
        if (X.id === O.id) continue;
        const was = contactOf(before.get(O.id)!, before.get(X.id)!);
        const is = contactOf(now.get(O.id)!, now.get(X.id)!);
        if (was === is || (was === 'apart' && is === 'touching')) continue;
        return mo.contact(nameOf(P), m.by, nameOf(X), is === 'overlapping', doc.units);
      }
    }
  }
  return null;
}

/** Write planned corners (box joints Spec difference 3 revised): `writeBackParts`, one `{ before, after }` per planned
 *  world part, with `keepWorld` (spec §6), so every placement of a definition and every user of a Shape follows. */
export function writeCorners(doc: SloydDocument, parts: ReadonlyMap<string, Board>): SloydDocument {
  const world = worldParts(doc);
  const edits = [...parts].map(([id, after]) => ({ before: world.find((b) => b.id === id)!, after }));
  return writeBackParts(doc, edits);
}
