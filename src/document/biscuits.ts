import { offAxisWords } from './offAxisText';
import type { BiscuitSize, BiscuitSlot, CutFrom, Dimension, FlatDocument, HardwareType, MiterSlot, Region, SloydDocument } from './types';
import type { V3 } from './angleCuts';
import {
  allowanceFor, AUTO_IMPERIAL, AUTO_METRIC, autoStopNeed, biscuitJoints, ceilToGrid, confirmSlots, COUNT_MAX, cutStops, depthLimit, endAt, findCorners, finishSlotPlan,
  linkSplit, oneTargetPerGroup, outsideDefinition, runBox, sharedOn, sideOf, slotMouthCentres, symmetricRound, writePlanned, type FoundCorner, type PlannedEnd, type Side,
  type SideSlot, type SlotCornerWords, type SlotPlanWords, type SlotPoint,
} from './splines';
import { faceContacts } from './designCheck';
import { axisDimensions, boardExtents, DIMENSION_ORDER, fromWorldOffset, THIN_PANEL } from './geometry';
import {
  acrossDim, biscuitSlotsOf, faceBiscuitLens, faceSlotPrism, mirrorBiscuitSlots, stockFace, withBiscuitSlots,
} from './biscuitSlots';
import { biscuitSlotFaults } from './biscuitSlotFaults';
import { bandRegions, featureMeetsBox, shapedFeatures } from './featureRegions';
import { slotMeets } from './miterSlotFaults';
import { hullOf, type Quad } from './hulls';
import { HOLE_EPS } from './holes';
import { leans } from './lean';
import { TOUCH } from './checkTolerances';
import { worldParts } from './tree';
import { biscuitLens, miterSlotsOf, slotFace, slotMiter, withMiterSlots } from './miterSlots';
import { miterLongSide } from './angleCuts';
import { kerfInWay, kerfStop } from './keySlots';
import { hasEnteringBore, stockChecks } from './holeFaults';
import { autoBiscuitSizes, BISCUIT_SIZES, biscuitSpec, isBiscuitSlot, SMALL_BISCUIT_SIZES } from './biscuitModel';
import { mirrorDim } from './frames';
import { flatDocument, sideAt } from './tree';
import { nextId } from './ids';
import { uniqueName } from './names';
import type { Board } from './types';
import {
  BUTT_COUNT, BUTT_NO_JOINT, buttAlreadyBiscuited, buttAlreadyJoined, buttFaultReason, buttInTheWay, buttLeaning, buttLinkedDisagree,
  buttLinkSplit, buttPickSmall, buttOutsideDefinition, buttPartTooThin, buttShaped, buttTooNarrow, buttTooShortFor, buttTooThin,
  BISCUIT_COUNT, BISCUIT_NO_CORNER, biscuitAlready, biscuitAlreadyDowelled, biscuitAlreadySplined, biscuitCompound,
  biscuitCutInTheWay, biscuitDifferentWays, biscuitFault, biscuitKeysInTheWay, biscuitLeaning, biscuitLinkedDisagree, biscuitLinkSplit, biscuitOffset,
  biscuitOutsideDefinition, biscuitRatios, biscuitTooShort, biscuitTooSmall, biscuitTwoParts, biscuitTypeName, BISCUIT_AGAIN_MIXED,
  BISCUIT_AGAIN_KEPT, BISCUIT_AGAIN_NOTHING, BISCUIT_REMOVE_NOTHING, biscuitAgainLinked, biscuitAgainShared, biscuitNoRoomRows, buttTooThinRows,
} from './biscuitText';
import { storageKey } from './treeEdit';
import { acrossPlace, rowConsts, rowDistance, rowsKept, rowsNeed, webBound, type RowCount } from './biscuitRows';
import { dot, sub } from './vec';
import { EPS } from './tolerance';

/*
 * Biscuit the miters (biscuits spec §8): the plan and its write. Pure and numbers-only (its sentences are `biscuitText.ts`'; no
 * → units edge). Every step `splinePlan` has is FACTORED from `splines.ts`, never copied (§8.3): the corners (`findCorners`, with
 * biscuit words), the wall (`depthLimit`), the stops (`cutStops`, `autoStopNeed` over the JUDGED lens's vertices), the decider
 * (`confirmSlots`) and the document rules and assertion (`finishSlotPlan`, against `biscuitJoints`). Biscuit the joints (butt
 * biscuits spec §8, `buttBiscuitPlan`) follows at the end, over face sides (`plain`) and the same factored steps.
 */

/** The action's fields (spec §8.1): `null` is Auto. `rows` (doubled biscuits spec §4): absent or `null` is Auto; read by both
 *  planners. `small`: the face-frame sizes the shop can cut, which Auto may then use (fu 860); absent is none. */
export interface BiscuitFields { size: BiscuitSize | null; count: number | null; rows?: RowCount | null; small?: readonly BiscuitSize[] }

/** The plan: every slotted WORLD part (its occurrence id) with its full new world board; `corners` biscuited, `perCorner` biscuits
 *  in each ROW (`null` when Auto gave the corners different counts, KM-R8), the ONE `size` used, `rows` the rows in each corner
 *  (doubled biscuits spec §4; `null` when the corners differ), and the hardware type to append when none is marked with that
 *  size (C8; null when one is). */
export interface BiscuitPlan { parts: Map<string, Board>; corners: number; perCorner: number | null; size: BiscuitSize; rows: RowCount | null; newType: HardwareType | null }

/**
 * A planner's restriction (Biscuit again spec §4 step 3, C7): applied right after the finder, BEFORE the "already" checks, so a
 * joint `only` rejects is never looked at, and what the document rules receive is the restricted set. `sides` is the joint's two
 * world part ids in the finder's side order (a miter corner's `sides[0..1].b.id`; a butt joint's `[a, b]`): two parts meet in at
 * most one butt joint (whole stock boxes share at most one face) and an end in two corners refuses the miter finder. `sizeFor`
 * is the joint's size, taking precedence over the typed Size; null falls back to `f.size` (Auto when that is null). The miter
 * planner is one size per action: the kept corners' sizes must agree, else `BISCUIT_AGAIN_MIXED`. No scope: byte for byte as before.
 */
export interface PlanScope {
  only: (sides: readonly string[]) => boolean;
  sizeFor?: (sides: readonly string[]) => BiscuitSize | null;
  /** The joint's rows (doubled biscuits spec §4), taking precedence over the typed Rows as `sizeFor` does Size; null falls back to `f.rows`. */
  rowsFor?: (sides: readonly string[]) => RowCount | null;
}


/** The Count rules (spec §8.2, C4), inches: one biscuit about every 4" (100 mm), gaps 1/4" (6 mm). */
const COUNT_IMPERIAL = { unit: 4, gap: 1 / 4 };
const COUNT_METRIC = { unit: 100 / 25.4, gap: 6 / 25.4 };
/** The pack size of the type the planner creates (C8). */
const PACK = 100;

const WORDS: SlotCornerWords = {
  leaning: biscuitLeaning, compound: biscuitCompound, offset: biscuitOffset, ratios: biscuitRatios, twoParts: biscuitTwoParts, differentWays: biscuitDifferentWays,
};
/** The mitered corners among world parts `ids`, in biscuit words (the panel's section gate and its refusal sentence). */
export function biscuitCorners(flat: FlatDocument, ids: readonly string[]): FoundCorner[] | string {
  return findCorners(flat, ids, WORDS);
}
const PLAN_WORDS: SlotPlanWords = { linkedDisagree: biscuitLinkedDisagree, outsideDefinition: biscuitOutsideDefinition, linkSplit: biscuitLinkSplit };

/** Whether `n` biscuits of chord `long` fit `run` as PLANNED (ruling R11): `long` within the run, and with even spacing (centres
 *  `run·(2i+1)/(2N)`) the gap between neighbours, `run/N − long`, at least the gap (1/4", 6 mm) when there are two or more. */
const countFits = (n: number, run: number, long: number, units: SloydDocument['units']) =>
  long <= run + EPS && (n === 1 || run / n - long >= (units.display === 'metric-mm' ? COUNT_METRIC : COUNT_IMPERIAL).gap - EPS);

/** Fu 842: the gaps between the WRITTEN slots (`starts`, each slot's start along the run AFTER its station is rounded, in any
 *  order) at least the gap (1/4", 6 mm). `countFits` judges the even centres; rounding each station to the grid can close a gap
 *  by up to one step, so every planner tests the starts it writes too, from the ONE function that writes them. */
const writtenGapsHold = (starts: readonly number[], long: number, units: SloydDocument['units']) => {
  const g = (units.display === 'metric-mm' ? COUNT_METRIC : COUNT_IMPERIAL).gap;
  const xs = [...starts].sort((a, b) => a - b);
  return xs.every((x, i) => i === 0 || x - xs[i - 1]! - long >= g - EPS);
};

/** Auto Count (spec §8.2, ruling R11): `round(run / 4")` (100 mm), at least 1, at most 8, reduced until `countFits`. */
export function autoBiscuitCount(run: number, long: number, units: SloydDocument['units']): number {
  const r = units.display === 'metric-mm' ? COUNT_METRIC : COUNT_IMPERIAL;
  let n = Math.min(COUNT_MAX, Math.max(1, Math.round(run / r.unit)));
  while (n > 1 && !countFits(n, run, long, units)) n -= 1;
  return n;
}

/**
 * The judged lens's vertices on side `s` (biscuits spec §8.2) for a `size` slot at inset `y0`, as `SlotPoint`s from the slot's
 * END at a run end of inward sense `sigma` (`du` inward from that end). The lens is read through `biscuitLens`, the ONE reader of
 * the curved shape, on a trial slot at the face's u = 0, each vertex taken into the face frame (`f.u`, `f.v`, `f.n`: unit and
 * orthogonal).
 */
function lensPoints(s: Side, size: BiscuitSize, y0: number, sigma: 1 | -1): SlotPoint[] {
  const sp = biscuitSpec(size);
  const trial: MiterSlot = {
    id: 'trial', end: s.end, stationFrom: 'min', station: 0, long: sp.long, insetFrom: 'min', inset: y0, short: sp.short, depth: sp.depth, biscuit: size,
  };
  const l = biscuitLens(s.b, trial, 'judged')!;
  return [...l.near, ...l.far].map((p) => {
    const r = sub(p, s.f.o);
    const x = dot(r, s.f.u);
    return { du: sigma === 1 ? x : sp.long - x, y: dot(r, s.f.v), d: dot(r, s.f.n) };
  });
}

/** Each side's sign of v against side 0's (side 1's v is ±side 0's in the world): a slide `δ` along side 0's v is `sg[k]·δ` on side k. */
const acrossSigns = (c: FoundCorner) => c.sides.map((s) => (dot(s.v, c.sides[0].v) < 0 ? -1 : 1));

/** Side `k`'s inset `y0` for a `size` slot whose centre is slid `delta` from the shared face's middle along side 0's v. */
function acrossY0(c: FoundCorner, size: BiscuitSize, k: number, delta: number): number {
  const s = c.sides[k]!;
  return (s.q[0] + s.q[1]) / 2 + acrossSigns(c)[k]! * delta - biscuitSpec(size).short / 2;
}

/**
 * The band `[lo, hi]` of slides `δ` (along side 0's v, from the shared face's middle) a SINGLE `size` slot may take: the size's
 * depth within `depthLimit` leaving the wall to the thickness faces on both sides, and the mouth one wall inside the shared
 * face's edges. Each limit is linear in δ. Empty when `lo > hi`.
 */
function acrossBand(doc: SloydDocument, c: FoundCorner, size: BiscuitSize): [number, number] {
  const rules = doc.units.display === 'metric-mm' ? AUTO_METRIC : AUTO_IMPERIAL;
  const sp = biscuitSpec(size);
  const sg = acrossSigns(c);
  const y0At = (k: number, delta: number) => acrossY0(c, size, k, delta);
  let lo = -Infinity;
  let hi = Infinity;
  const bound = (g0: number, g1: number) => {   // g0 + g1·δ ≥ 0
    if (Math.abs(g1) <= 1e-12) { if (g0 < -EPS) { lo = Infinity; hi = -Infinity; } return; }
    if (g1 > 0) lo = Math.max(lo, -g0 / g1); else hi = Math.min(hi, -g0 / g1);
  };
  c.sides.forEach((s, k) => {
    // `depthLimit` is linear in y0 (one thickness face binds: n's thickness component has one sign), so its slope is a difference.
    const l0 = depthLimit(s, y0At(k, 0), sp.short, rules.wall);
    if (Number.isFinite(l0)) bound(l0 - sp.depth, depthLimit(s, y0At(k, 1), sp.short, rules.wall) - l0);
    bound(y0At(k, 0) - (s.q[0] + rules.wall), sg[k]!);
    bound(s.q[1] - rules.wall - (y0At(k, 0) + sp.short), -sg[k]!);
  });
  return [lo, hi];
}

/**
 * Across (v, spec §8.2, C11): each side's inset `y0` for a `size` slot, or null when it has no place. The two sides share ONE
 * slide `δ` from the shared face's middle along side 0's v (side 1's v is ±side 0's in the world). Each limit is linear in `δ`:
 * the size's depth within `depthLimit` (the spline planner's wall, 1/16" or 2 mm, to the thickness faces) on both sides, and the
 * mouth at least one wall inside the shared face's edges. Centred (`δ` 0, unrounded, as the spline planner centres) when that
 * fits; otherwise the least slide that fits, rounded as the mouth's distance from the edge it slides toward (ruling R9: one fence
 * setting per corner, never part `a`'s stored frame) to the NEAREST grid step that keeps both walls, else the step the other way
 * (R13); the decider confirms every slot after.
 */
function across(doc: SloydDocument, c: FoundCorner, size: BiscuitSize): [number, number] | null {
  const rules = doc.units.display === 'metric-mm' ? AUTO_METRIC : AUTO_IMPERIAL;
  const sp = biscuitSpec(size);
  const [A] = c.sides;
  const y0At = (k: number, delta: number) => acrossY0(c, size, k, delta);
  const [lo, hi] = acrossBand(doc, c, size);
  if (!(lo <= hi + EPS)) return null;
  if (lo <= EPS && hi >= -EPS) return [y0At(0, 0), y0At(1, 0)];
  // Ruling R9: the least slide is rounded as the mouth's DISTANCE FROM THE EDGE IT SLIDES TOWARD (of the shared face, read on side
  // 0), one fence setting for every corner, whichever face each part's frame measures from. Ruling R13: to the NEAREST grid step
  // that keeps BOTH walls (the band above: `depthLimit`'s wall to the thickness faces and the mouth one wall inside the edge);
  // when the nearest step leaves the band, the step the other way; neither: no place. Rounding never undoes a wall.
  const want = lo > 0 ? lo : hi;
  const toLow = want < 0;
  const y = y0At(0, want);
  const raw = toLow ? y - A.q[0] : A.q[1] - (y + sp.short);
  const near = Math.round(raw * rules.per) / rules.per;
  const other = near + (raw >= near ? 1 : -1) / rules.per;
  for (const dist of [near, other]) {
    const d = (toLow ? A.q[0] + dist : A.q[1] - dist - sp.short) - y0At(0, 0);
    if (d >= lo - EPS && d <= hi + EPS) return [y0At(0, d), y0At(1, d)];
  }
  return null;
}

/**
 * Two rows across (doubled biscuits spec §3, C2): each side's inset per row (`[row][side]`, row 0 the one `c` from side 0's q0
 * edge), or null when two rows have no place. The rows are symmetric, one fence setting `c` from each across edge of the shared
 * span (side 0's, `w` wide): row 0 slid `δ = −(w/2 − c)`, row 1 `δ = +(w/2 − c)`, each a single slot's slide, so each must lie in
 * `acrossBand` (the depth limit with its wall, which on a case miter binds the row nearer the long point, and the mouth walls):
 * `c ∈ [w/2 + lo, w/2 + hi] ∩ [w/2 − hi, w/2 − lo]`, and the web between the kerfs `c ≤ webBound`. `c` is `rowDistance`'s grid
 * step in that interval nearest `w/3`. No slide (R9/R13 are the single row's): `c` is the rows' only adjustment. The same δ is
 * passed to both sides (`acrossY0` maps it by each side's v), so a row is ONE world place on both sides. THREE rows (fu 864): the same, the
 * third down the exact middle (δ 0, inside the band because both outer rows are), a web on each side of it, `c` nearest `w/4`.
 */
function acrossRows(doc: SloydDocument, c: FoundCorner, size: BiscuitSize, rows: 2 | 3): [number, number][] | null {
  const rules = doc.units.display === 'metric-mm' ? AUTO_METRIC : AUTO_IMPERIAL;
  const sp = biscuitSpec(size);
  const [lo, hi] = acrossBand(doc, c, size);
  if (!(lo <= hi + EPS)) return null;
  const A = c.sides[0];
  const w = A.q[1] - A.q[0];
  const h = w / 2;
  const { web } = rowConsts(doc.units);
  const at = rowDistance(Math.max(h + lo, h - hi), Math.min(h + hi, h - lo, webBound(w, sp.short, web, rows)), w, rules.per, w / (rows + 1));
  if (at === null) return null;
  return (rows === 3 ? [-(h - at), 0, h - at] : [-(h - at), h - at]).map((d) => [acrossY0(c, size, 0, d), acrossY0(c, size, 1, d)] as [number, number]);
}

/** The stock across a mitered side (doubled biscuits spec §4): the part's extent along its OTHER cross dimension, the one of width
 *  and thickness that the run (the face's part-local `u`) does not lie along: the thickness the miter cuts through, never the
 *  miter face's slanted width. */
function stockAcross(s: Side): number {
  const [w, t] = [DIMENSION_ORDER.indexOf('width'), DIMENSION_ORDER.indexOf('thickness')];
  return Math.abs(s.f.u[w]!) >= Math.abs(s.f.u[t]!) ? s.b.thickness : s.b.width;
}

/** A corner is THICK (spec §4, C1) when the stock across is at least `thick` (1 1/2", 38 mm) on both sides. */
const thickCorner = (doc: SloydDocument, c: FoundCorner) => c.sides.every((s) => stockAcross(s) >= rowConsts(doc.units).thick - EPS);

/** One corner's layout for one size: each row's insets (`y0[row][side]`, one to three rows), the two stops (index as `run`) and the
 *  available run; or why not (`noRows`: that many rows have no place across, doubled biscuits spec §3; `keyed`: the kerfs on that side leave no run, `pastKeys`).
 *  `past` (fu 802): how far from the long point the kerfs in line with it, on side `s`, want the first slot; `stops` do not hold it. */
type Layout = { y0: [number, number][]; stops: [number, number]; avail: number; past?: { s: Side; from: number } } | { small: true } | { noRows: 2 | 3 } | { blocked: string } | { keyed: Side };

/** The corner's numbers for `size` with `rows` (spec §8.2; doubled biscuits spec §3): across (one row `across`, two or three `acrossRows`),
 *  then the Auto stops (`cutStops` and `autoStopNeed` over the JUDGED lens's vertices, plus the allowance, rounded UP; per row, the
 *  LARGER at each end, so every row shares one run), then the run left; `small` when one row has no place or `long` does not fit
 *  once, `noRows` when two rows, or three, have no place across. */
function layoutOf(doc: SloydDocument, c: FoundCorner, size: BiscuitSize, rows: RowCount): Layout {
  const rules = doc.units.display === 'metric-mm' ? AUTO_METRIC : AUTO_IMPERIAL;
  const ceilTo = (x: number) => Math.ceil(x * rules.per - 1e-9) / rules.per;
  const sp = biscuitSpec(size);
  let y0s: [number, number][];
  if (rows === 1) {
    const y0 = across(doc, c, size);
    if (!y0) return { small: true };
    y0s = [y0];
  } else {
    const ys = acrossRows(doc, c, size, rows);
    if (!ys) return { noRows: rows };
    y0s = ys;
  }
  const stops: [number, number] = [0, 0];
  let past: { s: Side; from: number } | null = null;
  for (const y0 of y0s) {
    const yOf = (s: Side) => y0[c.sides.indexOf(s)]!;
    const pts = (s: Side, sigma: 1 | -1) => lensPoints(s, size, yOf(s), sigma);
    const cuts = cutStops(c, (s) => runBox(s, yOf(s), sp.short, sp.depth), pts);
    if ('blocked' in cuts) return { blocked: cuts.blocked };
    for (const w of [0, 1] as const) stops[w] = Math.max(stops[w], ceilTo(autoStopNeed(c, w, cuts.cutStop, pts) + allowanceFor(rules, size)));
    for (const s of c.sides) {
      const need = kerfStop(s, ...endAt(s, c.first), yOf(s), sp.short, rules.wall);
      if (need > 0 && (past === null || need + rules.allowance > past.from + EPS)) past = { s, from: need + rules.allowance };
    }
  }
  const avail = c.sides[0].r[1] - c.sides[0].r[0] - stops[0] - stops[1];
  if (!(sp.long <= avail + EPS)) return { small: true };
  return { y0: y0s, stops, avail, ...(past ? { past } : {}) };
}

/**
 * Biscuit the miters (spec §8.3) among world parts `ids`: the plan, or the first refusal sentence. Pure; every refusal is decided
 * here, before any `edit()`, in this order:
 * 1. the fields: a typed Count a whole number 1..8;
 * 2. the corners (`findCorners` with biscuit words: a leaning part, a compound or offset miter, ratios that differ, frame against
 *    case, an end in two corners), none at all;
 * 3. an end already biscuited, splined or dowelled (an entering bore); a keyed one is planned round its kerfs (fu 802, `pastKeys`);
 * 4. the ONE size: typed, or Auto the largest of #20, #10, #0 that fits EVERY corner (across, and `long` within the run left by the
 *    stops); none refuses `biscuitTooSmall` for the first corner the smallest tried fails (a rectangular cut no stop clears:
 *    `biscuitCutInTheWay`); Rows (doubled biscuits spec §4) per corner at that size: typed 1, 2 or 3 alone (a typed 2 or 3 with no room
 *    across, `acrossRows`, goes to the next size on Size Auto, C10, else refuses `biscuitNoRoomRows`), or Auto two rows when the
 *    corner is THICK (`thickCorner`) and they fit, a typed Count included (their stops leaving room for it), else one row at the
 *    same size (C4; DB-R9: the butt planner's rule); then per corner the Count (typed, refused when it does not fit; or Auto, `autoBiscuitCount`), per row, biscuit
 *    i centred at `stop0 + run·(2i+1)/(2N)` from `run[0]`, its station rounded to the NEAREST grid step in part `a`'s STORED frame
 *    (KM-R6), laid out on side `b` from the same distance along the run (`splinePlan`'s mapping), every row at every station
 *    (`PlannedEnd.rows` set, so `finishSlotPlan` asserts each slot's partner row by row, C9);
 * 5. every planned slot confirmed by `miterSlotFaults` (`confirmSlots`), named by kind (`biscuitFault`);
 * 6–8. `finishSlotPlan`: one storage target per group, C14, the link post-condition, the `biscuitJoints` ASSERTION.
 * Then the hardware type: reused when one is marked with the size, else a new `#<size> biscuits` (pack 100, no price, marked).
 * The optional `scope` (`PlanScope`, Biscuit again) restricts the corners planned to those it admits and may fix each one's size.
 */
export function biscuitPlan(doc: SloydDocument, ids: readonly string[], f: BiscuitFields, scope?: PlanScope): BiscuitPlan | string {
  if (f.count !== null && !(Number.isInteger(f.count) && f.count >= 1 && f.count <= COUNT_MAX)) return BISCUIT_COUNT;
  const flat = flatDocument(doc);
  const all = findCorners(flat, ids, WORDS);
  if (typeof all === 'string') return all;
  const sidesOf = (c: FoundCorner) => c.sides.map((s) => s.b.id);
  const found = scope ? all.filter((c) => scope.only(sidesOf(c))) : all;
  if (found.length === 0) return BISCUIT_NO_CORNER;
  for (const c of found) for (const s of c.sides) {
    const slots = miterSlotsOf(s.b).filter((x) => x.end === s.end);
    if (slots.some(isBiscuitSlot)) return biscuitAlready(s.b.name, s.end);
    if (slots.length > 0) return biscuitAlreadySplined(s.b.name, s.end);
    if (hasEnteringBore(s.b, s.end)) return biscuitAlreadyDowelled(s.b.name, s.end);
  }

  // The scope's per-corner size: every kept corner's must agree (one size per action, BI-R9; C6).
  let typed = f.size;
  if (scope?.sizeFor) {
    const zs = new Set(found.map((c) => scope.sizeFor!(sidesOf(c)) ?? f.size));
    if (zs.size > 1) return BISCUIT_AGAIN_MIXED;
    typed = [...zs][0]!;
  }

  // Step 4: the one size (largest first), every corner laid out with it and its rows (doubled biscuits spec §4): typed Rows tried
  // alone (a typed 2 or 3 that has no place goes to the next size on Size Auto, C10); Auto two rows when the corner is THICK and they
  // fit with room for a typed Count, else one row at the SAME size (C4: never a smaller size to double).
  const rowsOfCorner = (c: FoundCorner): RowCount | null => scope?.rowsFor?.(sidesOf(c)) ?? f.rows ?? null;
  const rules = doc.units.display === 'metric-mm' ? AUTO_METRIC : AUTO_IMPERIAL;
  const roundTo = (x: number) => Math.round(x * rules.per) / rules.per;
  // Each slot's start along the run from run[0], rounded ONCE from a reference both sides share (D8, narrowed; code review M2:
  // it was rounded in a's stored frame, so a part's grid station depended on whether it was side `a` at that corner, equal
  // corners read different numbers and mirror-linked stiles refused). A FRAME corner rounds each slot's distance from the LONG
  // POINT (geometry, as Dowel and Spline the miters do; the bench text reads from it); a CASE corner, which has no long point
  // along its run, rounds each inset from its NEARER run end (`symmetricRound`), a lone middle slot exact. The ONE station
  // function: the count's written-gap test (fu 842) and the write both read it.
  const startsOf = (c: FoundCorner, l: Extract<Layout, { avail: number }>, N: number, long: number): number[] => {
    const A = c.sides[0];
    const ma = slotMiter(A.b, A.end)!;
    const L = A.r[1] - A.r[0];
    const exact = Array.from({ length: N }, (_, i) => l.stops[0] + (l.avail * (2 * i + 1)) / (2 * N) - long / 2);   // from run[0]
    return ma.along !== 'width' ? symmetricRound(L, exact, long, roundTo)
      : miterLongSide(ma, A.b) === 'min' ? exact.map(roundTo) : exact.map((x) => L - roundTo(L - x - long) - long);
  };
  const fits = (c: FoundCorner, l: Extract<Layout, { avail: number }>, N: number, long: number) =>
    countFits(N, l.avail, long, doc.units) && writtenGapsHold(startsOf(c, l, N, long), long, doc.units);
  /** The count at a layout: typed, or Auto. Fu 842: Auto drops a biscuit while the WRITTEN gaps fall short (one always fits). */
  const countOf = (c: FoundCorner, l: Extract<Layout, { avail: number }>, long: number): number => {
    let N = f.count ?? autoBiscuitCount(l.avail, long, doc.units);
    while (f.count === null && N > 1 && !fits(c, l, N, long)) N -= 1;
    return N;
  };
  /** Fu 802: a layout whose slots already stand clear of the end's kerfs is kept as it is (biscuits are centred in their run, so a
   *  stop raised for nothing would move them); else the long point's stop is raised to the kerfs', if the biscuits still fit. */
  const pastKeys = (c: FoundCorner, l: Layout, long: number): Layout => {
    if (!('avail' in l) || !l.past) return l;
    const N = countOf(c, l, long);
    if (!fits(c, l, N, long)) return l;
    const at = startsOf(c, l, N, long);
    const run = c.sides[0].r[1] - c.sides[0].r[0];
    if ((c.first === 0 ? at[0]! : run - at[N - 1]! - long) >= l.past.from - EPS) return l;
    const stops: [number, number] = [...l.stops];
    stops[c.first] = Math.ceil(l.past.from * rules.per - 1e-9) / rules.per;
    const next = { y0: l.y0, stops, avail: run - stops[0] - stops[1] };
    return long <= next.avail + EPS && fits(c, next, countOf(c, next, long), long) ? next : { keyed: l.past.s };
  };
  let size: BiscuitSize | null = null;
  let layouts: Layout[] = [];
  let why: string | null = null;
  for (const z of typed !== null ? [typed] : autoBiscuitSizes(f.small)) {
    const ls = found.map((c) => {
      const rowsWanted = rowsOfCorner(c);
      const lay = (rows: RowCount) => pastKeys(c, layoutOf(doc, c, z, rows), biscuitSpec(z).long);
      if (rowsWanted !== null) return lay(rowsWanted);
      // Two rows "fit" only with room for a typed Count too (final review, DB-R9, as `buttBiscuitPlan`): else one row.
      if (thickCorner(doc, c)) {
        const two = lay(2);
        if ('avail' in two && (f.count === null || fits(c, two, f.count, biscuitSpec(z).long))) return two;
      }
      return lay(1);
    });
    const bad = ls.findIndex((l) => !('avail' in l));
    if (bad < 0) { size = z; layouts = ls; break; }
    const l = ls[bad]!;
    const [A, B] = found[bad]!.sides;
    why = 'keyed' in l ? biscuitKeysInTheWay(l.keyed.b.name, l.keyed.end) : 'blocked' in l ? biscuitCutInTheWay(l.blocked) : 'noRows' in l ? biscuitNoRoomRows(A.b.name, B.b.name, z, l.noRows) : biscuitTooSmall(A.b.name, B.b.name, z);
  }
  if (size === null) return why!;
  const sp = biscuitSpec(size);

  const planned = new Map<string, PlannedEnd[]>();
  let perCorner: number | null | undefined;
  let rowsOf: RowCount | null | undefined;
  for (const [k, c] of found.entries()) {
    const l = layouts[k] as Extract<Layout, { avail: number }>;
    const [A, B] = c.sides;
    const N = countOf(c, l, sp.long);   // a typed Count that does not fit refuses
    if (!fits(c, l, N, sp.long)) return biscuitTooShort(A.b.name, B.b.name, N, size);
    perCorner = perCorner === undefined || perCorner === N ? N : null;
    const R = l.y0.length as RowCount;
    rowsOf = rowsOf === undefined || rowsOf === R ? R : null;
    const at = startsOf(c, l, N, sp.long);   // each slot's start along the run from run[0] (`from`), rounded once
    const froms = Array.from({ length: N }, (_, j) => at[c.first === 0 ? j : N - 1 - j]!);   // slot j counted from the stops[0] end
    // Every row at every station (row 0, then 1), in the same order on both sides, so slot m is ONE world place on both (C9).
    let hit: Side | null = null;   // a case corner's kerfs run across the slots, and no stop clears them (fu 802)
    for (const [w, s] of c.sides.entries()) {
      const slots = froms.flatMap((from) => l.y0.map((y0): SideSlot => ({
        x0: s.dir === 1 ? s.r[0] + from : s.r[1] - from - sp.long, long: sp.long, y0: y0[w]!, short: sp.short, depth: sp.depth,
      })));
      if (slots.some((p) => kerfInWay(s, p, rules.wall))) hit = hit ?? s;
      const end: PlannedEnd = R === 1 ? { s, c, slots } : { s, c, slots, rows: froms.flatMap(() => l.y0.map((_, r) => r)) };
      planned.set(s.b.id, [...(planned.get(s.b.id) ?? []), end]);
    }
    if (hit) return biscuitKeysInTheWay(hit.b.name, hit.end);
  }

  const confirmed = confirmSlots(doc, flat, planned, { through: false, material: null, biscuit: size }, ({ name, x, fault }) => biscuitFault(name, x.end, fault));
  if (typeof confirmed === 'string') return confirmed;
  const parts = finishSlotPlan(doc, flat, found, planned, confirmed, PLAN_WORDS, biscuitJoints, 'biscuitPlan', 'biscuit joint');
  if (typeof parts === 'string') return parts;

  const z = size;
  const newType: HardwareType | null = doc.hardwareTypes.some((t) => t.biscuit === z)
    ? null
    : { id: nextId(), name: uniqueName(biscuitTypeName(z), doc.hardwareTypes), packSize: PACK, pricePerPack: null, biscuit: z };
  return { parts, corners: found.length, perCorner: perCorner ?? null, size: z, rows: rowsOf ?? null, newType };
}

/** Write a biscuit plan (spec §8.3): the parts through `writePlanned` (`writeBackParts`, keepWorld, inv 46) and `newType` appended
 *  to `hardwareTypes`, in ONE document (so one `edit()`, one undo entry). */
export function applyBiscuits(doc: SloydDocument, plan: BiscuitPlan): SloydDocument {
  const written = writePlanned(doc, plan.parts);
  return plan.newType === null ? written : { ...written, hardwareTypes: [...written.hardwareTypes, plan.newType] };
}

/*
 * ---- Biscuit the joints (butt biscuits spec §8): biscuits on square butt, edge and T joints (fu 832). The miter planner's steps,
 *      factored, never copied: the face sides are `Side`s with `plain: true` (ruling R-P2), so `cutStops` (with the band strips,
 *      C9), `autoStopNeed` over the JUDGED lens and `runBox` serve both; the document rules are `oneTargetPerGroup`,
 *      `outsideDefinition`, `linkSplit` and `writePlanned`. Pure and numbers-only (no → units edge). ----
 */

/** The five offered classes (spec §8.1; end to end, fu 849): A's face ↔ B's face. */
export type ButtKind = 'end-end' | 'end-face' | 'end-edge' | 'edge-edge' | 'edge-face';
/** A face side (ruling R-P2): a `Side` on a STOCK face (`stockFace(b, face, from, along)`), `plain` so the stop rules exempt no
 *  miter; `end` is unread (set to `from`). `r` and `q` are the contact rectangle in its own face coordinates. */
export type FaceSide = Side & { plain: true; face: Dimension; from: CutFrom; along: Dimension };
/** One offered joint: `a` the end or edge part (the earlier in world order for edge ↔ edge, and end ↔ end where both ends are whole), `b` the other, by world id. */
export interface ButtJoint { a: string; b: string; kind: ButtKind; sides: [FaceSide, FaceSide] }
/** The plan: every slotted WORLD part with its full new world board; the joints biscuited; the sizes used, largest first; each
 *  skipped joint with its reason (display names); and the marked hardware types to append, one per size with none. */
export interface ButtPlan {
  parts: Map<string, Board>; joints: number; sizes: BiscuitSize[]; skipped: { a: string; b: string; reason: string }[]; newTypes: HardwareType[];
  /** How many of `joints` got two rows (doubled biscuits spec §4), and how many three (fu 864). */
  doubled: number; tripled: number;
  /** Parallel to `skipped`: each skipped joint's two WORLD part ids (`ButtJoint.a`, `.b`), so Again matches a skip back by id, never by display name. */
  skippedIds?: [string, string][];
}

/** The Count's cap and spacings (spec §8.2, C5), inches: end joints about 6" (150 mm), edge joints about 8" (200 mm). */
/** Biscuit the joints' count limit, read by its panel (cleanup round). */
export const BUTT_COUNT_MAX = 24;
const SPACING_IMPERIAL = { end: 6, edge: 8 };
const SPACING_METRIC = { end: 150 / 25.4, edge: 200 / 25.4 };

const FACE_RANK: Record<Dimension, number> = { length: 0, width: 1, thickness: 2 };
const KINDS: Partial<Record<string, ButtKind>> = {
  'length:length': 'end-end', 'length:thickness': 'end-face', 'length:width': 'end-edge', 'width:width': 'edge-edge', 'width:thickness': 'edge-face',
};

/** A part's whole stock box in the world (`faceContacts`' own: position plus extents). */
function stockBox(b: Board): { min: number[]; max: number[] } {
  const e = boardExtents(b);
  return { min: [...b.position], max: b.position.map((p, i) => p + e[i]!) };
}

/**
 * The offered joints among world parts `ids` (spec §8.1), or a whole-action refusal: every `faceContacts` contact (whole stock
 * boxes, both parts selected), its two faces read through `axisDimensions` and classed (A the end or edge part): end ↔ broad face
 * and end ↔ edge when A's WHOLE end lies in the contact (its two in-plane spans within `TOUCH`); end ↔ end when either part's does,
 * that part A (fu 849: a part lengthened, a splice); edge ↔ edge; edge ↔ broad face
 * unless EITHER part is `THIN_PANEL` or thinner (BB-R25). Broad ↔ broad is not offered (skipped silently). A
 * leaning part in an offered joint refuses (`buttLeaning`: its box is not where its wood is). The contact RECTANGLE is rebuilt
 * from the two boxes' shared spans on the two in-plane axes; its long side is the RUN (a square takes the lower world axis).
 */
export function buttJoints(flat: FlatDocument, ids: readonly string[]): ButtJoint[] | string {
  const want = new Set(ids);
  const out: ButtJoint[] = [];
  let leaning: string | null = null;   // on an end ↔ end contact: said only when nothing else is offered (fu 849), so it never stops the rest
  for (const c of faceContacts(flat)) {
    let [A, B] = [flat.boards[c.a]!, flat.boards[c.b]!];
    if (!want.has(A.id) || !want.has(B.id)) continue;
    let [da, db] = [axisDimensions(A)[c.axis]!, axisDimensions(B)[c.axis]!];
    let sideA = c.side;
    if (FACE_RANK[db] < FACE_RANK[da]) { [A, B, da, db, sideA] = [B, A, db, da, (-sideA) as -1 | 1]; }
    const kind = KINDS[`${da}:${db}`];
    if (!kind) continue;
    let [ba, bb] = [stockBox(A), stockBox(B)];
    const [p, q] = [0, 1, 2].filter((k) => k !== c.axis) as [number, number];
    const lo = [0, 0, 0];
    const hi = [0, 0, 0];
    for (const k of [p, q]) { lo[k] = Math.max(ba.min[k]!, bb.min[k]!); hi[k] = Math.min(ba.max[k]!, bb.max[k]!); }
    const whole = (x: { min: number[]; max: number[] }) => [p, q].every((k) => x.min[k]! >= lo[k]! - TOUCH && x.max[k]! <= hi[k]! + TOUCH);
    if (da === 'length' && !whole(ba)) {
      // End to end (fu 849), either part may be the smaller one: A is the part whose whole end lies in the contact.
      if (kind !== 'end-end' || !whole(bb)) continue;
      [A, B, ba, bb, sideA] = [B, A, bb, ba, (-sideA) as -1 | 1];
    }
    // BB-R25: an edge ↔ broad face is not offered when EITHER part is a thin panel (by role, as `sites.ts`): a back laid on the
    // sides' edges (B thin) and an inset back between them (A thin) alike. End classes stay ungated (BB-R15's divider).
    if (kind === 'edge-face' && (A.thickness <= THIN_PANEL || B.thickness <= THIN_PANEL)) continue;
    const lean = [A, B].find((x) => leans(x));
    if (lean) {
      const words = offAxisWords(lean, buttLeaning(lean.name));
      if (kind !== 'end-end') return words;
      leaning ??= words;
      continue;
    }
    const plane = sideA === 1 ? ba.max[c.axis]! : ba.min[c.axis]!;
    const runAxis = hi[q]! - lo[q]! > hi[p]! - lo[p]! + EPS ? q : p;
    const corners = [[lo[p]!, lo[q]!], [hi[p]!, lo[q]!], [hi[p]!, hi[q]!], [lo[p]!, hi[q]!]].map(([x, y]) => {
      const w: V3 = [0, 0, 0];
      w[c.axis] = plane; w[p] = x!; w[q] = y!;
      return w;
    });
    const faceSide = (X: Board, face: Dimension): FaceSide => {
      // Which of the dimension's two faces lies on the contact plane, read through the part's frame (inv 44).
      const u = fromWorldOffset(X, c.axis, plane - X.position[c.axis]!);
      const from: CutFrom = Math.abs(u) <= TOUCH ? 'min' : 'max';
      const along = axisDimensions(X)[runAxis]!;
      const x = sideOf(X, from, stockFace(X, face, from, along));
      return { ...x, ...sharedOn(x, corners), dir: 1, plain: true, face, from, along };
    };
    const sa = faceSide(A, da);
    const sb = faceSide(B, db);
    out.push({ a: A.id, b: B.id, kind, sides: [sa, dot(sa.u, sb.u) < 0 ? { ...sb, dir: -1 } : sb] });
  }
  return out.length === 0 && leaning !== null ? leaning : out;
}

/** The judged lens's vertices on face side `s` for a `size` slot at inset `y0`, as `SlotPoint`s from the slot's end at a run end
 *  of inward sense `sigma` (`lensPoints`' rule over the face lens: a trial slot at the face's u = 0, read through
 *  `faceBiscuitLens`, the ONE reader of the curved shape). */
function faceLensPoints(s: FaceSide, size: BiscuitSize, y0: number, sigma: 1 | -1): SlotPoint[] {
  const sp = biscuitSpec(size);
  const trial: BiscuitSlot = {
    id: 'trial', face: s.face, from: s.from, along: s.along, alongFrom: 'min', station: 0, long: sp.long, acrossFrom: 'min', inset: y0,
    short: sp.short, depth: sp.depth, biscuit: size,
  };
  const l = faceBiscuitLens(s.b, trial, 'judged');
  return [...l.near, ...l.far].map((p) => {
    const r = sub(p, s.f.o);
    const x = dot(r, s.f.u);
    return { du: sigma === 1 ? x : sp.long - x, y: dot(r, s.f.v), d: dot(r, s.f.n) };
  });
}

/** The contact rectangle on side `s`'s face, part-local, at depth `d` (its four corners in `SIGNS`' order). */
const rectAt = (s: FaceSide, d: number): Quad => ([[s.r[0], s.q[0]], [s.r[1], s.q[0]], [s.r[1], s.q[1]], [s.r[0], s.q[1]]] as const)
  .map(([x, y]) => [0, 1, 2].map((i) => s.f.o[i]! + x * s.f.u[i]! + y * s.f.v[i]! + d * s.f.n[i]!) as V3) as Quad;

/**
 * The face slots of side `s`'s part (its WORLD board `s.b`, world form, ids as stored) whose mouth lies on this face inside the
 * contact rectangle (spec §3: a positive overlap on both face axes): what makes the joint BISCUITED, read by `faceBlocked`'s first
 * clause and by Biscuit again (its old slots on this side).
 */
export function faceSlotsInContact(s: FaceSide): BiscuitSlot[] {
  const inRect = (lo: number, hi: number, r: readonly [number, number]) => Math.min(hi, r[1]) - Math.max(lo, r[0]) > EPS;
  return biscuitSlotsOf(s.b).filter((x) => {
    if (x.face !== s.face || x.from !== s.from) return false;
    const m = faceSlotPrism(s.b, x).mouth;
    const us = m.map((p) => dot(sub(p, s.f.o), s.f.u));
    const vs = m.map((p) => dot(sub(p, s.f.o), s.f.v));
    return inRect(Math.min(...us), Math.max(...us), s.r) && inRect(Math.min(...vs), Math.max(...vs), s.q);
  });
}

/**
 * Why side `s`'s face cannot take a slot at the contact (spec §8.1, C8: every test reads the CONTACT RECTANGLE on the face, never
 * the whole face), or null. In order: a face slot whose mouth lies on this face inside the rectangle (`buttAlreadyBiscuited`);
 * an angle cut whose removed side holds a corner of the rectangle, or a curve or profile meeting the face's probe
 * (`buttShaped`); a slot, kerf, bore, mortise, tenon, dovetail, box-joint cut or other face slot meeting the probe (`slotMeets`,
 * the ONE composition, with the shaped features, bands and rectangular cuts taken away: those are `buttShaped`'s, and stops)
 * (`buttAlreadyJoined`); an edging ON the face (`buttInTheWay`: a strip there cannot be stopped past). The probe is the rectangle
 * one wall (`rules.wall`) deep: what is AT the face; anything nearer the planned slots is the decider's (the backstop).
 */
export function faceBlocked(s: FaceSide, wall: number, bandTypes: SloydDocument['bandTypes']): string | null {
  const b = s.b;
  if (faceSlotsInContact(s).length > 0) return buttAlreadyBiscuited;
  const mouth = rectAt(s, 0);
  const floor = rectAt(s, wall);
  const probe = {} as Region;
  (['length', 'width', 'thickness'] as const).forEach((d, i) => {
    const xs = [...mouth, ...floor].map((p) => p[i]!);
    probe[d] = [Math.min(...xs), Math.max(...xs)];
  });
  const removed = stockChecks(b).planes.some((pl) => mouth.some((p) => dot(pl.n, p) + pl.d < -HOLE_EPS));
  const { view, features } = shapedFeatures(b);
  if (removed || features.some((f) => featureMeetsBox(view, f, probe))) return buttShaped(b.name, s.face, s.from);
  const plain: Board = { ...b, curves: [], profiles: [], bands: [] };
  if (slotMeets(plain, hullOf(mouth, floor, s.f.n), probe, { regions: [], own: null, bandTypes })) return buttAlreadyJoined(b.name, s.face, s.from);
  if (b.bands.some((x) => x.side.across === s.face && x.side.from === s.from)) return buttInTheWay(b.name);
  return null;
}

/** One joint's layout for one size: per row (one to three), each side's inset (`y0[row][side]`), the two stops, the run left; or why
 *  not (a skip reason). */
type ButtLayout = { y0: [number, number][]; stops: [number, number]; avail: number } | { why: string; narrow?: true };

/**
 * The joint's numbers for `size` (spec §8.2), closed form: each part's extent along its own normal at least the depth and a wall
 * (else `buttPartTooThin`, naming the FIRST failing side's part, its need `depth + wall` rounded UP to the grid); the across at least
 * `short` and a wall each side (else `buttTooThin`, BB-R26, its need `short + 2 × wall` rounded UP), the slot centred EXACTLY on it
 * (C4: no slide, no rounding); with `rows` 2 or 3 (doubled biscuits spec §3; fu 864) instead two rows, or the outer two, at `c` from each across edge of the
 * shared span (`rowDistance`: on the grid, a wall to each edge, `web` between the kerfs; else `buttTooThinRows`, its need
 * `rowsNeed` rounded UP); the Auto stops at each run end (`cutStops` over the stock's rectangular cuts and the BAND strips,
 * C9, then `autoStopNeed` over the JUDGED lens, plus the allowance, rounded UP; per row, the LARGER at each end); a region no stop clears is `buttInTheWay`; the
 * run left must hold `long` once (else `buttTooNarrow`, copy review fu 847 C: the run FLOORED to the grid, the need `long` plus
 * the two stops USED, raised ones included, rounded UP, so the printed need is never below the real one). `narrow` is set only on
 * that too-narrow return; the Auto loop reads it (never the text) for the `buttPickSmall` tail.
 */
function buttLayout(doc: SloydDocument, j: ButtJoint, size: BiscuitSize, rows: RowCount): ButtLayout {
  const rules = doc.units.display === 'metric-mm' ? AUTO_METRIC : AUTO_IMPERIAL;
  const ceilTo = (x: number) => Math.ceil(x * rules.per - 1e-9) / rules.per;
  const sp = biscuitSpec(size);
  const thin = j.sides.find((s) => s.b[s.face] < sp.depth + rules.wall - EPS);
  if (thin) return { why: buttPartTooThin(thin.b.name, size, ceilToGrid(sp.depth + rules.wall, doc.units), doc.units) };
  let y0s: [number, number][];
  if (rows === 1) {
    if (j.sides.some((s) => s.q[1] - s.q[0] < sp.short + 2 * rules.wall - EPS)) return { why: buttTooThin(size, ceilToGrid(sp.short + 2 * rules.wall, doc.units), doc.units) };
    y0s = [j.sides.map((s) => (s.q[0] + s.q[1]) / 2 - sp.short / 2) as [number, number]];
  } else {
    // Doubled (doubled biscuits spec §3): one fence setting `c` from each across edge of the shared span (side 0's), on the grid,
    // a wall to each edge and the web between the kerfs. Rows are labelled by WORLD place: row 0 sits `c` from side 0's q0 edge; a
    // side whose v runs against side 0's (`dot(s.v, A.v) < 0`) finds that same world place `c` from its own q1 edge.
    const A = j.sides[0];
    const w = A.q[1] - A.q[0];
    const { web } = rowConsts(doc.units);
    const c = rowDistance(sp.short / 2 + rules.wall, webBound(w, sp.short, web, rows), w, rules.per, w / (rows + 1));
    if (c === null) return { why: buttTooThinRows(size, ceilToGrid(rowsNeed(sp.short, rules.wall, web, rules.per, rows), doc.units), doc.units, rows) };
    const at = (s: FaceSide, row: 0 | 1) => ((row === 0) === (dot(s.v, A.v) >= 0) ? s.q[0] + c : s.q[1] - c) - sp.short / 2;
    y0s = ([0, 1] as const).map((row) => j.sides.map((s) => at(s, row)) as [number, number]);
    // A third (fu 864) down the exact middle, as a single row is, listed between the other two.
    if (rows === 3) y0s.splice(1, 0, j.sides.map((s) => (s.q[0] + s.q[1]) / 2 - sp.short / 2) as [number, number]);
  }
  const c: FoundCorner = { sides: j.sides, first: 0 };
  const strips = (s: Side) => bandRegions(s.b, doc.bandTypes).flatMap((x) => (x.region ? [x.region] : []));
  // Each row's stops (`cutStops`, `autoStopNeed` at its own inset), then the LARGER at each end: both rows share one run (§3).
  const stops: [number, number] = [0, 0];
  for (const y0 of y0s) {
    // By the side's index, never silently: a side that is not one of this joint's two (a helper's copy) fails loudly.
    const yOf = (s: Side) => {
      const k = j.sides.indexOf(s as FaceSide);
      if (k < 0) throw new Error('buttLayout: a side that is not the joint\'s');
      return y0[k]!;
    };
    const pts = (s: Side, sigma: 1 | -1) => faceLensPoints(s as FaceSide, size, yOf(s), sigma);
    const cuts = cutStops(c, (s) => runBox(s, yOf(s), sp.short, sp.depth), pts, strips);
    if ('blocked' in cuts) return { why: buttInTheWay(cuts.blocked) };
    for (const w of [0, 1] as const) stops[w] = Math.max(stops[w], ceilTo(autoStopNeed(c, w, cuts.cutStop, pts) + allowanceFor(rules, size)));
  }
  const A = j.sides[0];
  const avail = A.r[1] - A.r[0] - stops[0] - stops[1];
  if (!(sp.long <= avail + EPS)) {
    const run = Math.floor((A.r[1] - A.r[0]) * rules.per + 1e-9) / rules.per;
    return { why: buttTooNarrow(size, run, ceilToGrid(sp.long + stops[0] + stops[1], doc.units), doc.units), narrow: true };
  }
  return { y0: y0s, stops, avail };
}

/** Auto Count (spec §8.2, C5): `round(run / spacing)`, at least 1, at most 24, reduced while the PLANNED gap is under 1/4" (6 mm). */
function autoButtCount(run: number, long: number, kind: ButtKind, units: SloydDocument['units']): number {
  const sp = units.display === 'metric-mm' ? SPACING_METRIC : SPACING_IMPERIAL;
  let n = Math.min(BUTT_COUNT_MAX, Math.max(1, Math.round(run / (kind.startsWith('end') ? sp.end : sp.edge))));
  while (n > 1 && !countFits(n, run, long, units)) n -= 1;
  return n;
}

/**
 * A world part's face slot at face range (x0..x0 + long) × (y0..y0 + short) on face side `s` (ruling R-P2: `worldSlot0`'s face
 * analogue), its flags chosen so the STORED slot is canonical (`'min'`): a part seen across an odd number of mirrors (`sideAt`)
 * along `along` stores its station from the other side (`U − x1`), along the third dimension its inset (`V − y1`), so the
 * write-back's flag flip (`lowerBiscuitSlots`) lands on `'min'`. Along `face` the face itself flips, which needs nothing here.
 * Fields in the declared order (spec §3).
 */
export function worldFaceSlot0(doc: SloydDocument, s: FaceSide, p: SideSlot, id: string, size: BiscuitSize): BiscuitSlot {
  const flipped = sideAt(doc, s.b.id) ? mirrorDim(s.b) : null;
  const across = acrossDim(s);
  return {
    id, face: s.face, from: s.from, along: s.along, alongFrom: flipped === s.along ? 'max' : 'min',
    station: flipped === s.along ? s.f.U - (p.x0 + p.long) : p.x0, long: p.long,
    acrossFrom: flipped === across ? 'max' : 'min', inset: flipped === across ? s.f.V - (p.y0 + p.short) : p.y0,
    short: p.short, depth: p.depth, biscuit: size,
  };
}

/** A world part's face slots in its storage target's own form, canonical order (`storedForm`'s face analogue; its own inverse). */
const storedFaceForm = (doc: SloydDocument, b: Board, ss: BiscuitSlot[]): BiscuitSlot[] =>
  (sideAt(doc, b.id) ? mirrorBiscuitSlots(ss, mirrorDim(b)) : withBiscuitSlots<Pick<Board, 'biscuitSlots'>>({}, ss).biscuitSlots ?? []);

/** Two stored-form face slot lists equal to 1e-9 (planned values, inv 61's rule): the same flags and size, numbers within 1e-9. */
function agreeFace(x: readonly BiscuitSlot[], y: readonly BiscuitSlot[]): boolean {
  const NUM = ['station', 'long', 'inset', 'short', 'depth'] as const;
  return x.length === y.length && x.every((s, i) => {
    const t = y[i]!;
    if (s.face !== t.face || s.from !== t.from || s.along !== t.along || s.alongFrom !== t.alongFrom || s.acrossFrom !== t.acrossFrom || s.biscuit !== t.biscuit) return false;
    return NUM.every((k) => Math.abs(s[k] - t[k]) <= EPS);
  });
}

/**
 * Biscuit the joints (spec §8.3) among world parts `ids`: the plan, or a whole-action refusal sentence. Pure; every refusal is
 * decided here, before any `edit()`:
 * 1. the fields: a typed Count a whole number 1..24 (`BUTT_COUNT`);
 * 2. the joints (`buttJoints`: a leaning part refuses), none at all (`BUTT_NO_JOINT`);
 * 3. per joint, SKIPPED and named (the user's ruling 2026-11-06, C11), never refused: either face blocked at the contact
 *    (`faceBlocked`), or no size fits: typed, or Auto the largest of #20, #10, #0 that fits THIS joint (C3) with the typed Count
 *    if one is given (the reason the smallest tried gives); Rows (doubled biscuits spec §4) typed 1, 2 or 3 per size, or Auto two
 *    rows first when the contact's short side is at least `thick` (1 1/2", 38 mm), then one row at the SAME size (C4); the Count typed (skipped when it does not fit, `buttTooShortFor`)
 *    or Auto (`autoButtCount`); biscuit i of N centred at `stop0 + run·(2i+1)/(2N)`, its station rounded to the NEAREST grid
 *    step in part `a`'s STORED frame, part `b`'s slot from the same distance along the run (the same world mouth), every row at
 *    every station;
 * 4. every planned slot confirmed by `biscuitSlotFaults` on its part with every new slot on it; a faulted slot's joint is
 *    SKIPPED and named (`buttFaultReason`, the decider's first fault: the backstop for a feature the contact tests miss, C8, C11),
 *    and the rest judged again;
 * 5. one storage target per group, a joint across a definition's boundary, the link post-condition (the miter planner's rules,
 *    in joint words); then the recogniser ASSERTION: every planned slot is in a FACE pair of `biscuitJoints` with its partner on
 *    the joint's other part, or the planner throws.
 * Then the hardware: per size used (largest first), a type marked with it, else a new `#<size> biscuits` (pack 100, no price,
 * marked, `uniqueName`: BI-R12). A plan that biscuits nothing has no parts and no types.
 */
export function buttBiscuitPlan(doc: SloydDocument, ids: readonly string[], f: BiscuitFields, scope?: PlanScope): ButtPlan | string {
  return besideSplices(flatDocument(doc), ids, (j) => !scope || scope.only([j.a, j.b]), (only) => buttPlanOf(doc, ids, f, scope, only));
}

/**
 * Fu 849: `plan` over every joint `wanted`; when that REFUSES and the joints hold both end ↔ end ones and others, over the others alone, each
 * end ↔ end one skipped with the refusal as its reason. So parts that lie end to end never stop a selection's other joints (links and
 * definitions refuse a whole action). Where the others refuse too, theirs is the refusal. Both planners go through it.
 */
export function besideSplices<P extends { skipped: { a: string; b: string; reason: string }[]; skippedIds?: [string, string][] }>(
  flat: FlatDocument, ids: readonly string[], wanted: (j: ButtJoint) => boolean, plan: (only: (j: ButtJoint) => boolean) => P | string,
): P | string {
  const p = plan(wanted);
  if (typeof p !== 'string') return p;
  const found = buttJoints(flat, ids);
  if (typeof found === 'string') return p;
  const splices = found.filter((j) => wanted(j) && j.kind === 'end-end');
  if (splices.length === 0 || !found.some((j) => wanted(j) && j.kind !== 'end-end')) return p;
  const rest = plan((j) => wanted(j) && j.kind !== 'end-end');
  if (typeof rest === 'string') return rest;
  const reason = p.replace(/\.$/, '');
  return {
    ...rest, skipped: [...rest.skipped, ...splices.map((j) => ({ a: j.sides[0].b.name, b: j.sides[1].b.name, reason }))],
    ...(rest.skippedIds ? { skippedIds: [...rest.skippedIds, ...splices.map((j): [string, string] => [j.a, j.b])] } : {}),
  };
}

function buttPlanOf(doc: SloydDocument, ids: readonly string[], f: BiscuitFields, scope: PlanScope | undefined, only: (j: ButtJoint) => boolean): ButtPlan | string {
  if (f.count !== null && !(Number.isInteger(f.count) && f.count >= 1 && f.count <= BUTT_COUNT_MAX)) return BUTT_COUNT;
  const flat = flatDocument(doc);
  const all = buttJoints(flat, ids);
  if (typeof all === 'string') return all;
  const found = all.filter(only);
  if (found.length === 0) return BUTT_NO_JOINT;
  const rules = doc.units.display === 'metric-mm' ? AUTO_METRIC : AUTO_IMPERIAL;
  const roundTo = (x: number) => Math.round(x * rules.per) / rules.per;

  const skipped: ButtPlan['skipped'] = [];
  const skippedIds: [string, string][] = [];
  const planned = new Map<string, { s: FaceSide; p: SideSlot; size: BiscuitSize; k: number; joint: number; row: number }[]>();
  const taken: ButtJoint[] = [];
  const takenRows: RowCount[] = [];   // parallel to `taken`: each joint's rows
  const { thick } = rowConsts(doc.units);
  // Each slot's start along the run from run[0], its station rounded ONCE, in a's STORED frame (side 0's dir is +1). The ONE
  // station function: the count's written-gap test (fu 842) and the write both read it.
  const fromsOf = (j: ButtJoint, l: Extract<ButtLayout, { avail: number }>, N: number, long: number): number[] => {
    const A = j.sides[0];
    // End to end (fu 849): each station from its NEARER edge, so two like parts, one turned about, take the same slots.
    if (j.kind === 'end-end') {
      const exact = Array.from({ length: N }, (_, i) => l.stops[0] + (l.avail * (2 * i + 1)) / (2 * N) - long / 2);
      return symmetricRound(A.r[1] - A.r[0], exact, long, roundTo);
    }
    const flip = sideAt(doc, A.b.id) && mirrorDim(A.b) === A.along;
    return Array.from({ length: N }, (_, i) => {
      const x0 = A.r[0] + l.stops[0] + (l.avail * (2 * i + 1)) / (2 * N) - long / 2;
      const st = roundTo(flip ? A.f.U - x0 - long : x0);
      return (flip ? A.f.U - st - long : st) - A.r[0];
    });
  };
  const fits = (j: ButtJoint, l: Extract<ButtLayout, { avail: number }>, N: number, long: number) =>
    countFits(N, l.avail, long, doc.units) && writtenGapsHold(fromsOf(j, l, N, long), long, doc.units);
  for (const j of found) {
    const [A, B] = j.sides;
    const skip = (reason: string) => { skipped.push({ a: A.b.name, b: B.b.name, reason }); skippedIds.push([j.a, j.b]); };
    const blocked = faceBlocked(A, rules.wall, doc.bandTypes) ?? faceBlocked(B, rules.wall, doc.bandTypes);
    if (blocked) { skip(blocked); continue; }
    let chosen: { size: BiscuitSize; l: Extract<ButtLayout, { avail: number }>; N: number; rows: RowCount } | null = null;
    let why = '';
    let narrow = false;
    const typed = scope?.sizeFor?.([j.a, j.b]) ?? f.size;
    // Rows (doubled biscuits spec §4): typed 1, 2 or 3 is tried alone (a typed 2 or 3 that misses goes to the next size on Size Auto, C10);
    // Auto tries two rows first only when the joint is THICK (the contact's short side at least `thick`), then one row at the SAME
    // size, so Auto never takes a smaller size to double (C4).
    const rowsWanted = scope?.rowsFor?.([j.a, j.b]) ?? f.rows ?? null;
    const tries: RowCount[] = rowsWanted !== null ? [rowsWanted] : A.q[1] - A.q[0] >= thick - EPS ? [2, 1] : [1];
    for (const z of typed !== null ? [typed] : autoBiscuitSizes(f.small)) {
      for (const rows of tries) {
        const l = buttLayout(doc, j, z, rows);
        if ('why' in l) { why = l.why; narrow = l.narrow === true; continue; }
        const long = biscuitSpec(z).long;
        let N = f.count ?? autoButtCount(l.avail, long, j.kind, doc.units);
        // Fu 842: Auto drops a biscuit while the WRITTEN gaps fall short (one biscuit always fits); a typed Count skips.
        while (f.count === null && N > 1 && !fits(j, l, N, long)) N -= 1;
        if (!fits(j, l, N, long)) { why = buttTooShortFor(N, z); narrow = false; continue; }
        chosen = { size: z, l, N, rows };
        break;
      }
      if (chosen) break;
    }
    // Auto's LAST reason too narrow (at the smallest size it may use): name the small sizes that do fit (spec §5.3), by the
    // layout's flag, never the text. A ticked one that fits was chosen, so only one it may not use is ever named (fu 860).
    // Never on a typed Rows 2 or 3 (a small size not ticked is only ever offered for one row); only the sizes that fit ONE row, H9 then FF.
    if (!chosen) {
      let tail = '';
      if (typed === null && narrow && (rowsWanted ?? 1) === 1) {
        const fits = SMALL_BISCUIT_SIZES.filter((z) => {
          const l = buttLayout(doc, j, z, 1);
          return 'avail' in l && countFits(1, l.avail, biscuitSpec(z).long, doc.units);
        });
        tail = buttPickSmall(fits);
      }
      skip(why + tail);
      continue;
    }
    const { size, l, N, rows } = chosen;
    const sp = biscuitSpec(size);
    const joint = taken.push(j) - 1;
    takenRows.push(rows);
    const froms = fromsOf(j, l, N, sp.long);
    for (let i = 0; i < N; i += 1) {
      const from = froms[i]!;
      // Every row at the station (row 0, then 1): the same station, each row at its own inset.
      l.y0.forEach((y0, r) => j.sides.forEach((s, w) => {
        const p: SideSlot = { x0: s.dir === 1 ? s.r[0] + from : s.r[1] - from - sp.long, long: sp.long, y0: y0[w]!, short: sp.short, depth: sp.depth };
        planned.set(s.b.id, [...(planned.get(s.b.id) ?? []), { s, p, size, k: i, joint, row: r }]);
      }));
    }
  }
  // Step 4: the world slots, ids minted ONCE (one scope per part across both slot lists: `nextId` is unique), each confirmed by
  // `biscuitSlotFaults` on its part with every live joint's new slots on it. A planned fault SKIPS the faulted slot's joint and
  // names it (the user's skip-and-name ruling, C11; the decider is the backstop for what the contact tests do not see, C8), and the
  // rest are judged again without it (one joint's slots can fault another's), until none faults.
  const world0 = worldParts(doc);
  const byId = new Map(world0.map((b) => [b.id, b]));
  const minted = new Map([...planned].map(([id, list]) => [id, list.map((e) => ({ ...e, x: worldFaceSlot0(doc, e.s, e.p, nextId(), e.size) }))]));
  const live = new Set(taken.map((_, k) => k));
  for (;;) {
    let bad: { joint: number; name: string; face: Dimension; from: CutFrom; fault: Parameters<typeof buttFaultReason>[3] } | null = null;
    for (const [id, list] of minted) {
      const mine = list.filter((e) => live.has(e.joint));
      if (mine.length === 0) continue;
      const b = byId.get(id)!;
      const after = withBiscuitSlots(b, [...biscuitSlotsOf(b), ...mine.map((e) => e.x)]);
      const hit = mine.find((e) => biscuitSlotFaults(after, e.x, doc.bandTypes).length > 0);
      if (hit) { bad = { joint: hit.joint, name: hit.s.b.name, face: hit.s.face, from: hit.s.from, fault: biscuitSlotFaults(after, hit.x, doc.bandTypes)[0]! }; break; }
    }
    if (!bad) break;
    live.delete(bad.joint);
    const [A, B] = taken[bad.joint]!.sides;
    skipped.push({ a: A.b.name, b: B.b.name, reason: buttFaultReason(bad.name, bad.face, bad.from, bad.fault) });
    skippedIds.push([taken[bad.joint]!.a, taken[bad.joint]!.b]);
  }
  const sizes = BISCUIT_SIZES.filter((z) => [...minted.values()].some((l) => l.some((e) => live.has(e.joint) && e.size === z)));
  if (live.size === 0) return { parts: new Map(), joints: 0, sizes: [], skipped, newTypes: [], skippedIds, doubled: 0, tripled: 0 };
  const [doubled, tripled] = [2, 3].map((n) => takenRows.filter((r, k) => r === n && live.has(k)).length) as [number, number];
  const kept = new Map([...minted].map(([id, l]) => [id, l.filter((e) => live.has(e.joint))] as const).filter(([, l]) => l.length > 0));
  const fresh = new Map([...kept].map(([id, l]) => [id, l.map((e) => e.x)]));
  const joints = taken.filter((_, k) => live.has(k));

  // Step 5: the document rules (the miter planner's, in joint words).
  const nameOf = (id: string) => flat.boards.find((w) => w.id === id)?.name ?? byId.get(id)!.name;
  // C9: each kept entry's world mouth centre, before a group rewrites slots into canonical order.
  const centreOf = new Map<unknown, V3 | null>();
  for (const [id, l] of kept) {
    const b = byId.get(id)!;
    const centres = slotMouthCentres(withBiscuitSlots(b, [...biscuitSlotsOf(b), ...l.map((e) => e.x)]));
    for (const e of l) centreOf.set(e, centres.get(e.x.id) ?? null);
  }
  const disagree = oneTargetPerGroup(doc, byId, fresh, (b, ss) => storedFaceForm(doc, b, ss), agreeFace, nameOf, buttLinkedDisagree);
  if (disagree) return disagree;
  const outside = outsideDefinition(doc, world0, joints.map(({ sides: [A, B] }) => [A.b, B.b] as const), kept, buttOutsideDefinition);
  if (outside) return outside;
  const parts = new Map<string, Board>();
  for (const [id, added] of fresh) {
    const b = byId.get(id)!;
    parts.set(id, withBiscuitSlots(b, [...biscuitSlotsOf(b), ...added]));
  }
  const after = writePlanned(doc, parts);
  const split = linkSplit(doc, after, world0, nameOf, buttLinkSplit);
  if (split) return split;

  // The recogniser asserts the planner's output: every planned joint a FACE joint of `biscuitJoints` with one pair per planned
  // slot, each pair between this joint's NEW slots on its two parts (a group member after the first was written the first's
  // slots, ids too, in canonical order: so slots are matched by id set, never by position).
  const afterFlat = flatDocument(after);
  const index = new Map(afterFlat.boards.map((b, i) => [b.id, i]));
  const found0 = biscuitJoints(afterFlat);
  taken.forEach((j, joint) => {
    if (!live.has(joint)) return;
    const [A, B] = j.sides;
    const [ia, ib] = [index.get(A.b.id)!, index.get(B.b.id)!];
    const idsOn = (id: string) => new Set(fresh.get(id)!.map((x) => x.id));
    const [na, nb] = ia < ib ? [idsOn(A.b.id), idsOn(B.b.id)] : [idsOn(B.b.id), idsOn(A.b.id)];
    const got = found0.filter((x) => x.a === Math.min(ia, ib) && x.b === Math.max(ia, ib))
      .flatMap((x) => x.pairs.filter((q) => q.kind === 'face' && na.has(q.sa) && nb.has(q.sb)));
    const want = kept.get(A.b.id)!.filter((e) => e.joint === joint).length;
    if (got.length !== want) throw new Error(`buttBiscuitPlan: ${A.b.id} and ${B.b.id} are not a biscuit joint`);
    // C9: not only the count: the slot planned on A at (k, row) is recognised as paired with the slot planned on B at (k, row).
    const [ca, cb] = [slotMouthCentres(afterFlat.boards[ia]!), slotMouthCentres(afterFlat.boards[ib]!)];
    const [onLow, onHigh] = ia < ib ? [ca, cb] : [cb, ca];
    const entries = (id: string) => kept.get(id)!.filter((e) => e.joint === joint);
    for (const ea of entries(A.b.id)) {
      const eb = entries(B.b.id).find((e) => e.k === ea.k && e.row === ea.row);
      const [xa, xb] = ia < ib ? [centreOf.get(ea), eb && centreOf.get(eb)] : [eb && centreOf.get(eb), centreOf.get(ea)];
      const ok = !!xa && !!xb && got.some((q) => {
        const [qa, qb] = [onLow.get(q.sa), onHigh.get(q.sb)];
        return !!qa && !!qb && [0, 1, 2].every((a) => Math.abs(qa[a]! - xa[a]!) <= TOUCH && Math.abs(qb[a]! - xb[a]!) <= TOUCH);
      });
      if (!ok) throw new Error(`buttBiscuitPlan: ${A.b.id} and ${B.b.id} are not a biscuit joint`);
    }
  });

  const newTypes: HardwareType[] = [];
  for (const z of sizes) {
    if (doc.hardwareTypes.some((t) => t.biscuit === z)) continue;
    newTypes.push({ id: nextId(), name: uniqueName(biscuitTypeName(z), [...doc.hardwareTypes, ...newTypes]), packSize: PACK, pricePerPack: null, biscuit: z });
  }
  return { parts, joints: live.size, sizes, skipped, newTypes, skippedIds, doubled, tripled };
}

/** Write a butt plan (spec §8.3): the parts through `writePlanned` (`writeBackParts`, keepWorld, inv 46) and `newTypes` appended,
 *  in ONE document (one `edit()`, one undo entry). A plan with no parts returns `doc` itself. */
export function applyButtBiscuits(doc: SloydDocument, plan: ButtPlan): SloydDocument {
  if (plan.parts.size === 0 && plan.newTypes.length === 0) return doc;
  const written = writePlanned(doc, plan.parts);
  return plan.newTypes.length === 0 ? written : { ...written, hardwareTypes: [...written.hardwareTypes, ...plan.newTypes] };
}

/**
 * The shared-storage check (Biscuit again spec §4 "Shared storage", C9): a part's slot lists are SHARED by a Shape's users
 * (inv 45) and stored once for every placement of a stored part (`storageKey`, inv 46), so writing world part `w` writes every
 * world part sharing its storage. The first written id (in `written`'s order) with a sharer (in world order) not in `selected`,
 * both by display name (`flatDocument`'s path names, inv 46), or null when every sharer is selected.
 */
export function sharedOutsideSelection(doc: SloydDocument, written: readonly string[], selected: readonly string[]): { part: string; other: string } | null {
  const flat = flatDocument(doc);
  const picked = new Set(selected);
  const keyOf = new Map(flat.boards.map((b) => [b.id, storageKey(doc, b.id)]));
  for (const id of written) {
    const w = flat.boards.find((b) => b.id === id);
    if (!w) continue;
    const key = keyOf.get(id) ?? null;
    const other = flat.boards.find((x) => x.id !== id && !picked.has(x.id)
      && ((w.shape !== undefined && x.shape === w.shape) || (key !== null && keyOf.get(x.id) === key)));
    if (other) return { part: w.name, other: other.name };
  }
  return null;
}

/*
 * ---- Biscuit again (Biscuit again spec §4, fu 836 + 852): re-plan the selection's ALREADY-biscuited joints, replacing their
 *      slots, over the SAME planners (C7): the finder, the biscuited joints (§3), a trial document without their old slots (the
 *      ONE writers, `withMiterSlots` / `withBiscuitSlots`, through `writePlanned`), then the planner on the trial RESTRICTED to
 *      them (`PlanScope`). Size Auto keeps each joint's size, the LARGEST of its old slots, never stepping down (C1); a typed Size
 *      replaces it (so `sizeFor` is passed only on Auto: inside the planners it wins over `f.size`). Count is the fresh plan's
 *      (Auto re-counts, C2). The plan's `parts` are full boards relative to the ORIGINAL document (every part the trial strips is
 *      a planned part, asserted), so `applyBiscuits` / `applyButtBiscuits` write the removal and the plan in ONE document. ----
 */

/** The largest of `sizes` (`BISCUIT_SIZES` is largest first: #20, #10, #0, H9, FF). */
const largestSize = (sizes: readonly BiscuitSize[]): BiscuitSize => BISCUIT_SIZES.find((z) => sizes.includes(z))!;
/** A joint's key from its two world part ids, SORTED so it never depends on the finder's side order. */
export const jointKey = (sides: readonly string[]) => [...sides].sort().join('\u0000');

/**
 * `doc` with the slots `drop` names (world part id → slot ids, of one kind) taken off, through the kind's ONE writer and
 * `writePlanned` (keepWorld, inv 46). The ids are decided per STORAGE GROUP (a Shape's users, inv 45; every placement of one stored
 * part, `storageKey`): `writeBackParts` writes a target once, so every member written gets the SAME list, the group's union
 * taken off (ids are per part, never global: two parts may hold the same slot id). Returns the trial and the stripped world parts.
 */
function withoutSlots(doc: SloydDocument, drop: ReadonlyMap<string, ReadonlySet<string>>, kind: 'miter' | 'face'): { trial: SloydDocument; parts: Map<string, Board> } {
  return stripPerGroup(doc, drop, (b, off) => (kind === 'miter'
    ? withMiterSlots(b, miterSlotsOf(b).filter((x) => !off.has(x.id)))
    : withBiscuitSlots(b, biscuitSlotsOf(b).filter((x) => !off.has(x.id)))));
}

/** `withoutSlots`' per-STORAGE-GROUP strip for any feature list (Loose tenon again, fu 901, reuses it for mortises): the ids in
 *  `drop` are unioned per group (a Shape's users; every placement of one stored part, `storageKey`) and `strip` takes that union off
 *  each written world part, so `writeBackParts` writes every member the SAME list. Returns the trial and the stripped world parts. */
export function stripPerGroup(doc: SloydDocument, drop: ReadonlyMap<string, ReadonlySet<string>>,
  strip: (b: Board, off: ReadonlySet<string>) => Board): { trial: SloydDocument; parts: Map<string, Board> } {
  const world = new Map(worldParts(doc).map((b) => [b.id, b]));
  const groupOf = (id: string) => storageGroupOf(doc, world.get(id)!);
  const byGroup = new Map<string, Set<string>>();
  for (const [id, ss] of drop) {
    const g = byGroup.get(groupOf(id)) ?? new Set<string>();
    for (const x of ss) g.add(x);
    byGroup.set(groupOf(id), g);
  }
  const parts = new Map<string, Board>();
  for (const id of drop.keys()) parts.set(id, strip(world.get(id)!, byGroup.get(groupOf(id))!));
  return { trial: writePlanned(doc, parts), parts };
}

/** World part `b`'s STORAGE GROUP: its Shape (inv 45), else its storage target (`storageKey`: every placement of one stored part).
 *  Two world parts in one group store ONE feature list, so a feature id names one stored feature across the group. */
export function storageGroupOf(doc: SloydDocument, b: Board): string {
  return b.shape !== undefined ? `shape:${b.shape}` : `part:${storageKey(doc, b.id) ?? b.id}`;
}

/** Every part the trial stripped is written by the plan, or the planner throws (else the apply would leave the old slots on it). */
export function assertCovers(stripped: ReadonlyMap<string, Board>, planned: ReadonlyMap<string, Board>, who: string): void {
  for (const id of stripped.keys()) if (!planned.has(id)) throw new Error(`${who}: ${id} lost its old slots but is not in the plan`);
}

/** The shared-storage refusal (spec §4, C9) over the parts Again would write, or null. */
function linkedOutside(doc: SloydDocument, written: Iterable<string>, ids: readonly string[]): string | null {
  const x = sharedOutsideSelection(doc, [...new Set(written)], ids);
  return x ? biscuitAgainLinked(x.part, x.other) : null;
}

/**
 * Biscuit the miters AGAIN (spec §4) among world parts `ids`: the plan, or the first refusal sentence (every refusal before any
 * mutation). The corners (`findCorners`, biscuit words: a finder refusal refuses as today); the BISCUITED ones, where either
 * side's end holds a biscuit miter slot (§3), else `BISCUIT_AGAIN_NOTHING`; the shared-storage refusal (C9); the trial without
 * those ends' biscuit slots; `biscuitPlan` on it restricted to them, on Auto at each corner's kept size (the planner refuses
 * differing kept sizes, `BISCUIT_AGAIN_MIXED`, C6, and an end that also carries a spline, key or bore, as today). Any planner
 * refusal refuses the WHOLE action (the miter planner's rule).
 */
export function biscuitAgainPlan(doc: SloydDocument, ids: readonly string[], f: BiscuitFields): BiscuitPlan | string {
  const all = findCorners(flatDocument(doc), ids, WORDS);
  if (typeof all === 'string') return all;
  const kept = new Map<string, BiscuitSize>();
  const keptRows = new Map<string, RowCount>();
  const drop = new Map<string, Set<string>>();
  const written: string[] = [];
  for (const c of all) {
    const old = c.sides.flatMap((s) => miterSlotsOf(s.b).filter((x) => x.end === s.end && isBiscuitSlot(x)).map((x) => ({ id: s.b.id, x })));
    if (old.length === 0) continue;
    kept.set(jointKey(c.sides.map((s) => s.b.id)), largestSize(old.map((o) => o.x.biscuit!)));
    // Rows kept (doubled biscuits spec §4, C5): side 0's old slots' across places (from the face's v = 0), distinct values; side
    // 1's when side 0's end holds none (slots deleted by hand), as `buttAgainPlan` does. The count of distinct places does not
    // depend on which side's frame reads them.
    const sw = c.sides.find((s) => old.some((o) => o.id === s.b.id))!;
    const V = slotFace(sw.b, sw.end)!.V;
    keptRows.set(jointKey(c.sides.map((s) => s.b.id)), rowsKept(old.filter((o) => o.id === sw.b.id)
      .map((o) => acrossPlace(o.x.inset, o.x.insetFrom, o.x.short, V)), 3));
    for (const { id, x } of old) drop.set(id, (drop.get(id) ?? new Set()).add(x.id));
    written.push(...c.sides.map((s) => s.b.id));
  }
  if (kept.size === 0) return BISCUIT_AGAIN_NOTHING;
  // C9 covers every biscuited corner's parts, a superset of those finally written, so every refusal stays before planning.
  const linked = linkedOutside(doc, written, ids);
  if (linked) return linked;
  const { trial, parts: stripped } = withoutSlots(doc, drop, 'miter');
  const plan = biscuitPlan(trial, ids, f, {
    only: (s) => kept.has(jointKey(s)),
    ...(f.size === null ? { sizeFor: (s: readonly string[]) => kept.get(jointKey(s)) ?? null } : {}),
    ...(f.rows == null ? { rowsFor: (s: readonly string[]) => keptRows.get(jointKey(s)) ?? null } : {}),
  });
  if (typeof plan === 'string') return plan;
  assertCovers(stripped, plan.parts, 'biscuitAgainPlan');
  return plan;
}

/**
 * Biscuit the joints AGAIN (spec §4) among world parts `ids`: the plan, or a whole-action refusal sentence (before any mutation).
 * The joints (`buttJoints`: a leaning part refuses); the BISCUITED ones, by CONTACT (`faceSlotsInContact` on either side, §3:
 * never the recogniser, since a resize may have broken the pairing), else `BISCUIT_AGAIN_NOTHING`; the shared-storage refusal
 * (C9); then the FIXED POINT (step 5, C3): plan on the trial without the old slots of the joint set J, restricted to J (on Auto
 * at each joint's kept size); a skipped set K gets its old slots back (rebuilt from the original without J − K's), leaves J, and
 * the plan runs again, until nothing more is skipped (J only shrinks). So the new slots are confirmed WITH the kept old slots
 * present, and the planner's one-target, link and ASSERTION checks see the final document. Each kept joint is named, its reason
 * carrying `BISCUIT_AGAIN_KEPT`, in the finder's order.
 */
export function buttAgainPlan(doc: SloydDocument, ids: readonly string[], f: BiscuitFields): ButtPlan | string {
  const all = buttJoints(flatDocument(doc), ids);
  if (typeof all === 'string') return all;
  type Job = { k: number; key: string; old: { id: string; slots: BiscuitSlot[] }[]; size: BiscuitSize; rows: RowCount };
  const jobs: Job[] = [];
  all.forEach((j, k) => {
    const old = j.sides.map((s) => ({ id: s.b.id, slots: faceSlotsInContact(s) }));
    const sizes = old.flatMap((o) => o.slots.map((x) => x.biscuit));
    if (sizes.length === 0) return;
    // Rows kept (doubled biscuits spec §4, C5): side 0's old slots' across places, from the across dimension's min side.
    const w = old[0]!.slots.length > 0 ? 0 : 1;   // side 0, or side 1 when only it holds slots (a resize broke the pairing)
    const V = j.sides[w]!.b[acrossDim(j.sides[w]!)];
    const places = old[w]!.slots.map((x) => acrossPlace(x.inset, x.acrossFrom, x.short, V));
    jobs.push({ k, key: jointKey([j.a, j.b]), old, size: largestSize(sizes), rows: places.length > 0 ? rowsKept(places, 3) : 1 });
  });
  if (jobs.length === 0) return BISCUIT_AGAIN_NOTHING;
  // Code review M8: one old slot in two joints (two parts overlapping where they meet a third) refuses whole, before planning. Planned
  // in rounds, a kept joint's half of the shared slot was stripped for the other, and the output assertion threw.
  const owner = new Map<string, Job>();
  for (const j of jobs) for (const o of j.old) for (const x of o.slots) {
    const key = `${o.id}|${x.id}`;
    const first = owner.get(key);
    if (first && first !== j) {
      const other = (job: Job) => all[job.k]!.sides.find((s) => s.b.id !== o.id)!.b.name;
      const holder = all[j.k]!.sides.find((s) => s.b.id === o.id)!.b.name;
      return biscuitAgainShared(other(first), other(j), holder);
    }
    owner.set(key, j);
  }
  // C9 covers every biscuited joint's parts: a superset of those finally written (a kept joint drops out), so every refusal stays before planning.
  const linked = linkedOutside(doc, jobs.flatMap((j) => j.old.map((o) => o.id)), ids);
  if (linked) return linked;

  const J = new Map(jobs.map((j) => [j.key, j]));
  const kept: (ButtPlan['skipped'][number] & { k: number })[] = [];
  const named = () => kept.sort((x, y) => x.k - y.k).map(({ k: _k, ...s }) => s);
  for (;;) {
    if (J.size === 0) return { parts: new Map(), joints: 0, sizes: [], skipped: named(), newTypes: [], doubled: 0, tripled: 0 };
    const drop = new Map<string, Set<string>>();
    for (const j of J.values()) for (const o of j.old) for (const x of o.slots) drop.set(o.id, (drop.get(o.id) ?? new Set()).add(x.id));
    const { trial, parts: stripped } = withoutSlots(doc, drop, 'face');
    const plan = buttBiscuitPlan(trial, ids, f, {
      only: (s) => J.has(jointKey(s)),
      ...(f.size === null ? { sizeFor: (s: readonly string[]) => J.get(jointKey(s))?.size ?? null } : {}),
      ...(f.rows == null ? { rowsFor: (s: readonly string[]) => J.get(jointKey(s))?.rows ?? null } : {}),
    });
    if (typeof plan === 'string') return plan;
    if (plan.skipped.length === 0) {
      assertCovers(stripped, plan.parts, 'buttAgainPlan');
      const { skippedIds: _ids, ...rest } = plan;
      return { ...rest, skipped: named() };
    }
    for (const [i, s] of plan.skipped.entries()) {
      const job = J.get(jointKey(plan.skippedIds![i]!));
      if (!job) throw new Error(`buttAgainPlan: skipped ${s.a} – ${s.b} is not a joint being biscuited again`); // invariant: the scope admits only J
      J.delete(job.key);
      kept.push({ ...s, reason: s.reason + BISCUIT_AGAIN_KEPT, k: job.k });
    }
  }
}

/*
 * ---- Remove biscuits (Biscuit again spec §5, C4, C5, C8): the selection's biscuit slots of ONE kind and each one's recognised
 *      partner, with NO finder (a leaning part, a compound miter or an end in two corners would refuse it, and those slots would be
 *      removable only one at a time). Marked hardware types are KEPT (BI-R17). ---- */

/** What Remove biscuits writes: the stripped world parts, and how many slots came off (both sides of every joint). */
export interface RemovePlan { parts: Map<string, Board>; slots: number }

/**
 * The slots Remove biscuits takes among world parts `ids`, of `kind` (miter slots with `isBiscuitSlot`, or face slots), as world
 * part id → slot ids, or the first refusal sentence: the ONE walk under `removeBiscuitsPlan` and `removableBiscuitCount`. The
 * slots: every one of the kind on a selected part; each one's partner from `biscuitJoints` wherever it is (a recognised joint is
 * taken whole, C5); a spline slot, kerf or bore is never named. Nothing found: `BISCUIT_REMOVE_NOTHING`. The shared-storage
 * refusal (C9) runs over every part written, partners included. Nothing is written here.
 */
function removeDrop(doc: SloydDocument, ids: readonly string[], kind: 'miter' | 'face'): Map<string, Set<string>> | string {
  const flat = flatDocument(doc);
  const picked = new Set(ids);
  const slotsOf = (b: Board): readonly { id: string }[] => (kind === 'miter' ? miterSlotsOf(b).filter(isBiscuitSlot) : biscuitSlotsOf(b));
  const drop = new Map<string, Set<string>>();
  const take = (part: string, slot: string) => drop.set(part, (drop.get(part) ?? new Set()).add(slot));
  for (const b of flat.boards) if (picked.has(b.id)) for (const x of slotsOf(b)) take(b.id, x.id);
  if (drop.size === 0) return BISCUIT_REMOVE_NOTHING;
  for (const j of biscuitJoints(flat)) {
    const a = flat.boards[j.a]!.id;
    const b = flat.boards[j.b]!.id;
    for (const p of j.pairs) {
      if (p.kind !== kind) continue;
      if (drop.get(a)?.has(p.sa)) take(b, p.sb);
      if (drop.get(b)?.has(p.sb)) take(a, p.sa);
    }
  }
  const linked = linkedOutside(doc, drop.keys(), ids);
  return linked ?? drop;
}
const dropCount = (drop: ReadonlyMap<string, ReadonlySet<string>>) => [...drop.values()].reduce((n, s) => n + s.size, 0);

/**
 * Remove biscuits among world parts `ids`, of `kind`: the plan, or the first refusal sentence (before any mutation). The slots
 * and refusals are `removeDrop`'s; the lists are written through the kind's ONE writer (`withoutSlots`: per storage group, so a
 * Shape's users and every placement of a stored part stay in agreement).
 */
export function removeBiscuitsPlan(doc: SloydDocument, ids: readonly string[], kind: 'miter' | 'face'): RemovePlan | string {
  const drop = removeDrop(doc, ids, kind);
  if (typeof drop === 'string') return drop;
  const { parts } = withoutSlots(doc, drop, kind);
  return { parts, slots: dropCount(drop) };
}

/**
 * How many slots Remove biscuits would take among world parts `ids`, of `kind` (both sides of every joint), or null where
 * `removeBiscuitsPlan` refuses: the panels' number beside Again / Remove (fu 861). The SAME walk (`removeDrop`), with no slot list
 * written (`withoutSlots` / `writePlanned` never run), so it equals `removeBiscuitsPlan(...).slots` and stays cheap.
 */
export function removableBiscuitCount(doc: SloydDocument, ids: readonly string[], kind: 'miter' | 'face'): number | null {
  const drop = removeDrop(doc, ids, kind);
  return typeof drop === 'string' ? null : dropCount(drop);
}

/** Write a Remove plan (spec §5): the stripped parts through `writePlanned` (keepWorld, inv 46), in ONE document (one `edit()`). */
export function applyRemoveBiscuits(doc: SloydDocument, plan: RemovePlan): SloydDocument {
  return plan.parts.size === 0 ? doc : writePlanned(doc, plan.parts);
}
