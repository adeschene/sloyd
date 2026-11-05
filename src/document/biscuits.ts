import type { BiscuitSize, FlatDocument, HardwareType, MiterSlot, SloydDocument } from './types';
import type { V3 } from './angleCuts';
import {
  AUTO_IMPERIAL, AUTO_METRIC, autoStopNeed, biscuitJoints, confirmSlots, COUNT_MAX, cutStops, depthLimit, findCorners, finishSlotPlan,
  runBox, writePlanned, type FoundCorner, type PlannedEnd, type Side, type SideSlot, type SlotCornerWords, type SlotPlanWords,
  type SlotPoint,
} from './splines';
import { biscuitLens, miterSlotsOf } from './miterSlots';
import { miterKeysOf } from './miterKeys';
import { hasEnteringBore } from './holeFaults';
import { BISCUIT_SIZES, biscuitSpec, isBiscuitSlot } from './biscuitModel';
import { mirrorDim } from './frames';
import { flatDocument, sideAt } from './tree';
import { nextId } from './ids';
import { uniqueName } from './names';
import type { Board } from './types';
import {
  BISCUIT_COUNT, BISCUIT_NO_CORNER, biscuitAlready, biscuitAlreadyDowelled, biscuitAlreadyKeyed, biscuitAlreadySplined, biscuitCompound,
  biscuitCutInTheWay, biscuitDifferentWays, biscuitFault, biscuitLeaning, biscuitLinkedDisagree, biscuitLinkSplit, biscuitOffset,
  biscuitOutsideDefinition, biscuitRatios, biscuitTooShort, biscuitTooSmall, biscuitTwoParts, biscuitTypeName,
} from './biscuitText';

/*
 * Biscuit the miters (biscuits spec §8): the plan and its write. Pure and numbers-only (its sentences are `biscuitText.ts`'; no
 * → units edge). Every step `splinePlan` has is FACTORED from `splines.ts`, never copied (§8.3): the corners (`findCorners`, with
 * biscuit words), the wall (`depthLimit`), the stops (`cutStops`, `autoStopNeed` over the JUDGED lens's vertices), the decider
 * (`confirmSlots`) and the document rules and assertion (`finishSlotPlan`, against `biscuitJoints`).
 */

/** The action's fields (spec §8.1): `null` is Auto. */
export interface BiscuitFields { size: BiscuitSize | null; count: number | null }

/** The plan: every slotted WORLD part (its occurrence id) with its full new world board; `corners` biscuited, `perCorner` biscuits
 *  in each (`null` when Auto gave the corners different counts, KM-R8), the ONE `size` used, and the hardware type to append when
 *  none is marked with that size (C8; null when one is). */
export interface BiscuitPlan { parts: Map<string, Board>; corners: number; perCorner: number | null; size: BiscuitSize; newType: HardwareType | null }

const EPS = 1e-9;
const sub = (p: readonly number[], q: readonly number[]): V3 => [p[0]! - q[0]!, p[1]! - q[1]!, p[2]! - q[2]!];
const dot = (p: readonly number[], q: readonly number[]) => p[0]! * q[0]! + p[1]! * q[1]! + p[2]! * q[2]!;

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
  const sg = c.sides.map((s) => (dot(s.v, A.v) < 0 ? -1 : 1));
  const y0At = (k: number, delta: number) => { const s = c.sides[k]!; return (s.q[0] + s.q[1]) / 2 + sg[k]! * delta - sp.short / 2; };
  // The band of slides δ that fits: the size's depth within `depthLimit` leaving `depthWall` to the thickness faces on both sides,
  // and the mouth one wall inside the shared face's edges. Each limit is linear in δ.
  const band = (depthWall: number): [number, number] => {
    let lo = -Infinity;
    let hi = Infinity;
    const bound = (g0: number, g1: number) => {   // g0 + g1·δ ≥ 0
      if (Math.abs(g1) <= 1e-12) { if (g0 < -EPS) { lo = Infinity; hi = -Infinity; } return; }
      if (g1 > 0) lo = Math.max(lo, -g0 / g1); else hi = Math.min(hi, -g0 / g1);
    };
    c.sides.forEach((s, k) => {
      // `depthLimit` is linear in y0 (one thickness face binds: n's thickness component has one sign), so its slope is a difference.
      const l0 = depthLimit(s, y0At(k, 0), sp.short, depthWall);
      if (Number.isFinite(l0)) bound(l0 - sp.depth, depthLimit(s, y0At(k, 1), sp.short, depthWall) - l0);
      bound(y0At(k, 0) - (s.q[0] + rules.wall), sg[k]!);
      bound(s.q[1] - rules.wall - (y0At(k, 0) + sp.short), -sg[k]!);
    });
    return [lo, hi];
  };
  const [lo, hi] = band(rules.wall);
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

/** One corner's layout for one size: each side's inset, the two stops (index as `run`) and the available run; or why not. */
type Layout = { y0: [number, number]; stops: [number, number]; avail: number } | { small: true } | { blocked: string };

/** The corner's numbers for `size` (spec §8.2): across, then the Auto stops (`cutStops` and `autoStopNeed` over the JUDGED lens's
 *  vertices, plus the allowance, rounded UP), then the run left; `small` when the size has no place or `long` does not fit once. */
function layoutOf(doc: SloydDocument, c: FoundCorner, size: BiscuitSize): Layout {
  const rules = doc.units.display === 'metric-mm' ? AUTO_METRIC : AUTO_IMPERIAL;
  const ceilTo = (x: number) => Math.ceil(x * rules.per - 1e-9) / rules.per;
  const sp = biscuitSpec(size);
  const y0 = across(doc, c, size);
  if (!y0) return { small: true };
  const yOf = (s: Side) => y0[c.sides.indexOf(s)]!;
  const pts = (s: Side, sigma: 1 | -1) => lensPoints(s, size, yOf(s), sigma);
  const cuts = cutStops(c, (s) => runBox(s, yOf(s), sp.short, sp.depth), pts);
  if ('blocked' in cuts) return { blocked: cuts.blocked };
  const stops = ([0, 1] as const).map((w) => ceilTo(autoStopNeed(c, w, cuts.cutStop, pts) + rules.allowance)) as [number, number];
  const avail = c.sides[0].r[1] - c.sides[0].r[0] - stops[0] - stops[1];
  if (!(sp.long <= avail + EPS)) return { small: true };
  return { y0, stops, avail };
}

/**
 * Biscuit the miters (spec §8.3) among world parts `ids`: the plan, or the first refusal sentence. Pure; every refusal is decided
 * here, before any `edit()`, in this order:
 * 1. the fields: a typed Count a whole number 1..8;
 * 2. the corners (`findCorners` with biscuit words: a leaning part, a compound or offset miter, ratios that differ, frame against
 *    case, an end in two corners), none at all;
 * 3. an end already biscuited, splined, keyed or dowelled (an entering bore);
 * 4. the ONE size: typed, or Auto the largest of #20, #10, #0 that fits EVERY corner (across, and `long` within the run left by the
 *    stops); none refuses `biscuitTooSmall` for the first corner the smallest tried fails (a rectangular cut no stop clears:
 *    `biscuitCutInTheWay`); then per corner the Count (typed, refused when it does not fit; or Auto, `autoBiscuitCount`), biscuit
 *    i centred at `stop0 + run·(2i+1)/(2N)` from `run[0]`, its station rounded to the NEAREST grid step in part `a`'s STORED frame
 *    (KM-R6), laid out on side `b` from the same distance along the run (`splinePlan`'s mapping);
 * 5. every planned slot confirmed by `miterSlotFaults` (`confirmSlots`), named by kind (`biscuitFault`);
 * 6–8. `finishSlotPlan`: one storage target per group, C14, the link post-condition, the `biscuitJoints` ASSERTION.
 * Then the hardware type: reused when one is marked with the size, else a new `#<size> biscuits` (pack 100, no price, marked).
 */
export function biscuitPlan(doc: SloydDocument, ids: readonly string[], f: BiscuitFields): BiscuitPlan | string {
  if (f.count !== null && !(Number.isInteger(f.count) && f.count >= 1 && f.count <= COUNT_MAX)) return BISCUIT_COUNT;
  const flat = flatDocument(doc);
  const found = findCorners(flat, ids, WORDS);
  if (typeof found === 'string') return found;
  if (found.length === 0) return BISCUIT_NO_CORNER;
  for (const c of found) for (const s of c.sides) {
    const slots = miterSlotsOf(s.b).filter((x) => x.end === s.end);
    if (slots.some(isBiscuitSlot)) return biscuitAlready(s.b.name, s.end);
    if (slots.length > 0) return biscuitAlreadySplined(s.b.name, s.end);
    if (miterKeysOf(s.b).some((x) => x.end === s.end)) return biscuitAlreadyKeyed(s.b.name, s.end);
    if (hasEnteringBore(s.b, s.end)) return biscuitAlreadyDowelled(s.b.name, s.end);
  }

  // Step 4: the one size (largest first), every corner laid out with it.
  let size: BiscuitSize | null = null;
  let layouts: Layout[] = [];
  let why: string | null = null;
  for (const z of f.size !== null ? [f.size] : BISCUIT_SIZES) {
    const ls = found.map((c) => layoutOf(doc, c, z));
    const bad = ls.findIndex((l) => !('avail' in l));
    if (bad < 0) { size = z; layouts = ls; break; }
    const l = ls[bad]!;
    const [A, B] = found[bad]!.sides;
    why = 'blocked' in l ? biscuitCutInTheWay(l.blocked) : biscuitTooSmall(A.b.name, B.b.name, z);
  }
  if (size === null) return why!;
  const sp = biscuitSpec(size);
  const rules = doc.units.display === 'metric-mm' ? AUTO_METRIC : AUTO_IMPERIAL;
  const roundTo = (x: number) => Math.round(x * rules.per) / rules.per;

  const planned = new Map<string, PlannedEnd[]>();
  let perCorner: number | null | undefined;
  for (const [k, c] of found.entries()) {
    const l = layouts[k] as Extract<Layout, { avail: number }>;
    const [A, B] = c.sides;
    const N = f.count ?? autoBiscuitCount(l.avail, sp.long, doc.units);
    if (!countFits(N, l.avail, sp.long, doc.units)) return biscuitTooShort(A.b.name, B.b.name, N, size);
    perCorner = perCorner === undefined || perCorner === N ? N : null;
    // Each slot's start along the run from run[0] (`from`), its station rounded ONCE in a's stored frame (side 0's dir is +1).
    const flipW = sideAt(doc, A.b.id) && mirrorDim(A.b) === 'width';
    const froms = Array.from({ length: N }, (_, j) => {
      const i = c.first === 0 ? j : N - 1 - j;   // slot j counted from the stops[0] end
      const x0 = A.r[0] + l.stops[0] + (l.avail * (2 * i + 1)) / (2 * N) - sp.long / 2;
      const st = roundTo(flipW ? A.f.U - x0 - sp.long : x0);
      return (flipW ? A.f.U - st - sp.long : st) - A.r[0];
    });
    c.sides.forEach((s, w) => {
      const slots = froms.map((from): SideSlot => ({
        x0: s.dir === 1 ? s.r[0] + from : s.r[1] - from - sp.long, long: sp.long, y0: l.y0[w]!, short: sp.short, depth: sp.depth,
      }));
      planned.set(s.b.id, [...(planned.get(s.b.id) ?? []), { s, c, slots }]);
    });
  }

  const confirmed = confirmSlots(doc, flat, planned, { through: false, material: null, biscuit: size }, ({ name, x, fault }) => biscuitFault(name, x.end, fault));
  if (typeof confirmed === 'string') return confirmed;
  const parts = finishSlotPlan(doc, flat, found, planned, confirmed, PLAN_WORDS, biscuitJoints, 'biscuitPlan', 'biscuit joint');
  if (typeof parts === 'string') return parts;

  const z = size;
  const newType: HardwareType | null = doc.hardwareTypes.some((t) => t.biscuit === z)
    ? null
    : { id: nextId(), name: uniqueName(biscuitTypeName(z), doc.hardwareTypes), packSize: PACK, pricePerPack: null, biscuit: z };
  return { parts, corners: found.length, perCorner: perCorner ?? null, size: z, newType };
}

/** Write a biscuit plan (spec §8.3): the parts through `writePlanned` (`writeBackParts`, keepWorld, inv 46) and `newType` appended
 *  to `hardwareTypes`, in ONE document (so one `edit()`, one undo entry). */
export function applyBiscuits(doc: SloydDocument, plan: BiscuitPlan): SloydDocument {
  const written = writePlanned(doc, plan.parts);
  return plan.newType === null ? written : { ...written, hardwareTypes: [...written.hardwareTypes, plan.newType] };
}
