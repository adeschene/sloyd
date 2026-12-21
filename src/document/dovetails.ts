import type { Board, CurveSegment, Cut, CutFrom, Dimension, Dovetail, Region, SloydDocument } from './types';
import { faceSlotEndRefusal } from './biscuitText';
import { faceSlotJointRefusal } from './biscuitSlotFaults';
import type { CurveSpan, ViewCurve } from './curves';
import { slabOn, type JointZone } from './jointClear';
import type { Units } from '../units/length';
import {
  DOVETAIL_COUNT_MAX, byDovetailEnd, carriesJLips, dovetailAt, dovetailJLips, dovetailLayout, dovetailsOf, dovetailSpan, dovetailTailWidth, hasDovetails,
  jointLineOf, sameDovetail,
} from './dovetailModel';
import { clippedRegion, cutsThatRemoveStock } from './cuts';
import { axisDimensions, boardExtents, endFacing } from './geometry';
import { leans } from './lean';
import { hasTenons } from './roundTenons';
import { hasRectTenons } from './rectTenons';
import { hasMortises } from './mortises';
import { hasMiterSlots } from './miterSlots';
import { hasMiterKeys } from './miterKeys';
import { fingerCorners, fingerSetAt, fingerSets } from './boxJoints';
import { nextId } from './ids';
import { displayNames, worldParts } from './tree';
import {
  RUN_RANK, cornerCandidate, cutRunsThrough, engagedCorner, meetsEnd, planCorners, restoredToward, touchingNeighbours, unevenMargins, writeCorners, type Corner, type CornerCopy, type CornerEnd,
  type JointKind, type NotedZone,
} from './cornerPlan';
import {
  DOVETAIL_COUNT_WHOLE, DOVETAIL_NO_CORNER, DOVETAIL_SLOPE_RANGE, dovetailContainers, dovetailCutInTheWay, dovetailedLines,
  dovetailFeatureInTheWay, dovetailHeights, dovetailHoleInTheWay, dovetailIgnored, dovetailLengthLine, dovetailHeightLine, dovetailLinkedDisagree, dovetailLinkedMate,
  dovetailLinkSplit, dovetailMirrored, dovetailMoveClear, dovetailPlainStock, dovetailTailsOn, dovetailThreeWay, dovetailTooNarrow,
  DOVETAIL_LAP_PARSE, DOVETAIL_LIP_PARSE, dovetailLipMixing, dovetailLipsDisagree, dovetailLipsFacing, dovetailSwapLip, dovetailTooShort, dovetailTooThin,
  dovetailLipsOnTaller, dovetailStoredLipsUneven, dovetailTailsTaller, dovetailTailsTallerLipped,
  dovetailTopNotUp, dovetailTwoCorners, lipWhere, dovetailStaggered, dovetailPlainLine, type DovetailFeature,
  dovetailBoxTwoEdges, dovetailLipsBesideBox, dovetailOnBoxEnd, dovetailPartsBoxJoints,
} from './dovetailText';
import { MOVE_OUT_COPY } from './cornerText';

/**
 * Through dovetails (dovetails spec §3.2, §3.5): the ONE home of the layout, of the faults (`dovetailFaults`, the ONE
 * decider) and of the dovetail kind of the shared corner planner (`dovetailPlan`, spec §3.1–§3.3, §6, G3). Numbers only: a
 * TYPE-only `Units` import (the pin width and the Auto pitch depend on the project's units, but no text is produced here;
 * every sentence is `dovetailText.ts`'s, as box joints' are `boxJointText.ts`').
 */

/** The default slope, 1:8 (spec §4, Global Constraints): Dovetail the corners' field's start and joinery's (fu 501 D1). */
export const DEFAULT_DOVETAIL_SLOPE = 8;

/** The pin width at the narrow end (spec §3.2, the user: fixed, never typed): 1/4" imperial, 6 mm metric. */
export function pinWidth(units: Units): number {
  return units.display === 'metric-mm' ? 6 / 25.4 : 0.25;
}

/** The Auto pitch (spec §3.2): one tail per 1.5" (38 mm metric) of the joint's height. */
const autoPitch = (units: Units): number => (units.display === 'metric-mm' ? 38 / 25.4 : 1.5);

/** Auto's first count for a joint `H` high (spec §3.2), BEFORE the fault lowering (the planner lowers it while `narrow`
 *  holds on either part): `max(1, round(H / A))`. */
export function autoTailCount(H: number, units: Units): number {
  return Math.max(1, Math.round(H / autoPitch(units)));
}

/**
 * The Auto lap (half-blind spec §3.2, Global Constraints): a third of the pin part's thickness `t`, to the nearest 1/16"
 * (at least 1/8") imperial, or the nearest whole mm (at least 3 mm) metric. Computed as a whole number of steps DIVIDED by
 * the step's denominator (`n / 16`, `n / 25.4`), so 6 mm is exactly `6 / 25.4`, as `pinWidth` writes it.
 */
export function autoLap(t: number, units: Units): number {
  const den = units.display === 'metric-mm' ? 25.4 : 16;
  const min = units.display === 'metric-mm' ? 3 : 2;
  return Math.max(min, Math.round((t * den) / 3)) / den;
}

/** The Auto lip (lipped fronts spec §3.2, Global Constraints): 1/4" imperial, 6 mm metric (`6 / 25.4`, as `pinWidth`
 *  writes it), the shop reference's rabbet width. */
export function autoLip(units: Units): number {
  return units.display === 'metric-mm' ? 6 / 25.4 : 0.25;
}

/** The layout and the joint line live in the leaf `dovetailModel.ts` (so the copy home `dovetailText.ts` reads them without
 *  an import cycle through this module's copy table); re-exported here, their documented home. */
export { dovetailJLips, dovetailLayout, dovetailSpan, jointLineOf, type DovetailLayout } from './dovetailModel';

/** What makes a stored dovetail build nothing (spec §3.2, §3.5), in this order. `lip`: lipped fronts spec §3.5; `plain`:
 *  uneven corners spec §3.4. */
export type DovetailFault = 'count' | 'slope' | 'lap' | 'lip' | 'plain' | 'depth' | 'narrow';

/** Float noise: a tail exactly as wide as a pin passes (spec §3.2, judged at 1e-9). */
const EPS = 1e-9;

/** A PINS entry's lip (lipped fronts spec §3.2), the ONE reading of it: the stored `lip` on a lipped pins entry (one that
 *  also carries its `lap`: a lip exists only alongside a lap, spec §3.3), else 0 — a tails entry's lip is a record, and a
 *  through or half-blind entry has none. */
const lipOf = (d: Dovetail): number => (d.role === 'pins' && d.lap !== undefined ? d.lip ?? 0 : 0);

/** How far back from its end a dovetail reaches along `dim` (lipped fronts spec §3.2, Ruling A): `depth`, plus the lip on a
 *  lipped pins entry (the sockets sit behind the shoulder, `lip` in from the end). `depth + 0` is `depth` exactly, so every
 *  through and half-blind reader is unchanged. */
export const dovetailRun = (d: Dovetail): number => d.depth + lipOf(d);

/**
 * The ONE fault decider (spec §3.2), on the part's OWN sizes: `H = b[J]`; the angled extent `X` is `d.depth` for tails
 * (the baseline; on a half-blind corner already `tP − lap`) and `b.thickness − (d.lap ?? 0)` for pins (across the part's
 * own thickness, less a half-blind lap: the sockets run from the lap plane; half-blind spec §3.2). Faults, in order:
 * `count` (not an integer >= 1), `slope` (outside [4, 12]), `lap` (a PINS entry with a lap not strictly inside its own
 * thickness, to 1e-9; a tails entry's lap is a record and never faults), `depth` (reaching the part's own size along `dim`,
 * or, with the part's other dovetail on the same `dim`, the two depths together reaching it to 1e-9), `narrow` (a tail at
 * its narrowest, `Te − 2·X/s`, narrower than a pin at its widest, `p + 2·X/s`, by more than 1e-9).
 * `lip` (lipped fronts spec §3.5; after `lap`): a PINS entry with a `lip` whose part's other lipped pins entry differs in
 * `lip`, `lap` or `lipEdges` (each describes the part's J lips and its rabbets: they must agree), or whose J span
 * (`dovetailSpan`) is 1e-9 or less; and an entry carrying J lips beside ANY other dovetail that is not a pins entry on its
 * `dim` sharing its `lip`, `lap` and `lipEdges` (another `dim`, tails, lip-free or half-blind pins: inv 62's "correct or
 * refuses"). `plain` (uneven corners spec §3.4; after `lip`): an entry with `plainMin` or `plainMax` where a present one is
 * not both finite and more than 1e-9, or the span they leave is 1e-9 or less, or the part (the entry itself included: `d` may be a
 * trial copy) carries J lips (`carriesJLips`): one part's J is never shrunk by two sources. `H` is that span's length (`b[J]`
 * exactly on a part without J lips or margins).
 */
/** A pins entry's `lap` strictly inside a part `thickness` thick (to 1e-9; NaN fails): the `lap` fault's ONE test, also the
 *  zones' (`dovetailJointZones`: a faulted lap has no slab). */
const lapInside = (lap: number, thickness: number): boolean => lap > EPS && lap < thickness - EPS;
/** A pins entry's outside face, as every reader takes it (`'min'` when absent). */
const faceOf = (d: Dovetail): CutFrom => d.outside ?? 'min';

export function dovetailFaults(b: Board, d: Dovetail): DovetailFault[] {
  const out: DovetailFault[] = [];
  if (!(Number.isInteger(d.count) && d.count >= 1)) out.push('count');
  if (!(d.slope >= 4 && d.slope <= 12)) out.push('slope');
  if (d.role === 'pins' && d.lap !== undefined && !lapInside(d.lap, b.thickness)) out.push('lap');
  const span = dovetailSpan(b, d);
  if (d.role === 'pins' && d.lip !== undefined) {
    // The OTHER entries by `(dim, end)`, as `other` below: `d` may be a trial copy judged against the part's stored entries.
    const disagree = dovetailsOf(b).some((x) => !(x.dim === d.dim && x.end === d.end) && x.role === 'pins' && x.lip !== undefined
      && (x.lip !== d.lip || x.lap !== d.lap || x.lipEdges !== d.lipEdges || faceOf(x) !== faceOf(d)));
    // A J-lipped entry (inv 62, correct or refuses; the controller's ruling): every other dovetail on the part must be a pins
    // entry on its dim sharing its lip, lap and lipEdges — else that entry would lay out on the shrunk span unasked.
    const alien = carriesJLips(d) && dovetailsOf(b).some((x) => !(x.dim === d.dim && x.end === d.end)
      && !(x.role === 'pins' && x.dim === d.dim && x.lip === d.lip && x.lap === d.lap && x.lipEdges === d.lipEdges && faceOf(x) === faceOf(d)));
    if (disagree || alien || span[1] - span[0] <= EPS) out.push('lip');
  }
  if (d.plainMin !== undefined || d.plainMax !== undefined) {
    const bad = (v: number | undefined) => v !== undefined && !(Number.isFinite(v) && v > EPS);
    const lipped = carriesJLips(d) || dovetailsOf(b).some(carriesJLips);
    if (bad(d.plainMin) || bad(d.plainMax) || !(span[1] - span[0] > EPS) || lipped) out.push('plain');
  }
  // Also when it meets or crosses the part's OTHER dovetail on the same dim (Task 4 fix ruling): the two depths together
  // reaching the part's size (to 1e-9) leave no wood between the two joints.
  // A lipped pins entry is judged on its RUN, `depth + lip` (lipped fronts spec §3.2): a computed sum, so to 1e-9 (inv 22),
  // as the paired clause; a through or half-blind entry keeps its exact `depth >= size` test. The paired clause sums the
  // two runs (each `depth` alone unless lipped: `depth + 0` is `depth`).
  const other = dovetailsOf(b).find((x) => x.dim === d.dim && x.end !== d.end);
  const lip = lipOf(d);
  if (d.depth >= b[d.dim] || (lip > 0 && d.depth + lip >= b[d.dim] - EPS)
    || (other !== undefined && dovetailRun(d) + dovetailRun(other) >= b[d.dim] - EPS)) out.push('depth');
  const X = d.role === 'tails' ? d.depth : b.thickness - (d.lap ?? 0);
  const Te = dovetailTailWidth(span[1] - span[0], d.count, d.pin);
  if (Te - (2 * X) / d.slope < d.pin + (2 * X) / d.slope - EPS) out.push('narrow');
  return out;
}

/**
 * The zone a dovetailed end keeps clear (spec §3.6, the builder check): the span `depth` back from each STORED dovetail's
 * end (a faulted one too: it builds again once fixed), the whole section. A `region` (part-local; a cut's
 * `clippedRegion`) meeting one by more than 1e-9 on every dimension refuses with the zone sentence naming `name`;
 * otherwise null. Holes are judged by `holeTouchesBox` against `dovetailZones` (the store's caller).
 */
export function dovetailZoneRefusal(b: Board, region: Region, name: string = b.name): string | null {
  const meets = dovetailZones(b).some((z) => DIMS.every((x) => Math.min(region[x][1], z[x][1]) - Math.max(region[x][0], z[x][0]) > EPS));
  return meets ? dovetailMoveClear(name) : null;
}
const DIMS: readonly Dimension[] = ['length', 'width', 'thickness'];

/**
 * A cut (as it would be stored on `b`) reaching a dovetailed end's zone (spec §3.6): the zone sentence naming `name`, else
 * null. Judged as the corner planner judges a corner region: only a cut that removes stock (`cutsThatRemoveStock`), and one
 * running straight THROUGH that end along the dovetail's `dim` (`cutRunsThrough`, the ONE predicate: a drawer bottom's
 * groove) is exempt. Any other cut whose `clippedRegion` meets a zone by more than 1e-9 refuses.
 */
export function dovetailCutRefusal(b: Board, cut: Cut, name: string = b.name): string | null {
  if (!hasDovetails(b)) return null;
  const probe = { ...b, cuts: [cut] };
  if (cutsThatRemoveStock(probe).length === 0) return null;
  const r = clippedRegion(probe, cut);
  const zones = dovetailZones(b);
  const list = dovetailsOf(b);
  const meetsZone = (z: Region) => DIMS.every((x) => Math.min(r[x][1], z[x][1]) - Math.max(r[x][0], z[x][0]) > EPS);
  const meets = list.some((d, i) => {
    if (!meetsZone(zones[i]!)) return false;
    // The exemption covers the zone's own span (Ruling A): `depth + lip` on a lipped pins entry.
    return !cutRunsThrough(probe, cut, d.dim, d.end, dovetailRun(d));
  })
    // A J strip (lipped fronts spec §3.4, §3.5): NO run-through exemption — a groove along it would breach the lip.
    || zones.slice(list.length).some(meetsZone);
  return meets ? dovetailMoveClear(name) : null;
}

/** Each stored dovetail's zone (part-local): `[b[dim] − depth, b[dim]]` (max end) or `[0, depth]` (min end) on its `dim`,
 *  the whole of the other two dimensions — one per entry, in order (callers index it by the entry) — then, AFTER them, one
 *  strip per lipped J face (lipped fronts spec §3.4, §3.5; `dovetailJLips`): `[b[J] − L, b[J]]` or `[0, L]` on J, the whole
 *  of the other two. */
export function dovetailZones(b: Board): Region[] {
  const out = dovetailsOf(b).map((d) => dovetailZone(b, d));
  const first = dovetailsOf(b).find(carriesJLips);
  if (first) {
    for (const [, lo, hi] of dovetailJStrips(b, first.dim)) {
      const z: Region = { length: [0, b.length], width: [0, b.width], thickness: [0, b.thickness] };
      z[jointLineOf(first.dim)] = [lo, hi];
      out.push(z);
    }
  }
  return out;
}

/** The dovetail joint zones `jointClear`'s predicate judges (joints on featured parts spec §3.1–§3.2): one per `dovetailZones`
 *  region, in that order, each with its entry's `dim`/`end`; the J strips take the first `carriesJLips` entry's. Zones are
 *  paired with entries BY INDEX, on `dovetailZones`' contract (one region per entry, in `dovetailsOf` order — "callers index it
 *  by the entry" — then the J strips). The SLAB (the
 *  show-face wood the joint leaves solid) is a lapped pins entry's (half-blind or lipped): `slabOn` its `lap` and `outside`
 *  face, on thickness; every other entry has none (a tails entry's `lap` is a record; a FAULTED lap, `lapInside`, has none either). */
/** `b`'s dovetail zones with their exemptions (fu 660): an entry's zone exempts a cut running through it by its RUN
 *  (`dovetailRun`, as `dovetailCutRefusal`); a J strip (after the entries' zones) exempts nothing. The kept-overlap notes and the
 *  planner's re-plan exemption (`storedZones`) both read it. */
export function dovetailNotedZones(b: Board): NotedZone[] {
  const list = dovetailsOf(b);
  return dovetailJointZones(b).map((z, i) => ({ z, through: i < list.length ? dovetailRun(list[i]!) : null, own: [] }));
}

export function dovetailJointZones(b: Board): JointZone[] {
  const list = dovetailsOf(b);
  const lipped = list.find(carriesJLips);
  // A FAULTED lap (not strictly inside the thickness: a later thickness edit, kept) has no slab: the whole zone, conservatively
  // (code review R11, F1; its slab would cover the whole thickness and leave no zone to judge).
  const slab = (d: Dovetail): [number, number] | null => (d.role !== 'pins' || d.lap === undefined || !lapInside(d.lap, b.thickness)
    ? null
    : slabOn(b.thickness, d.lap, d.outside ?? 'min'));
  // The J strips' slab is the lipped entries' ONE lap face; entries that disagree on it (a kept `lip` fault) give the strips
  // none, conservatively, so no stored order (a mirror re-sorts the entries) picks a face (code review R11, F3).
  const one = lipped !== undefined && list.filter(carriesJLips).every((x) => x.lap === lipped.lap && faceOf(x) === faceOf(lipped));
  return dovetailZones(b).map((region, i) => {
    const d = i < list.length ? list[i]! : lipped!;
    return { region, slab: i < list.length || one ? slab(d) : null, dim: d.dim, end: d.end };
  });
}

/** One dovetail's zone (`dovetailZones`' rule); the drawing tags a built dovetail's edges by it (joint callouts spec §5),
 *  narrowed on J for an entry with plain margins (`dovetailTagZone`).
 *  A lipped pins entry's runs `depth + lip` back (`dovetailRun`, lipped fronts spec §3.4): the joint and the end rabbet. */
export function dovetailZone(b: Pick<Board, Dimension>, d: Dovetail): Region {
  const r: Region = { length: [0, b.length], width: [0, b.width], thickness: [0, b.thickness] };
  const run = dovetailRun(d);
  r[d.dim] = d.end === 'min' ? [0, run] : [b[d.dim] - run, b[d.dim]];
  return r;
}

/** One dovetail's TAG zone (uneven corners spec §3.6): the zone the drawing tags its edges by. An entry with plain margins
 *  (Hi's, on an uneven corner) is `dovetailZone` with J narrowed to `dovetailSpan`, so its plain wood's edges are never
 *  tagged as the dovetail; every other entry's IS `dovetailZone` (even a J-lipped one, whose span is narrowed by its lips:
 *  its J strips tag the lips, and its end zone stays whole J, as before). The refusal zones (`dovetailZone`, `dovetailZones`)
 *  stay whole J (§3.2). */
export function dovetailTagZone(b: Pick<Board, Dimension | 'dovetails'>, d: Dovetail): Region {
  const r = dovetailZone(b, d);
  if (d.plainMin === undefined && d.plainMax === undefined) return r;
  r[jointLineOf(d.dim)] = dovetailSpan(b, d);
  return r;
}

const NONE: readonly Dovetail[] = [];
const BUILT = new WeakMap<object, readonly Dovetail[]>();

/** The dovetails that BUILD (spec §3.5): fault-free, judged on the stored part. A faulted dovetail builds nothing (the
 *  part reads as plain stock at that end), as a faulted tenon (inv 58). Memoised per board OBJECT (a part is never
 *  mutated: an edit makes a new object); the list is frozen, so no caller can change what the next one reads. */
export function builtDovetails(b: Board): readonly Dovetail[] {
  if (!b.dovetails || b.dovetails.length === 0) return NONE;
  const hit = BUILT.get(b);
  if (hit) return hit;
  const out = Object.freeze(dovetailsOf(b).filter((d) => dovetailFaults(b, d).length === 0));
  BUILT.set(b, out);
  return out;
}

/** One dovetail reflected along `m` (inv 44: a FLAG FLIP, never arithmetic), or the SAME object when nothing moves:
 *  along its own `dim` its `end` swaps; along the thickness a pins entry's `outside` swaps; along J `lipEdges` (lipped
 *  fronts spec §3.3: `min` ↔ `max`, `both` and absent stay) and the plain margins (uneven corners spec §3.3: `plainMin` ↔
 *  `plainMax`, the KEYS swapped, an absent one staying absent) move, both in ONE new object — the layout is a palindrome over
 *  a span whose lips and margins swap with it. An entry with neither J-lip edges `min`/`max` nor a margin is the SAME object. */
function mirrorOne(d: Dovetail, m: Dimension): Dovetail {
  if (m === d.dim) return { ...d, end: d.end === 'min' ? 'max' : 'min' };
  if (m === 'thickness' && d.outside) return { ...d, outside: d.outside === 'min' ? 'max' : 'min' };
  if (m !== jointLineOf(d.dim)) return d;
  const edges = d.lipEdges === 'min' || d.lipEdges === 'max';
  const margins = d.plainMin !== undefined || d.plainMax !== undefined;
  if (!edges && !margins) return d;
  const { plainMin, plainMax, ...rest } = d;
  return {
    ...rest,
    ...(edges ? { lipEdges: d.lipEdges === 'min' ? 'max' as const : 'min' as const } : {}),
    ...(plainMax !== undefined ? { plainMin: plainMax } : {}),
    ...(plainMin !== undefined ? { plainMax: plainMin } : {}),
  };
}

/** Dovetails reflected along dimension `m` (spec §3.4, inv 44), decided per entry, then re-sorted into canonical order.
 *  When no entry moves, the SAME array comes back. Its own inverse. */
export function mirrorDovetails(list: readonly Dovetail[], m: Dimension): Dovetail[] {
  const out = list.map((d) => mirrorOne(d, m));
  if (out.every((d, i) => d === list[i])) return list as Dovetail[];
  return out.sort(byDovetailEnd);
}

/**
 * A part's dovetails lowered back through ONE mirror along `m` (treeEdit's lowerTenons, inv 44, 46): `mirrorDovetails`,
 * its own inverse; a dovetail equal to the stored one with the same id maps back to THAT object, and when all are reused,
 * the stored array (an untouched list is never rewritten). A draft with no dovetails (none, or a removal) adds no key: its
 * own key, present or absent, is the after-state's.
 */
export function lowerDovetails(stored: Dovetail[] | undefined, draft: Pick<Board, 'dovetails'>, m: Dimension): { dovetails?: Dovetail[] } {
  if (!draft.dovetails || draft.dovetails.length === 0) return {};
  const byId = new Map((stored ?? []).map((d) => [d.id, d]));
  const out = mirrorDovetails(draft.dovetails, m).map((d) => {
    const s = byId.get(d.id);
    return s && sameDovetail(s, d) ? s : d;
  });
  return { dovetails: stored && out.length === stored.length && out.every((d, i) => d === stored[i]) ? stored : out };
}

// ---- Geometry: a dovetail's waste as view curves (dovetails spec §3.5; Spec difference 1: round tenons' route) -----

/**
 * Every socket outline a BUILT dovetail draws (dovetails spec §3.5; Amended 2026-11-29, DC-1): the ONE source of the socket
 * points `dovetailViewCurves` draws and `dovetailCorners` offers, so the two cannot drift. Each socket is four points in its
 * role's own plane, read off the ONE layout's bounds over the ONE J span (`dovetailSpan`):
 * - TAILS, `(run, J)`, one per PIN socket `k = 0..N`: `[end, a]`, `[end, c]`, `[r, c1]`, `[r, a1]` — the end face's bounds,
 *   then the floor at `r = e ∓ depth`, each side `w = depth / s` further out (`a1 = a`, `c1 = c` at a half pin's J face);
 * - PINS, `(J, thickness)`, one per TAIL socket `k = 0..N−1`: `[a, v0]`, `[c, v0]`, `[c − w, vi]`, `[a + w, vi]` — the tail's
 *   bounds on the outside face (`v0`; HALF-BLIND, the lap plane), narrowing `w = T / s` (half-blind `(T − lap) / s`) to the
 *   inside face `vi`.
 * `v0` and `vi` are the pins' (meaningless for tails).
 */
function socketOutlines(b: Board, d: Dovetail): { sockets: [number, number][][]; v0: number; vi: number } {
  // The ONE J span (lipped fronts spec §3.5): the layout over its length, every bound `+ j0` (exact `+ 0` without J lips).
  const [j0, j1] = dovetailSpan(b, d);
  const bounds = dovetailLayout(j1 - j0, d.count, d.slope, d.pin).bounds.map((x) => x + j0);
  const N = d.count;
  const sockets: [number, number][][] = [];
  if (d.role === 'tails') {
    const e = d.end === 'max' ? b[d.dim] : 0;
    const r = d.end === 'max' ? e - d.depth : d.depth;
    const w = d.depth / d.slope;
    for (let k = 0; k <= N; k += 1) {
      const a = bounds[2 * k]!, c = bounds[2 * k + 1]!;
      const a1 = k === 0 ? a : a - w, c1 = k === N ? c : c + w;
      sockets.push([[e, a], [e, c], [r, c1], [r, a1]]);
    }
    return { sockets, v0: 0, vi: 0 };
  }
  // (J, thickness) = `uvDims(dim)` for either run dimension.
  const T = b.thickness;
  const [vo, vi] = d.outside === 'max' ? [T, 0] : [0, T];
  // Half-blind (half-blind spec §3.4): the socket starts at the LAP PLANE `vl`, `lap` in from the outside face, and narrows
  // over `T − lap` to the inside face; the lap slab in front of it is uncut wood. Through: from the outside face, over `T`.
  const [v0, w] = d.lap === undefined ? [vo, T / d.slope] : [vo + (vi > vo ? d.lap : -d.lap), (T - d.lap) / d.slope];
  for (let k = 0; k < N; k += 1) {
    const a = bounds[2 * k + 1]!, c = bounds[2 * k + 2]!;
    sockets.push([[a, v0], [c, v0], [c - w, vi], [a + w, vi]]);
  }
  return { sockets, v0, vi };
}

/**
 * A BUILT dovetail's waste as SQUARE-span view curves (`CurveSpan.square`, `squareSpan`), so `boardBodies` stays the ONE place
 * it becomes geometry and bodies stay convex (inv 48): `geometryBoard` appends them after the round tenons' for each
 * fault-free dovetail. VIEW-ONLY: never stored, never validated. Every boundary is `dovetailLayout(...).bounds` (the ruling:
 * never recomputed here); the slope moves each one by `x / s` at distance `x` from the outside plane.
 *
 * - TAILS: one curve per PIN socket (each half pin and pin), through the THICKNESS over its whole extent (a span with no
 *   stop), its outline in `uvDims('thickness')` = (length, width): at the end face the socket's outside-plane bounds, at
 *   `depth` back each side `depth / s` further out (the socket widens, the tails narrow); a half pin's outer side stays on
 *   the J face. Traced along the end face (and the J face for a half pin) where it lies on them.
 * - PINS: one curve per TAIL socket, through `dim` from the baseline to the end with ONE square stop at the baseline (a plain
 *   wall, as a tenon's shoulder), its outline in `uvDims(dim)` = (J, thickness): at the `outside` face the tail's
 *   outside-plane bounds, at the other face each side `thickness / s` further in (the socket narrows, the pins widen).
 *   HALF-BLIND (a `lap`, half-blind spec §3.4): the outline starts at the LAP PLANE `vl = vo ± lap` (toward the inside face)
 *   with the tail's outside-plane bounds, and each side moves `(thickness − lap) / s` in by the inside face; it touches the
 *   inside face and the end face only, the lap slab uncut.
 *   LIPPED (a `lip` with the lap, lipped fronts spec §3.2): the same outline, its run span SHIFTED `lip` in from the end —
 *   from the baseline `E ∓ (lip + depth)` to the SHOULDER plane `E ∓ lip`, a square stop at both — and one more curve, the
 *   END RABBET (id `dovetail/<id>/rabbet`): through J over the part's whole J extent (no stops), its outline in `uvDims(J)`
 *   = (dim, thickness) the rectangle `[shoulder, E] × [inside face, lap plane]`. It abuts the sockets at the shoulder plane
 *   (the sockets' outline lies inside its face there), and leaves the lip, the outside face to the lap plane, uncut.
 *   LIPS ON THE EDGES (`lipEdges`, spec §3.5): every bound is read off the ONE J span (`dovetailSpan`: the layout over its
 *   length, each bound `+ span[0]`, exact `+ 0` on a part without J lips), and the part's J rabbets come from ONE entry
 *   (`dovetailJRabbetSource`): ids `dovetail/<id>/rabbet-<min|max>`, through `dim` over the whole run (no stops), the outline in
 *   `uvDims(dim)` = (J, thickness) `[J face ∓ L, J face] × [inside face, lap plane]`. Each overlaps each end rabbet over an
 *   `L × L` corner; both are waste, so the bodies stay convex and the mesh watertight (Task 8's proof).
 *
 * Both describe the same prism: x runs from the outside plane (the tail part's end face = the pin part's outside face)
 * into the corner in both. Ids `dovetail/<dovetail id>/<k>` (the loader re-mints a stored id holding `/`, inv 33);
 * `uFrom`/`vFrom` 'min'.
 */
export function dovetailViewCurves(b: Board, d: Dovetail): ViewCurve[] {
  const J = jointLineOf(d.dim);
  const N = d.count;
  const { sockets, v0, vi } = socketOutlines(b, d);
  const line = (to: [number, number]): CurveSegment => ({ type: 'line', to });
  const base = { uFrom: 'min' as const, vFrom: 'min' as const };
  const out: ViewCurve[] = [];
  if (d.role === 'tails') {
    // (dim, J) → (u, v) of `uvDims('thickness')` = (length, width).
    const at = ([r, j]: [number, number]): [number, number] => (d.dim === 'length' ? [r, j] : [j, r]);
    const span: CurveSpan = { lo: 0, hi: b.thickness, stopLo: false, stopHi: false, square: true };
    for (let k = 0; k <= N; k += 1) {
      const pts = sockets[k]!.map(at);
      out.push({ ...base, id: `dovetail/${d.id}/${k}`, through: 'thickness', span, start: pts[0]!, segments: [...pts.slice(1), pts[0]!].map(line) });
    }
    return out;
  }
  // Lipped (lipped fronts spec §3.2): the shoulder `E ∓ L` and the baseline `E ∓ (L + depth)`, each computed ONCE here and
  // read by the sockets and the rabbet alike (`dovetailRun` is `depth + L`, the zone's span).
  const L = lipOf(d);
  const E = d.end === 'max' ? b[d.dim] : 0;
  const shoulder = d.end === 'max' ? E - L : L;
  const baseline = d.end === 'max' ? E - dovetailRun(d) : dovetailRun(d);
  const span: CurveSpan = L > 0
    ? { lo: Math.min(shoulder, baseline), hi: Math.max(shoulder, baseline), stopLo: true, stopHi: true, square: true }
    : d.end === 'max'
      ? { lo: b[d.dim] - d.depth, hi: b[d.dim], stopLo: true, stopHi: false, square: true }
      : { lo: 0, hi: d.depth, stopLo: false, stopHi: true, square: true };
  for (let k = 0; k < N; k += 1) {
    const pts = sockets[k]!;
    out.push({ ...base, id: `dovetail/${d.id}/${k}`, through: d.dim, span, start: pts[0]!, segments: [...pts.slice(1), pts[0]!].map(line) });
  }
  if (L > 0) {
    // The end rabbet: (dim, thickness) = `uvDims(J)`, from the shoulder to the end face, from the inside face to the lap plane.
    const J0 = Math.min(shoulder, E), J1 = Math.max(shoulder, E);
    const pts: [number, number][] = [[J0, vi], [J1, vi], [J1, v0], [J0, v0]];
    const all: CurveSpan = { lo: 0, hi: b[J], stopLo: false, stopHi: false, square: true };
    out.push({ ...base, id: `dovetail/${d.id}/rabbet`, through: J, span: all, start: pts[0]!, segments: [...pts.slice(1), pts[0]!].map(line) });
  }
  if (isJRabbetSource(b, d)) {
    // The J rabbets (lipped fronts spec §3.5), once per part: (J, thickness) = `uvDims(dim)`, through `dim` over the whole run
    // (no stops), the `L` strip inside each lipped J face, from the inside face to the lap plane. They overlap each end
    // rabbet over its `L × L` corner (both waste; `boardBodies` keeps the wood convex).
    const runAll: CurveSpan = { lo: 0, hi: b[d.dim], stopLo: false, stopHi: false, square: true };
    for (const [face, a, c] of dovetailJStrips(b, d.dim)) {
      const pts: [number, number][] = [[a, vi], [c, vi], [c, v0], [a, v0]];
      out.push({ ...base, id: `dovetail/${d.id}/rabbet-${face}`, through: d.dim, span: runAll, start: pts[0]!, segments: [...pts.slice(1), pts[0]!].map(line) });
    }
  }
  return out;
}

/** The entry a part's J rabbets are built from (lipped fronts spec §3.5): its FIRST BUILT pins entry carrying lips on the edges
 *  (`carriesJLips`), else none. Built, not stored: a faulted entry builds nothing, so the rabbets never go missing while
 *  another entry's sockets build; and every lipped pins entry that builds agrees with it on `lip`, `lap` and `lipEdges` (the
 *  `lip` fault), so the J lips the span reads (`dovetailJLips`) are its. */
export function dovetailJRabbetSource(b: Board): Dovetail | undefined {
  return builtDovetails(b).find(carriesJLips);
}
/** `d` is the J rabbets' source, matched by `(dim, end)` (the `lip` fault's idiom), never by object identity: a copied entry
 *  builds the same. */
const isJRabbetSource = (b: Board, d: Dovetail): boolean => {
  const src = dovetailJRabbetSource(b);
  return src !== undefined && src.dim === d.dim && src.end === d.end;
};

/** Each lipped J face of `b` (`dovetailJLips`) as `[face, lo, hi]`: the strip `L` wide inside it, on J (`jointLineOf(dim)`) —
 *  the J rabbets' and the J zones' span, and the contacts' split (`designCheck.ts`). */
export function dovetailJStrips(b: Pick<Board, Dimension | 'dovetails'>, dim: Dovetail['dim']): ['min' | 'max', number, number][] {
  const J = jointLineOf(dim);
  const lips = dovetailJLips(b);
  const out: ['min' | 'max', number, number][] = [];
  if (lips.min > 0) out.push(['min', 0, lips.min]);
  if (lips.max > 0) out.push(['max', b[J] - lips.max, b[J]]);
  return out;
}

/**
 * A BUILT dovetail's drawn corners (dovetails spec, Amended 2026-11-29, DC-1–DC-2, superseding §3.5's "at the outside plane";
 * fu 870): every corner of every socket outline it draws, on wood, board-local, read off `socketOutlines` — the ONE source
 * `dovetailViewCurves` draws from, so the two cannot drift:
 * - tails: at both thickness faces, each socket's END-face vertices (the tail–pin boundaries `bounds[1..2N]`; a half pin's
 *   outer vertex there is air when it lies on the part's J face, its stock corner cut away, and is not offered; on an uneven
 *   corner's Hi part it sits on the plain margin's wood and is) and its FLOOR vertices at `r = e ∓ depth` (`a1`, `c1`: the
 *   tails' shoulders, a half pin's on its J face) — `4N + 4(N + 1)`, plus 2 per plain margin;
 * - pins: every socket vertex at the end and at the baseline — its wide corners on the `outside` face (HALF-BLIND, on the LAP
 *   PLANE instead: the outside face is unbroken lap wood) and its narrow corners `a + w`, `c − w` on the INSIDE face — `8N`.
 *   LIPPED (lipped fronts spec §3.4): those vertices at the SHOULDER and the baseline (the sockets' run span), and, at
 *   `J = 0` and `J = b[J]`, the end rabbet's three drawn corners — (end, lap plane), (shoulder, inside face), (shoulder, lap
 *   plane) — never its air corner (end, inside face).
 *   LIPS ON THE EDGES (spec §3.5; inv 16, drawn wood edges only): at a lipped J face `F`, whose J rabbet spans `[F ∓ L, F]`,
 *   the end rabbet's corners sit at `J = F` for (end, lap plane) and at `J = F ∓ L` — where the J rabbet's cheek meets the
 *   end rabbet — for (shoulder, inside face) and (shoulder, lap plane). The J rabbets' source entry (`dovetailJRabbetSource`) adds
 *   each J rabbet's drawn corners at a run end with no end rabbet: (end, `F`, lap plane), (end, `F ∓ L`, inside face), (end,
 *   `F ∓ L`, lap plane). Never a corner of any rabbet's removed box that lies in air.
 * Each lies on wood (a vertex of a drawn edge, inv 16), never in a socket. Every J station is read off the ONE span
 * (`dovetailSpan`): the layout's bounds `+ span[0]`.
 */
export function dovetailCorners(b: Board, d: Dovetail): Record<Dimension, number>[] {
  const J = jointLineOf(d.dim);
  const N = d.count;
  const { sockets, v0: v, vi } = socketOutlines(b, d);
  const e = d.end === 'max' ? b[d.dim] : 0;
  const r = d.end === 'max' ? e - d.depth : d.depth;
  const pt = (run: number, j: number, t: number) => ({ [d.dim]: run, [J]: j, thickness: t }) as Record<Dimension, number>;
  if (d.role === 'tails') {
    // (run, J) vertices: the end face's, less a half pin's outer one where it lies on the part's J face (air: the stock
    // corner is cut away; on an uneven corner's Hi part it sits on the plain margin's wood and is kept), then every floor
    // vertex; at both faces.
    const onJFace = ([, j]: [number, number]) => Math.abs(j) <= 1e-9 || Math.abs(j - b[J]) <= 1e-9;
    const ends = sockets.flatMap((q, k) => [...(k === 0 && onJFace(q[0]!) ? [] : [q[0]!]), ...(k === N && onJFace(q[1]!) ? [] : [q[1]!])]);
    const floors = sockets.flatMap((q) => [q[3]!, q[2]!]);
    return [...ends, ...floors].flatMap(([run, j]) => [pt(run, j, 0), pt(run, j, b.thickness)]);
  }
  // (J, thickness) vertices at both run stations: the wide corners on the outside face (half-blind: the LAP PLANE `v`, never
  // the outside face — unbroken lap wood, nothing drawn there), then the narrow corners on the inside face `vi`.
  const wide = sockets.flatMap((q) => [q[0]!, q[1]!]);
  const narrow = sockets.flatMap((q) => [q[3]!, q[2]!]);
  const at = (s0: number, s1: number) => [
    ...wide.flatMap(([j, t]) => [pt(s0, j, t), pt(s1, j, t)]),
    ...narrow.flatMap(([j, t]) => [pt(s0, j, t), pt(s1, j, t)]),
  ];
  // Lipped: the sockets' span is the view curves' — shoulder `e ∓ L`, baseline `e ∓ (L + depth)` (`L = 0`: `e` and `r`).
  const L = lipOf(d);
  if (L === 0) return at(e, r);
  const shoulder = d.end === 'max' ? e - L : L;
  const baseline = d.end === 'max' ? e - dovetailRun(d) : dovetailRun(d);
  // Each J face: its own station (the face) and, when lipped, the J rabbet's cheek `L` inside it.
  const strips = dovetailJStrips(b, d.dim);
  const faces: [number, number][] = (['min', 'max'] as const).map((f) => {
    const face = f === 'min' ? 0 : b[J];
    const s = strips.find((x) => x[0] === f);
    return [face, s === undefined ? face : f === 'min' ? s[2] : s[1]];
  });
  const out = [
    ...at(shoulder, baseline),
    ...faces.flatMap(([face, cheek]) => [pt(e, face, v), pt(shoulder, cheek, vi), pt(shoulder, cheek, v)]),
  ];
  if (isJRabbetSource(b, d)) {
    const built = builtDovetails(b);
    for (const end of ['min', 'max'] as const) {
      if (built.some((x) => x.dim === d.dim && x.end === end && lipOf(x) > 0)) continue;
      const r = end === 'max' ? b[d.dim] : 0;
      for (const [face, lo, hi] of strips) {
        const cheek = face === 'min' ? hi : lo;
        out.push(pt(r, face === 'min' ? lo : hi, v), pt(r, cheek, vi), pt(r, cheek, v));
      }
    }
  }
  return out;
}

// ---- The planner (dovetails spec §3.1–§3.3, §6, G3): the dovetail kind over the shared corner planner ---------------

/** The action's inputs (spec §4; half-blind spec §4; lipped fronts spec §4): the slope `1:slope`, the typed tail count
 *  (null: Auto, or the kept count on a corner already dovetailed, spec G3), Swap tails and pins, the Joint (absent:
 *  `'keep'`, each corner's stored kind, a new corner through), the typed lap (absent or null: the kept lap on a re-plan
 *  whose pin part is unchanged, else Auto; ignored on a through corner) and the typed lip (the same rule, Auto `autoLip`;
 *  ignored on a corner that is not lipped). */
export interface DovetailOptions {
  slope: number; count: number | null; swap: boolean; joint?: 'keep' | 'through' | 'half-blind' | 'lipped'; lap?: number | null;
  lip?: number | null; lipEdges?: LipEdgesOption;
}
/** The Lip edges choice (lipped fronts spec §3.5, §4): `Ends and top`, `All round`, `Ends only`. Read on a `lipped` Joint only
 *  (`keep` keeps each corner's stored edges). */
export type LipEdgesOption = 'ends-top' | 'all' | 'ends';
/** The planner's answer to an ABSENT `lipEdges` on a `lipped` Joint: `ends` (chunk 1's behaviour, byte for byte). The
 *  panel and the store default to `ends-top` (spec §4, §9.5: the SELECT's default; Task 10); the plan's Global Constraints
 *  put that default on `DovetailOptions` itself, which would re-edge every chunk-1 caller (Task 9 report). */
const ABSENT_LIP_EDGES: LipEdgesOption = 'ends';
/** The plan. `parts` maps every dovetailed WORLD part (its occurrence id) to its full new world board (another placement of
 *  a definition and every user of a Shape follow through the write-back, inv 46); `corners` names each corner's two world
 *  parts, the one that took the tails, its count and slope, its lap (null: through) and its lip (null: not lipped); `notes`
 *  are the success lines in order. */
export interface DovetailPlan {
  parts: Map<string, Board>;
  corners: { a: string; b: string; tails: string; N: number; s: number; lap: number | null; lip: number | null }[];
  notes: string[];
}

/** One corner's dovetail plan: the count, slope and pin width; which side (0 or 1) takes the tails; the pin side's
 *  `outside`, part-local on the pin part's WORLD board (its thickness face where the tail part's end lands); the lap
 *  (null: through); and the lip (null: not lipped). */
interface DovetailCornerPlan {
  N: number; s: number; p: number; tails: 0 | 1; outside: CutFrom; lap: number | null; lip: number | null;
  /** The pins' `lipEdges`, part-local on the pin part's WORLD board (null: none); `where` the success note's words (null:
   *  not lipped). */
  lipEdges: LipEdges | null; where: string | null;
  /** An uneven corner (uneven corners spec §3.3): the side that is Hi (null: an even corner) and its plain margins,
   *  part-local on Hi's WORLD board (`unevenMargins`: each key only when more than 1e-9). */
  hi: 0 | 1 | null; margins: Margins;
}
type Margins = { plainMin?: number; plainMax?: number };
/** Margins read through a Shape's own board's `j` flip (uneven corners spec §3.3, inv 44): the KEYS swap, an absent one
 *  staying absent. */
const flipMargins = (m: Margins, j: boolean): Margins => (j
  ? { ...(m.plainMax !== undefined ? { plainMin: m.plainMax } : {}), ...(m.plainMin !== undefined ? { plainMax: m.plainMin } : {}) }
  : m);
type LipEdges = NonNullable<Dovetail['lipEdges']>;
const flipEdges = (e: LipEdges): LipEdges => (e === 'min' ? 'max' : e === 'max' ? 'min' : 'both');

/** Part-local J lips (`{ min, max }` on `b`'s dimension along world axis `J`) as WORLD amounts `[below, above]`, through
 *  `endFacing` (inv 44: never a branch on `rotation`): the ONE crossing every J-lip reader shares. */
function worldJLips(b: Board, J: number, lips: { min: number; max: number }): [number, number] {
  return endFacing(b, J, -1) === 'min' ? [lips.min, lips.max] : [lips.max, lips.min];
}
/** The part-local J lips that edges `e` with lip `L` describe (`dovetailJLips`' rule); none for null. */
const edgeLips = (e: LipEdges | null, L: number) => ({
  min: e === 'min' || e === 'both' ? L : 0, max: e === 'max' || e === 'both' ? L : 0,
});

/** `b`'s STORED J lips on world axis `J` as `[below, above]` (`dovetailJLips`, through `worldJLips`); `[0, 0]` when it has
 *  none, or when its J-lipped entry's joint line is not the dimension along `J`. */
function storedJLipsOf(b: Board, J: number): [number, number] {
  const src = dovetailsOf(b).find(carriesJLips);
  if (!src || axisDimensions(b)[J] !== jointLineOf(src.dim)) return [0, 0];
  return worldJLips(b, J, dovetailJLips(b));
}

/** The first feature a part may not carry with dovetails (spec §3.6; joints on featured parts spec §4.1: angle cuts,
 *  curves, profiles and bands are judged clear of the joint by the planner's `notClear` instead), in the copy's order, or
 *  null: a lean, a round tenon, a rectangular tenon, mortises (apron tenons spec §6: an end move would leave them behind),
 *  miter slots (splined miters C15, likewise), miter keys (keyed miters §9, likewise), then box joints (any recognised finger set). */
function featureOf(b: Board): DovetailFeature | null {
  if (leans(b)) return 'lean';
  if (hasTenons(b)) return 'round tenon';
  if (hasRectTenons(b)) return 'tenon';
  if (hasMortises(b)) return 'mortises';
  if (hasMiterSlots(b)) return 'miter slots'; // splined miters C15: an end move would leave them behind, as mortises
  if (hasMiterKeys(b)) return 'miter keys'; // keyed miters §9 (C15 there): an end move would leave the kerfs behind, as slots
  return null;
}

const flipEnd = (e: CutFrom): CutFrom => (e === 'min' ? 'max' : 'min');

const DOVETAIL_COPY: CornerCopy<DovetailFeature> = {
  noCorner: DOVETAIL_NO_CORNER, mirrored: dovetailMirrored, containers: dovetailContainers, heights: dovetailHeights,
  twoCorners: dovetailTwoCorners, threeWay: dovetailThreeWay, plainStock: dovetailPlainStock, cutInTheWay: dovetailCutInTheWay,
  holeInTheWay: dovetailHoleInTheWay, featureInTheWay: dovetailFeatureInTheWay, linkedMate: dovetailLinkedMate, linkedDisagree: dovetailLinkedDisagree,
  linkSplit: dovetailLinkSplit, ignored: dovetailIgnored, length: dovetailLengthLine, height: dovetailHeightLine, lipsDisagree: dovetailLipsDisagree,
  staggered: dovetailStaggered, plain: dovetailPlainLine, moveOut: MOVE_OUT_COPY,
};

/** What the corner's ORIGINAL parts (`CornerEnd.part`; the planner's working clones lose their old dovetails to `removeAt`)
 *  already carry at its two ends: each end's stored dovetail, whether the corner is a re-plan (both ends dovetailed, one
 *  tails and one pins: spec G3) and, on a re-plan, the side holding the tails now. */
function storedCorner({ ends }: Corner) {
  const old = ends.map((e) => dovetailAt(e.part, axisDimensions(e.part)[e.k] as Dovetail['dim'], endFacing(e.part, e.k, e.side)));
  const replan = old[0] !== undefined && old[1] !== undefined && old[0].role !== old[1].role;
  const current: 0 | 1 | null = replan ? (old[0]!.role === 'tails' ? 0 : 1) : null;
  return { old, current };
}

/**
 * A corner's style (dovetails spec §3.3, G3; half-blind spec §3.2, §4, §8; lipped fronts spec §3.1, §4): the ONE answer the
 * kind's `inset`, `outset`, `agree` and `planCorner` all read. Pure on the corner's ORIGINAL parts, so every call gives the
 * same result.
 * - `tails`: on a re-plan the current tails side, else the part whose run axis ranks first (`RUN_RANK`: Z, X, Y); Swap
 *   flips it.
 * - FIRST, for every Joint: a re-plan whose stored PINS entry has a lip, and whose new tails side is that part (Swap),
 *   refuses with the Swap sentence naming it (lipped fronts spec §4: converting first returns its ends to the box).
 * - Then, on an uneven corner (`c.uneven`; uneven corners spec §3.4, §3.5), before the kind branch: a pin part with STORED
 *   J lips refuses whatever the Joint (the stored-lips sentence; first, so the next sentence's "Through first" never leads
 *   to it); then a half-blind or lipped corner whose TAILS part is Hi refuses (the tails-taller sentence; its stored-lipped
 *   form on a re-plan whose stored pins entry has a lip, where Swap itself refuses). Last, after the edges are decided, new or kept `lipEdges` refuse (the lips-on-taller sentence).
 *   So no uneven corner reaches the J move (`jMoveOf` is null there) or the J-lipped `narrow` trial.
 * - The kind: `through`, `half-blind` and `lipped` as asked; `keep` (the default) keeps a re-plan's stored kind, which the
 *   PINS entry decides (a `lap` with a `lip`: lipped; a `lap` alone: half-blind; it shapes the geometry, spec §8), and a new
 *   corner is through.
 * - `lap` (null on a through corner; a lipped corner always has one): a typed one as typed; else a re-plan whose pins end
 *   is unchanged (no Swap) keeps the stored pins `lap`; else `autoLap` of the pin part's thickness. A lap not strictly
 *   inside the pin part's thickness (to 1e-9, as the `lap` fault) refuses with the lap sentence naming the pin part.
 * - `lip` (null unless lipped): after the lap's refusals, a typed one (not more than 1e-9, or NaN: the lip parse
 *   sentence) as typed; else a re-plan whose pins end is unchanged keeps the stored pins `lip`; else `autoLip`.
 * - `lipEdges` (null unless lipped; part-local on P's J; lipped fronts spec §3.5): `keep` keeps the stored pins entry's;
 *   `lipped` reads `opts.lipEdges` (absent: `ABSENT_LIP_EDGES`): `ends` none, `all` both, `ends-top` P's face at world +Y,
 *   which refuses with the top sentence naming P when the joint line is not world Y.
 */
export function dovetailCornerStyle(
  c: Corner, doc: SloydDocument, opts: DovetailOptions, nameOf: (b: Board) => string,
): CornerStyle | string {
  const { ends } = c;
  const { old, current } = storedCorner(c);
  const ranked: 0 | 1 = current ?? (RUN_RANK[ends[0].k]! < RUN_RANK[ends[1].k]! ? 0 : 1);
  const tails: 0 | 1 = opts.swap ? (ranked === 0 ? 1 : 0) : ranked;
  const pins: 0 | 1 = tails === 0 ? 1 : 0;
  const storedPins = current === null ? undefined : old[current === 0 ? 1 : 0]!;
  const storedLap = storedPins?.lap;
  const storedLip = storedPins === undefined ? 0 : lipOf(storedPins);
  // The Swap refusal, before the kind branch (every Joint): the lipped part would take the tails.
  if (current !== null && storedLip > 0 && tails !== current) return dovetailSwapLip(nameOf(ends[tails].part));
  const joint = opts.joint ?? 'keep';
  const lipped = joint === 'lipped' || (joint === 'keep' && storedLip > 0);
  const halfBlind = lipped || joint === 'half-blind' || (joint === 'keep' && storedLap !== undefined);
  const P = ends[pins].part;
  // Uneven corners (spec §3.4, §3.5), before the kind branch: a pin part with STORED J lips, whatever the Joint (every Joint
  // would give step 4b a move that cuts its overhang off; FIRST, so the tails-taller advice "Through first" is never a dead
  // end, controller ruling on Task 4), then a taller TAILS part on a half-blind or lipped corner (its plain wood would stop
  // `lap` short of the corner; on a STORED lipped corner Swap itself refuses, so through first).
  if (c.uneven !== undefined) {
    const [T, Pn] = [nameOf(ends[tails].part), nameOf(P)];
    const [sb, sa] = storedJLipsOf(P, c.J);
    if (sb !== 0 || sa !== 0) return dovetailStoredLipsUneven(Pn, T);
    if (halfBlind && c.uneven.hi === tails) return storedLip > 0 ? dovetailTailsTallerLipped(T, Pn) : dovetailTailsTaller(T, Pn);
  }
  if (!halfBlind) return { tails, lap: null, lip: null, lipEdges: null };
  const unchanged = current !== null && current === tails;
  const typed = opts.lap ?? null;
  const lap = typed !== null ? typed : unchanged && storedLap !== undefined ? storedLap : autoLap(P.thickness, doc.units);
  if (!(lap > EPS)) return DOVETAIL_LAP_PARSE;
  if (!(lap < P.thickness - EPS)) return dovetailTooThin(nameOf(P), lap, doc.units);
  if (!lipped) return { tails, lap, lip: null, lipEdges: null };
  const typedLip = opts.lip ?? null;
  if (typedLip !== null && !(typedLip > EPS)) return DOVETAIL_LIP_PARSE;
  const lip = typedLip !== null ? typedLip : unchanged && storedLip > 0 ? storedLip : autoLip(doc.units);
  // The edges: `keep` keeps the stored pins entry's (a lipped `keep` is always a re-plan with its pins end unchanged: the
  // Swap refusal above); `lipped` reads the choice. `ends-top` names P's face at world +Y, through `endFacing`.
  const want = opts.lipEdges ?? ABSENT_LIP_EDGES;
  if (joint !== 'keep' && want !== 'ends' && want !== 'all' && c.J !== 1) return dovetailTopNotUp(nameOf(P));
  const lipEdges: LipEdges | null = joint === 'keep' ? storedPins?.lipEdges ?? null
    : want === 'ends' ? null : want === 'all' ? 'both' : endFacing(P, 1, 1);
  // Lips on the top or bottom of a taller pin part (uneven corners spec §3.5): step 4b would trim its overhang.
  if (c.uneven !== undefined && lipEdges !== null) return dovetailLipsOnTaller(nameOf(P), nameOf(ends[tails].part));
  return { tails, lap, lip, lipEdges };
}

/** The ONE corner answer (`dovetailCornerStyle`). */
interface CornerStyle { tails: 0 | 1; lap: number | null; lip: number | null; lipEdges: LipEdges | null }

/** The pins' `outside` face (spec §3.3), part-local on the pin part's WORLD board: the pin part's thickness axis is the tail
 *  part's run axis (`reach`), and the tails end faces `T.side` and lands on the pin part's face there. The ONE derivation:
 *  `planCorner` stores it, the kind's `slab` puts the show-face slab on it (joints on featured parts spec §3.2). */
function pinsOutside(c: Corner, tails: 0 | 1): CutFrom {
  const T = c.ends[tails];
  return endFacing(c.ends[tails === 0 ? 1 : 0].part, T.k, T.side);
}

/** The J move of a corner's pin part (lipped fronts spec §3.5, the kind's `jLips`): its world `[below, above]` lips from the
 *  style's edges and lip, whenever the part has stored J lips or gets new ones (stored but none new: `[0, 0]`, its J faces
 *  return to the tail part's); else null. */
function jMoveOf(c: Corner, style: CornerStyle): { side: 0 | 1; below: number; above: number } | null {
  const side: 0 | 1 = style.tails === 0 ? 1 : 0;
  const P = c.ends[side].part;
  const [sb, sa] = storedJLipsOf(P, c.J);
  if (style.lipEdges === null && sb === 0 && sa === 0) return null;
  const [below, above] = worldJLips(P, c.J, edgeLips(style.lipEdges, style.lip ?? 0));
  return { side, below, above };
}

/**
 * The agreement refusals (lipped fronts spec §4, §3.5), over every corner of the action, before any end moves, per part (in
 * corner order) over the dovetails it would carry: each corner's end with its style (a pins end with the style's lip, lap
 * and edges), and each STORED entry at an end in NO corner of the action (it is kept as it is).
 * - Disagree: when one of the part's planned entries is lipped pins, its lipped pins entries must share one `lip`, `lap`
 *   and `lipEdges`; else the disagree sentence naming the part.
 * - Mixing (spec §3.5): a part that would carry J lips (a lipped pins entry with edges) may carry no dovetail but lipped pins
 *   on that entry's `dim`; else the mixing sentence naming the part (the planner-side twin of the `lip` fault's alien
 *   clause, so the planner never stores it).
 * A styling refusal is not this function's: `inset` returned it first.
 */
function lipsAgree(corners: readonly Corner[], doc: SloydDocument, opts: DovetailOptions, nameOf: (b: Board) => string): string | null {
  interface Entry { dim: Dovetail['dim']; pins: boolean; lip: number | null; lap: number | null; edges: LipEdges | null; face: CutFrom | null; planned: boolean }
  const parts = new Map<string, { part: Board; ends: Set<string>; entries: Entry[] }>();
  const at = (b: Board) => {
    let r = parts.get(b.id);
    if (!r) parts.set(b.id, (r = { part: b, ends: new Set(), entries: [] }));
    return r;
  };
  for (const c of corners) {
    const style = dovetailCornerStyle(c, doc, opts, nameOf);
    if (typeof style === 'string') return null;
    c.ends.forEach((e, side) => {
      const dim = axisDimensions(e.part)[e.k] as Dovetail['dim'];
      const r = at(e.part);
      r.ends.add(`${dim}:${endFacing(e.part, e.k, e.side)}`);
      const pins = side !== style.tails;
      r.entries.push({ dim, pins, lip: style.lip, lap: style.lap, edges: pins ? style.lipEdges : null, face: pins ? pinsOutside(c, style.tails) : null, planned: true });
    });
  }
  for (const { part, ends, entries } of parts.values()) {
    const kept: Entry[] = dovetailsOf(part).filter((d) => !ends.has(`${d.dim}:${d.end}`)).map((d) => {
      const lipped = lipOf(d) > 0;
      return { dim: d.dim, pins: d.role === 'pins', lip: lipped ? d.lip! : null, lap: d.lap ?? null, edges: lipped ? d.lipEdges ?? null : null, face: d.role === 'pins' ? faceOf(d) : null, planned: false };
    });
    const all = [...entries, ...kept];
    const lipped = all.filter((x) => x.pins && x.lip !== null);
    if (lipped.some((x) => x.planned)) {
      const [f] = lipped;
      if (lipped.some((x) => x.lip !== f!.lip || x.lap !== f!.lap || x.edges !== f!.edges)) return dovetailLipsDisagree(nameOf(part));
      // ... and lap ONE face of it (code review R11, F3): a Z-shaped front's corners lap opposite faces.
      if (lipped.some((x) => x.face !== f!.face)) return dovetailLipsFacing(nameOf(part));
    }
    const jl = lipped.find((x) => x.edges !== null);
    if (jl && all.some((x) => !(x.pins && x.lip !== null && x.dim === jl.dim))) return dovetailLipMixing(nameOf(part));
  }
  return null;
}

/** Dovetails as a corner joint kind (`JointKind`), for the typed slope, count, Swap, Joint and lap. */
function dovetailKind(opts: DovetailOptions): JointKind<DovetailCornerPlan, DovetailFeature> {
  return {
    copy: DOVETAIL_COPY,
    featureOf,
    storedZones: dovetailNotedZones,
    // Butt biscuits spec §12 C10, narrowed by fu 857: a face slot refuses here only at the end it lies ON. One set out from either
    // end keeps its world place through the end move (`resizeEnd` rebases it), and one the joint would cut is refused on the trial
    // parts (`faceSlotJointRefusal`), so a carcase side biscuited on its broad face can be jointed at either end.
    // Mixed corner joints (fu 503): box joints may sit at the OTHER end of the jointed dimension (R1: never at this end). Asked for
    // a run end (step 4) every finger set is on this dimension (R2 has run), so a set on ANOTHER dimension means this is a J face a
    // lipped corner moves (step 4b), which would carry the set's corner off (R3).
    endRefusal: (b, d, end, name) => faceSlotEndRefusal('dovetails')(b, d, end, name)
      ?? (fingerSetAt(b, d, end) ? dovetailOnBoxEnd(name, d, end) : null)
      ?? (fingerSets(b).some((s) => s.dim !== d) ? dovetailLipsBesideBox(name) : null),
    jointedDims: (b) => dovetailsOf(b).map((x) => x.dim),
    // The move-out's D4.3 (fu 503, review finding 1): a moved part's box joints move with it.
    crossJoints: (b) => ({ word: 'box joints', ends: fingerSets(b).map((s) => ({ dim: s.dim, end: s.end })) }),
    // R2: box joints stored on another dimension would make a three-way corner.
    crossDimRefusal: (b, d, name) => (fingerSets(b).some((s) => s.dim !== d) ? dovetailBoxTwoEdges(name) : null),
    /** The existing dovetail at this end goes (a re-plan re-lays it in place); a part left with none has no key. */
    removeAt(b, d, end) {
      const all = dovetailsOf(b);
      const rest = all.filter((x) => !(x.dim === d && x.end === end));
      if (rest.length === all.length) return;
      if (rest.length === 0) delete b.dovetails;
      else b.dovetails = rest;
    },
    /**
     * The tails side and lap (`dovetailCornerStyle`, the ONE answer `inset` also read: a re-plan's current tails part, else
     * `RUN_RANK`, then Swap), the count and the pins' outside face (spec §3.2, §3.3, G3). The re-plan rule reads the corner's
     * ORIGINAL parts (`CornerEnd.part`; the working clones have lost their old dovetails to `removeAt`). The count: a typed
     * one (refused when it faults); else the kept count on a re-plan, or Auto (`autoTailCount`, at most DOVETAIL_COUNT_MAX)
     * on a new corner, lowered by one while `narrow` holds on either part (the pins judged with the lap); one tail still
     * faulting refuses. The pin width: the kept one on a re-plan, else `pinWidth(doc.units)`. On an uneven corner (uneven
     * corners spec §3.4) Auto reads the SHARED span's length (so the order of selection cannot change it), Hi's trial carries
     * its planned margins, and the plan carries them for `addAt`.
     */
    planCorner(c, ops, doc, nameOf) {
      const { ends, J } = c;
      const [ea, eb] = ends;
      const s = opts.slope;
      // The tails side and the lap: the ONE answer `inset` read before the ends moved (a lap refusal never reaches here).
      const style = dovetailCornerStyle(c, doc, opts, nameOf);
      if (typeof style === 'string') return style;
      const { tails, lap, lip, lipEdges } = style;
      // The J move (lipped fronts spec §3.5): the pins trial below is judged at its planned J size, on its own entry alone
      // (its J span is then its own lips', the shared span), and the note's words read the world sides it lips.
      const jm = jMoveOf(c, style);
      const { old, current } = storedCorner(c);
      const replan = current !== null;
      // The pin width (G3: change only what is asked; final review, 2026-10-27): a re-plan keeps the current tails end's
      // stored pin, as it keeps the count, so a units switch alone never changes a joint; a new corner takes the units'.
      const p = replan ? old[current]!.pin : pinWidth(doc.units);
      const outside = pinsOutside(c, tails);
      // Uneven corners spec §3.3: Hi's part-local margins, on its world board (a moved clone turns as its original).
      const hi = c.uneven?.hi ?? null;
      const margins: Margins = c.uneven === undefined ? {} : unevenMargins(ends[c.uneven.hi]!.part, J, c.uneven);
      // `narrow` judged by the ONE decider on each part as planned (its run size after this end's move); the pins trial
      // carries the lap, so a half-blind pin part is judged on its true extent, `thickness − lap` (half-blind spec §3.2).
      const narrow = (N: number) => ends.some((e, i) => {
        const op = ops[i]!;
        const role = i === tails ? 'tails' : 'pins';
        const d: Dovetail = {
          id: '', dim: op.d as Dovetail['dim'], end: op.end, role, count: N, slope: s, pin: p, depth: op.depth,
          ...(role === 'pins' && lap !== null ? { lap } : {}), ...(role === 'pins' && lip !== null ? { lip } : {}),
          ...(i === hi ? margins : {}),
        };
        if (role === 'pins' && jm !== null) {
          const [t0, t1] = [ends[tails]!.part.position[J]!, ends[tails]!.part.position[J]! + boardExtents(ends[tails]!.part)[J]!];
          const jd = axisDimensions(e.part)[J]!;
          const trial: Dovetail = { ...d, ...(lipEdges === null ? {} : { lipEdges }) };
          return dovetailFaults({ ...e.part, [op.d]: op.size, [jd]: t1 - t0 + jm.below + jm.above, dovetails: [trial] }, trial).includes('narrow');
        }
        return dovetailFaults({ ...e.part, [op.d]: op.size }, d).includes('narrow');
      });
      const refuse = (N: number) => dovetailTooNarrow(nameOf(ea.part), nameOf(eb.part), N, s);
      let N: number;
      if (opts.count !== null) {
        N = opts.count;
        if (narrow(N)) return refuse(N);
      } else {
        // The kept count is the current tails end's; a stored count that is not a whole number (a kept fault) is not kept.
        const kept = replan ? old[current]!.count : NaN;
        // Auto starts at most at DOVETAIL_COUNT_MAX (load drops more); a kept count is a loaded one, already within it.
        // Auto reads the joint's height: on an uneven corner the SHARED span's length (uneven corners spec §3.4), else
        // `ea.part`'s J extent less its STORED J lips (Ruling B; exact `− 0` without them). The shared span's length is
        // the SHORTER part's (Lo's) stored J size less its stored J lips, never the world span's subtraction (an ulp off at
        // most heights, which can flip the count at a boundary and split identical drawers' rows: `Uneven`'s doc).
        const lenPart = c.uneven !== undefined ? c.ends[c.uneven.hi === 0 ? 1 : 0].part : ea.part;
        const [sb, sa] = storedJLipsOf(lenPart, J);
        const H = boardExtents(lenPart)[J]! - sb - sa;
        N = Number.isInteger(kept) && kept >= 1 ? kept : Math.min(DOVETAIL_COUNT_MAX, autoTailCount(H, doc.units));
        while (N > 1 && narrow(N)) N -= 1;
        if (narrow(N)) return refuse(N);
      }
      const where = lip === null ? null : lipWhere((jm?.below ?? 0) > 0, (jm?.above ?? 0) > 0, J === 1);
      return { N, s, p, tails, outside, lap, lip, lipEdges, where, hi, margins };
    },
    /** The side's dovetail at `end`, its id minted here, `op.depth` deep (tails: the pin part's thickness, less the lap on
     *  a half-blind corner, the inset; pins: the tail part's thickness); pins with `outside` (through the Shape's own
     *  board's `thickness` flip). A half-blind corner writes `lap` on BOTH entries; a through one writes no `lap` key. A
     *  lipped corner also writes `lip` on BOTH entries, after `lap`; any other writes no `lip` key. The pins entry of a corner
     *  with lips on the edges writes `lipEdges` after `lip` (Shape-local: `min` ↔ `max` under the `j` flip); any other none.
     *  Hi's entry on an uneven corner writes its margins last (uneven corners spec §3.3; Shape-local: the keys swap under the
     *  `j` flip); Lo's and an even corner's, none. */
    addAt(b, op, end, plan, side, flips) {
      const base = { id: nextId(), dim: op.d as Dovetail['dim'], end, count: plan.N, slope: plan.s, pin: plan.p, depth: op.depth };
      const lap = { ...(plan.lap === null ? {} : { lap: plan.lap }), ...(plan.lip === null ? {} : { lip: plan.lip }) };
      const d: Dovetail = side === plan.tails
        ? { ...base, role: 'tails', ...lap }
        : {
          ...base, role: 'pins', outside: flips.thickness ? flipEnd(plan.outside) : plan.outside, ...lap,
          ...(plan.lipEdges === null ? {} : { lipEdges: flips.j ? flipEdges(plan.lipEdges) : plan.lipEdges }),
        };
      if (side === plan.hi) Object.assign(d, flipMargins(plan.margins, flips.j));
      b.dovetails = [...dovetailsOf(b), d].sort(byDovetailEnd);
    },
    /** The role, count, slope, pin width, the pins' outside face, Shape-local (null for tails), the lap (null: through),
     *  the lip (null: not lipped; both flip under nothing) and the pins' `lipEdges`, Shape-local (null: none, and for tails);
     *  the generic part adds the run dimension, the Shape-local end, the depth, the op's lip, the final sizes and the plain
     *  margins (uneven corners spec §3.3: compared at 1e-9 there, as the sizes, Task 3 fix round 1). */
    signature(plan, side, flips) {
      const outside = side === plan.tails ? null : flips.thickness ? flipEnd(plan.outside) : plan.outside;
      const edges = side === plan.tails || plan.lipEdges === null ? null : flips.j ? flipEdges(plan.lipEdges) : plan.lipEdges;
      return [side === plan.tails ? 'tails' : 'pins', plan.N, plan.s, plan.p, outside, plan.lap ?? null, plan.lip ?? null, edges];
    },
    /** The tails end of a half-blind corner stops `lap` short of the pin part's outside face, at the lap plane (half-blind
     *  spec §3.1); the pins end and a through corner's ends, 0. A lap that does not fit the pin part refuses here, before
     *  any end moves. */
    inset(c, side, doc, nameOf) {
      const style = dovetailCornerStyle(c, doc, opts, nameOf);
      if (typeof style === 'string') return style;
      return side === style.tails && style.lap !== null ? style.lap : 0;
    },
    /** The pins end of a lipped corner runs `lip` past the tail part's outside face (lipped fronts spec §3.1); every other
     *  end, 0. From the same style `inset` read, so the two never disagree. */
    outset(c, side, doc, nameOf) {
      const style = dovetailCornerStyle(c, doc, opts, nameOf);
      if (typeof style === 'string') return style;
      return side !== style.tails && style.lip !== null ? style.lip : 0;
    },
    /** The STORED lip at `b`'s world end along `k` facing `side`: a lipped pins entry's `lip` (`lipOf`), else 0. */
    storedLip(b, k, side) {
      const d = dovetailAt(b, axisDimensions(b)[k] as Dovetail['dim'], endFacing(b, k, side));
      return d === undefined ? 0 : lipOf(d);
    },
    agree(corners, doc, nameOf) {
      return lipsAgree(corners, doc, opts, nameOf);
    },
    /** `b`'s STORED J lips as world `[below, above]` on `J` (`storedJLipsOf`). */
    storedJLips(b, J) {
      return storedJLipsOf(b, J);
    },
    /** The pin part's J move from the style (`jMoveOf`); a styling refusal (`inset` returned it first). */
    jLips(c, doc, nameOf) {
      const style = dovetailCornerStyle(c, doc, opts, nameOf);
      return typeof style === 'string' ? style : jMoveOf(c, style);
    },
    /** Uneven corners (uneven corners spec §3.1, §3.4): the joint over the shared span, Hi's wood past it plain. */
    unevenCorners: true,
    /** The pins end of a half-blind or lipped corner leaves its `lap` solid behind the outside face (joints on featured
     *  parts spec §3.2): the style's lap on `pinsOutside`, from the same style `inset` read; a tails end, a through corner
     *  or a styling refusal (`inset` returned it first), none. */
    slab(c, side, doc, nameOf) {
      const style = dovetailCornerStyle(c, doc, opts, nameOf);
      if (typeof style === 'string' || side === style.tails || style.lap === null) return null;
      return { lap: style.lap, outside: pinsOutside(c, style.tails) };
    },
    /** Re-plan past a thinned part (fu 982 (a) D1): the misfit decider's own retry, `restoredCorner`, never proximity. Its
     *  candidate tests read this kind's stored lips, as `dovetailMisfits`' own kind does. */
    restored(a, b) {
      return restoredCorner(a, b, this);
    },
  };
}

/** One part's dovetail whose stored `depth` no longer matches its partner's thickness (fu 514). `wanted` is what a re-plan
 *  would write today; `lap` is the pins entry's lap when this is a TAILS end of a half-blind or lipped corner, else null.
 *  `pastPartner`: the corner was found only with the partner RESTORED to the thickness this end was cut for (the end now runs
 *  past the thinned partner's far face, so neither the ordinary pairing nor the planner finds the corner). */
export interface DovetailMisfit {
  part: string; dovetail: string; partner: string; stored: number; wanted: number; lap: number | null; pastPartner: boolean;
}

/** The thickness `d`'s partner had when `d` was cut: a pins end reaches the tails part's thickness (`depth`); a tails end the
 *  pins part's, less its lap (`depth + lap`). The tails entry's OWN `lap` is read (the schema records the corner's lap on both
 *  entries, and this is needed before the partner end is found); the acceptance test re-derives it with the found pins
 *  entry's lap, so two disagreeing records never pair. */
const cutForThickness = (d: Dovetail, pinsLap: number | undefined): number => (d.role === 'tails' ? d.depth + (pinsLap ?? 0) : d.depth);

/** The stored dovetails at a corner's two ends, in end order (`undefined` where an end carries none). */
const cornerDovetails = (c: Corner): [Dovetail | undefined, Dovetail | undefined] => c.ends.map((e) => {
  const dim = axisDimensions(e.part)[e.k]!;
  const end = endFacing(e.part, e.k, e.side);
  return dovetailsOf(e.part).find((x) => x.dim === dim && x.end === end);
}) as [Dovetail | undefined, Dovetail | undefined];

/** A stored tails/pins pair at the corner's ends (opposite roles), else null. */
function storedPair(c: Corner): [Dovetail, Dovetail] | null {
  const [d0, d1] = cornerDovetails(c);
  return d0 && d1 && d0.role !== d1.role ? [d0, d1] : null;
}

/**
 * The retry pairing (fu 514, final review C1, the controller's ruling): `updateBoard` keeps a part's min corner, so thinning
 * the part at the MAX position of a corner pulls its far face in and its partner's end now runs past the slab; `reach`
 * (and so `cornerCandidate`, and the planner) finds nothing. For each stored dovetail `d` of one part, the other part's
 * twin is RESTORED to the thickness it had when `d` was cut (`cutForThickness`; `restoredToward`: keeping its face toward the other part, the world min or max face as the placement
 * puts it, fu 982 (b)),
 * and the pairing re-run. A twin corner is accepted only when its ends carry a stored tails/pins pair AND the restored part's
 * partner's dovetail at the found end is one cut for EXACTLY the restored thickness (to `EPS`, with the found pins entry's
 * lap): the end really was cut against that thickness, so the retry never invents a corner. The first accepted twin wins
 * (one corner per pair). The returned corner's restored end holds the TWIN board: callers map ids back to the real parts.
 */
function restoredCorner<P, F extends string>(a: Board, b: Board, kind: JointKind<P, F>): Corner | null {
  for (const [keep, grow] of [[a, b], [b, a]] as const) {
    const tried = new Set<number>();
    for (const d of dovetailsOf(keep)) {
      const t = cutForThickness(d, d.lap);
      if (tried.has(t) || Math.abs(t - grow.thickness) <= EPS) continue;
      tried.add(t);
      const twin = restoredToward(grow, t, keep);
      const c = keep === a ? cornerCandidate(a, twin, kind) : cornerCandidate(twin, b, kind);
      if (!c) continue;
      const pair = storedPair(c);
      if (!pair) continue;
      const kept = pair[keep === a ? 0 : 1];
      const pins = pair[0].role === 'pins' ? pair[0] : pair[1];
      if (Math.abs(cutForThickness(kept, pins.lap) - t) > EPS) continue;
      return c;
    }
  }
  return null;
}

/** Drop every corner holding an end two corners hold ambiguously (`touchingNeighbours` returns such an end; the planner
 *  refuses it, the decider just pairs neither), until none is left. */
function withoutTouchingNeighbours(corners: readonly Corner[]): Corner[] {
  let left = [...corners];
  for (;;) {
    const kept = touchingNeighbours(left);
    if (Array.isArray(kept)) return kept;
    const same = (e: CornerEnd) => e.part.id === kept.part.id && e.k === kept.k && e.side === kept.side;
    left = left.filter((c) => !c.ends.some(same));
  }
}

/**
 * THE dovetail misfit decider (inv 62, fu 514). `boards` are WORLD parts (`worldParts(doc)`, or a `FlatDocument`'s boards).
 * The oracle is the planner's own corner pairing (`cornerCandidate`), with a kind so a lipped corner pairs: `reach` reads
 * the kind's `storedLip` hook (a lipped front's pins run past the tails part), and without it a lipped corner pairs as
 * null. That hook is opts-free, so the placeholder options below never reach the answer. A pair of dovetailed parts the
 * pairing does not find (and whose thickness axes differ) is retried with either part RESTORED (`restoredCorner`; such a
 * misfit is `pastPartner`). A candidate whose ends do not both ENGAGE their partners (`engagedCorner`, fu 983: a neighbouring
 * assembly's part only touching an end face, whose restored twin could otherwise outvote the real corner) is dropped; the rest
 * then go through the planner's `touchingNeighbours` (fu 891): an end flush with
 * one partner's outside face only touches a neighbouring assembly's part, which is never its corner. A corner with a faulted
 * dovetail at either end (judged on the REAL parts), or whose two ends are not a stored tails/pins pair, is skipped (one
 * fault, one report). `wanted` is the REAL partner's thickness (never a restored twin's), less the stored PINS lap on the
 * tails end, as `planCorners` insets. Order: pairs in board order, then the corner's ends.
 */
export function dovetailMisfits(boards: readonly Board[]): DovetailMisfit[] {
  const out: DovetailMisfit[] = [];
  for (const { pair, parts, restored } of storedCorners(boards)) {
    if (dovetailFaults(parts[0]!, pair[0]).length > 0 || dovetailFaults(parts[1]!, pair[1]).length > 0) continue;
    const pins = pair[0].role === 'pins' ? pair[0] : pair[1];
    for (let n = 0; n < 2; n++) {
      const d = pair[n]!, partner = parts[1 - n]!;
      const tails = d.role === 'tails';
      const wanted = tails ? partner.thickness - (pins.lap ?? 0) : partner.thickness;
      if (Math.abs(d.depth - wanted) > EPS) {
        out.push({
          part: parts[n]!.id, dovetail: d.id, partner: partner.id, stored: d.depth, wanted, lap: tails ? pins.lap ?? null : null,
          pastPartner: restored,
        });
      }
    }
  }
  return out;
}

/**
 * THE stored dovetail corners among WORLD parts `boards` (fu 504; lifted out of `dovetailMisfits`, which reads them unchanged): the
 * planner's own pairing (`cornerCandidate` with the dovetail kind, so a lipped corner pairs), the restored retry (`restoredCorner`,
 * `restored` true), engaged ends only (`engagedCorner`, fu 983), an end two corners hold ambiguously dropped
 * (`withoutTouchingNeighbours`, fu 891: never a neighbouring assembly's part), and a stored tails/pins pair at both ends
 * (`storedPair`). `parts` are the REAL parts (a restored end's twin mapped back). Faults are NOT filtered: the misfit decider skips
 * a faulted corner (one fault, one report), Remove follows one (`dovetailPartners`).
 */
export function storedCorners(boards: readonly Board[]): { pair: [Dovetail, Dovetail]; parts: [Board, Board]; restored: boolean }[] {
  const dovetailed = boards.filter((b) => dovetailsOf(b).length > 0);
  if (dovetailed.length < 2) return [];
  const kind = dovetailKind({ slope: 8, count: null, swap: false, joint: 'keep' });
  const real = new Map(dovetailed.map((b) => [b.id, b]));
  const corners: Corner[] = [];
  const restored = new Set<Corner>();
  for (let i = 0; i < dovetailed.length; i++) {
    for (let j = i + 1; j < dovetailed.length; j++) {
      const [a, b] = [dovetailed[i]!, dovetailed[j]!];
      const c = cornerCandidate(a, b, kind);
      if (c) { corners.push(c); continue; }
      if (axisDimensions(a).indexOf('thickness') === axisDimensions(b).indexOf('thickness')) continue;
      const r = restoredCorner(a, b, kind);
      if (r) { corners.push(r); restored.add(r); }
    }
  }
  const out: { pair: [Dovetail, Dovetail]; parts: [Board, Board]; restored: boolean }[] = [];
  for (const c of withoutTouchingNeighbours(corners.filter(engagedCorner))) {
    const pair = storedPair(c);
    if (!pair) continue;
    out.push({ pair, parts: [real.get(c.ends[0].part.id)!, real.get(c.ends[1].part.id)!], restored: restored.has(c) });
  }
  return out;
}

/**
 * The stored dovetails Remove takes off with `dovetail` (fu 504: the joint, not one end): its corner partner's, followed to a
 * fixed point, because a Shape's or definition's dovetails are SHARED (inv 45, 46): a linked side's pins removed are its twin's
 * too, whose own partner would be left over a plain end. Ids only (a stored dovetail's id is unique in the document, inv 33, and
 * every world user of one storage reads the same ids). Paired by `storedCorners` on the parts AS THEY ARE (before any removal),
 * faulted or not; an end with no stored partner (an orphan, an ambiguous end) takes only itself, as before. Includes `dovetail`.
 */
export function dovetailPartners(boards: readonly Board[], dovetail: string): Set<string> {
  const partners = new Map<string, string[]>();
  const link = (x: string, y: string) => { const l = partners.get(x); if (l) l.push(y); else partners.set(x, [y]); };
  for (const { pair: [d0, d1] } of storedCorners(boards)) { link(d0.id, d1.id); link(d1.id, d0.id); }
  const out = new Set([dovetail]);
  const queue = [dovetail];
  for (let id = queue.pop(); id !== undefined; id = queue.pop()) {
    for (const p of partners.get(id) ?? []) if (!out.has(p)) { out.add(p); queue.push(p); }
  }
  return out;
}

/** A stored dovetail no part meets (fu 979): its partner was moved away or deleted. */
interface DovetailOrphan { part: string; dovetail: string }

/**
 * THE dovetail orphan decider (fu 979, orphaned joints spec D1; notes only, never a check kind, as the misfit decider). `boards`
 * are WORLD parts. A stored dovetail is orphaned when no other part meets its end (`meetsEnd`, the ONE meeting test: the
 * candidate corner with the dovetail kind, engaged, as they are or with one side restored: the other part to the thickness the end
 * was cut for, or this part to what the other's dovetails were cut for),
 * so an end the misfit decider reads, or drops as ambiguous or faulted, is never orphaned. A faulted dovetail (its fault note
 * says it builds nothing) and a leaning part are never reported. `of`: only that world part's (the panel). Order: board order,
 * then the part's stored order.
 */
export function dovetailOrphans(boards: readonly Board[], of?: string): DovetailOrphan[] {
  const kind = dovetailKind({ slope: 8, count: null, swap: false, joint: 'keep' });
  // What each part's stored dovetails were cut for (`meetsEnd` restores `x` to these, a thinned `x`'s own corner), read once.
  const cut = new Map<string, number[]>();
  const cutForOf = (y: Board): number[] => {
    let v = cut.get(y.id);
    if (v === undefined) cut.set(y.id, v = [...new Set(dovetailsOf(y).map((d) => cutForThickness(d, d.lap)))]);
    return v;
  };
  const out: DovetailOrphan[] = [];
  for (const x of boards) {
    if ((of !== undefined && x.id !== of) || leans(x)) continue;
    for (const d of dovetailsOf(x)) {
      if (dovetailFaults(x, d).length > 0) continue;
      if (!meetsEnd(x, d.dim, d.end, [cutForThickness(d, d.lap)], boards, cutForOf, kind)) out.push({ part: x.id, dovetail: d.id });
    }
  }
  return out;
}

/**
 * Dovetail the corners among the selected world parts `ids` (dovetails spec §3, §6, G3). Every refusal is decided before
 * any mutation, in this order:
 * 1. `slope` outside [4, 12] (the slope sentence), then a typed `count` not a whole number from 1 to DOVETAIL_COUNT_MAX
 *    (the count sentence; load drops more, so the planner never writes what a reload would lose).
 * 2.–4. and 6. The shared corner planner (`planCorners`, `cornerPlan.ts`): a part in a mirrored copy; the corners and their
 *    refusals (a candidate end with a stored lip judged `lip` back from its face); then (3a, the kind's `inset` and
 *    `outset`, before any end moves) per corner `dovetailCornerStyle`'s refusals: Swap on a lipped corner (the Swap
 *    sentence), on an uneven corner a pin part with stored J lips and a taller tails part on a half-blind or lipped corner
 *    (uneven corners spec §3.4, §3.5), a half-blind or lipped lap not strictly inside the pin part's thickness (the lap
 *    sentence naming the pin part), a typed lip not more than 0 (the lip parse sentence), lips on the edges of a taller pin
 *    part; then (3a, `agree`) a part whose lipped corners would
 *    disagree on lip or lap (the disagree sentence); per part end the plain-stock test
 *    (`featureOf`), the old dovetail at that end removed, the exact run-out (a half-blind tails end to the lap plane, a
 *    lipped pins end `lip` past the tail part's outside face) and the corner region (an outset end's: `depth + lip`);
 *    linked parts (the role, count, slope, pin, depth, Shape-local end, outside face, lap and lip compared)
 *    and the link post-condition.
 * 5. Per corner (the kind's `planCorner`): the tails side and lap (`dovetailCornerStyle`) and the count (the too-narrow
 *    sentence), then each end's dovetail.
 * 7. Any other fault of a new dovetail on a planned part (`depth`): the too-short sentence naming the part.
 * Selected ids that are not world parts are skipped.
 */
export function dovetailPlan(doc: SloydDocument, ids: readonly string[], opts: DovetailOptions): DovetailPlan | string {
  if (!(opts.slope >= 4 && opts.slope <= 12)) return DOVETAIL_SLOPE_RANGE;
  if (opts.count !== null && !(Number.isInteger(opts.count) && opts.count >= 1 && opts.count <= DOVETAIL_COUNT_MAX)) return DOVETAIL_COUNT_WHOLE;
  const planned = planCorners(doc, ids, dovetailKind(opts));
  if (typeof planned === 'string') return planned;
  const names = displayNames(doc);
  const byId = new Map(worldParts(doc).map((b) => [b.id, b]));
  const nameOf = (id: string) => names.get(id) ?? byId.get(id)!.name;
  // Authoring refuses ANY fault (spec §3.5). `narrow` is settled per corner by the count; what is left (`depth`: deeper than
  // the part, or meeting the part's other dovetail) is judged on each part as planned, NEW dovetails only (ids minted by
  // this plan), so a fault an untouched end already carries is kept, never a reason to refuse.
  for (const [id, after] of planned.parts) {
    const old = new Set(dovetailsOf(byId.get(id)!).map((d) => d.id));
    if (dovetailsOf(after).some((d) => !old.has(d.id) && dovetailFaults(after, d).length > 0)) return dovetailTooShort(nameOf(id));
  }
  // Fix round 1 ruling (butt biscuits C10): a face slot the planned joint cuts into, or any other face slot fault it ADDS, refuses.
  const faceSlotHit = faceSlotJointRefusal(byId, planned.parts, doc.bandTypes, nameOf, 'dovetails');
  if (faceSlotHit) return faceSlotHit;
  const parted = partedBoxCorner(doc, planned.parts, nameOf);
  if (parted) return parted;
  const corners = planned.corners.map(({ a, b, plan }) => ({
    a, b, tails: plan.tails === 0 ? a : b, N: plan.N, s: plan.s, lap: plan.lap, lip: plan.lip,
  }));
  const wheres = planned.corners.map(({ plan }) => plan.where);
  const notes = [
    ...dovetailedLines(
      corners.map((c, i) => ({ count: c.N, slope: c.s, lap: c.lap, ...(c.lip === null ? {} : { lip: c.lip, where: wheres[i]! }) })),
      corners.map((c) => [nameOf(c.a), nameOf(c.b)] as const), doc.units,
    ),
    dovetailTailsOn([...new Set(corners.map((c) => c.tails))].map(nameOf)),
    ...planned.moved, ...planned.plain, ...planned.lengths, ...planned.ignored,
  ];
  return { parts: planned.parts, corners, notes };
}

/** Mixed corner joints' post-condition (fu 503, spec §3): every box-joint corner that pairs before the plan (`fingerCorners`, named
 *  by its two parts' ids and ends) still pairs once it is written, else the sentence naming the first one lost. A document with
 *  no box-joint corner is not written twice (nothing to keep). R1–R3 are what keep them; this is the net for a path they miss. */
function partedBoxCorner(doc: SloydDocument, parts: ReadonlyMap<string, Board>, nameOf: (id: string) => string): string | null {
  const keys = (boards: readonly Board[]) => fingerCorners(boards).map((c) => ({
    key: c.ends.map((e) => `${boards[e.part]!.id}:${e.dim}-${e.end}`).sort().join('|'), ids: c.ends.map((e) => boards[e.part]!.id),
  }));
  const before = keys(worldParts(doc));
  if (before.length === 0) return null;
  const after = new Set(keys(worldParts(writeCorners(doc, parts as Map<string, Board>))).map((c) => c.key));
  const lost = before.find((c) => !after.has(c.key));
  return lost ? dovetailPartsBoxJoints(nameOf(lost.ids[0]!), nameOf(lost.ids[1]!)) : null;
}

/** Write a plan: `writeCorners` (`writeBackParts`, one `{ before, after }` per planned world part, with `keepWorld`), so
 *  every placement of a definition and every user of a Shape follows. */
export function applyDovetails(doc: SloydDocument, plan: DovetailPlan): SloydDocument {
  return writeCorners(doc, plan.parts);
}
