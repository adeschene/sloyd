import { offAxisWords } from './offAxisText';
import type { Board, DominoSize, FlatDocument, HardwareType, Mortise, SloydDocument } from './types';
import type { V3 } from './angleCuts';
import { besideSplices, buttJoints, faceBlocked, type ButtJoint, type FaceSide } from './biscuits';
import { buttLeaning } from './biscuitText';
import { leans } from './lean';
import {
  autoStopNeed, boxEnd, cutStops, linkSplit, oneTargetPerGroup, outsideDefinition, runBox, symmetricRound, writePlanned,
  type FoundCorner, type Side,
} from './splines';
import { isThrough, mirrorMortise, mortiseAcrossPlace, mortiseClearance, flatMortiseFaults, mortiseFaults, mortiseFrame, mortisePieceCorners, mortisesOf, sameMortiseBox, withMortises } from './mortises';
import { claimedMortises, looseOldMortises, looseTenonJoints } from './looseTenons';
import { addedMiterSlotFaults } from './miterSlotFaults';
import { addedMiterKeyFaults } from './miterKeyFaults';
import { addedBiscuitSlotFaults } from './biscuitSlotFaults';
import { rectTenonFaults, rectTenonsOf } from './rectTenons';
import { tenonFaults, tenonsOf } from './roundTenons';
import { bandRegions } from './featureRegions';
import { positionAxisOf } from './geometry';
import { mirrorDim } from './frames';
import { flatDocument, sideAt, worldParts } from './tree';
import { toWorld } from './snapPoints';
import { nextId } from './ids';
import { uniqueName } from './names';
import { dominoDims } from './dominos';
import { mm } from './holes';
import { TOUCH } from './checkTolerances';
import { dot } from './vec';
import { EPS } from './tolerance';
import { rowConsts, rowDistance, rowsNeed, webBound, type RowsField } from './biscuitRows';
import {
  LOOSE_COUNT, LOOSE_NO_JOINT, looseAlreadyJoined, looseDifferentMortise, dominoReusedMeet, dominoReusedMeetStored, looseFaultReason, looseFeatureFaultReason, looseInTheWay, looseLeaning, looseLinkedDisagree, looseLinkSplit,
  looseOutsideDefinition, looseTooShallow, looseTypedTooShallow, type LooseFeature, looseTooShort, looseTooShortFor, looseTooThin, dominoAcrossTooThin, dominoTooShort, dominoTooShortFor, looseWouldMeet,
  dominoTooThin, dominoTypeName, dominoWouldMeet, looseMeetsDomino, looseTooThinRows, dominoTooThinRows, dominoNoRoomToStagger, dominoLinkedMeet, dominoNoRoomPastStored, dominoLinkedMeetStored,
  looseNoRoomToStagger, looseNoRoomPastStored, type LooseNoRoom, looseCopySkip, looseOpenLinkedEnd,
} from './looseTenonText';
import { storageKey } from './treeEdit';

/*
 * LOOSE TENON THE JOINTS (fu 674, loose tenons spec §7): THE planner (Ruling 6: its own module, so the recogniser in
 * `looseTenons.ts` stays a light leaf). `buttBiscuitPlan`'s shape, generalised to mortise pairs: the joints are `buttJoints`
 * (unchanged), the contact tests `faceBlocked` (imported, not copied), the stops `cutStops`/`autoStopNeed` over the mortise's
 * prism corners, the rounding `symmetricRound` (inv 68's rule), the document rules `oneTargetPerGroup`, `outsideDefinition`,
 * `writePlanned`, `linkSplit`, and the output ASSERTED against `looseTenonJoints`. Pure and numbers-only (its sentences are
 * `looseTenonText.ts`'; no → units edge). Every number is closed form, never a search over the decider (spec §7.2).
 */

/** The action's fields (spec §7.2): `null` is Auto. `depth` is the half-depth `h` on both sides (the stored depth is `h + c`).
 *  `domino` (fu 899, Dominos spec §6): a bought size, or `null` for shop-made (byte for byte as before); with a size, Thickness,
 *  Width and Depth are ignored and Count is honoured. `material` (fu 900, loose tenon material spec §5): a picked tenon material id,
 *  written on BOTH halves of every planned pair, or `null` for `Same as the part` (no key: byte for byte as before). */
export interface LooseFields {
  thickness: number | null; width: number | null; depth: number | null; count: number | null; domino: DominoSize | null; material: string | null;
  /** Rows (fu 902, doubled loose tenons spec §4): 1, 2, or absent / `null` for Auto (two sound rows on a thick joint, else one). */
  rows?: RowsField;
  /** Ends (round-ended mortises spec §7, fu 898): `'round'` plans SHOP-MADE joints with round ends (`Mortise.ends` on both halves);
   *  absent / `null` square, as before. A Domino is round by its size and never stores it (C9). */
  ends?: 'round' | null;
}

/** The plan: every mortised WORLD part with its full new world board; the joints loose-tenoned; each skipped joint with its reason
 *  (display names), and parallel to it each skipped joint's two world ids. */
export interface LoosePlan {
  parts: Map<string, Board>; joints: number; skipped: { a: string; b: string; reason: string }[]; skippedIds: [string, string][];
  /** The marked Domino hardware types to add in the SAME `edit()` (Dominos spec §6, inv 55): one per size the plan uses that no type
   *  is marked with yet, in first-use order; `[]` for a shop-made plan. */
  newTypes: HardwareType[];
  /** The live joints planned with TWO rows (fu 902, spec §5.7); 0 when none. */
  doubled: number;
  /** Fu 942 M3: the joints the written plan COMPLETES that were neither planned nor recognised before (a Shape's union mortise landing
   *  on an unselected part's unpaired mortise, fu 938), as their two parts' names: a SELECTED part first (as the skip lines put the
   *  part the user picked first), then an unlinked one, else the recogniser's order (copy review fu 943). Absent when none. */
  extra?: [string, string][];
}

/** A new Domino type's pack (C6: the biscuit precedent, `biscuits.ts`' `PACK`). */
const DOMINO_PACK = 100;

/** Loose tenon the joints' Count limit, read by its panel. */
export const LOOSE_COUNT_MAX = 24;

/** The numbers (spec §7.2, Global Constraints): imperial inches, metric whole mm (the grid `per` steps an inch). */
interface Rules {
  per: number; wall: number; hMax: number; hMin: number; margin: number; gap: number; wMax: number;
  spacing: { end: number; edge: number }; thicknesses: readonly number[];
}
const IMPERIAL_RULES: Rules = {
  per: 16, wall: 1 / 8, hMax: 1, hMin: 3 / 8, margin: 1 / 4, gap: 1 / 4, wMax: 2, spacing: { end: 6, edge: 8 }, thicknesses: [1 / 4, 5 / 16, 3 / 8, 1 / 2],
};
const METRIC_RULES: Rules = {
  per: 25.4, wall: mm(3), hMax: mm(25), hMin: mm(9), margin: mm(6), gap: mm(6), wMax: mm(50), spacing: { end: mm(150), edge: mm(200) },
  thicknesses: [5, 6, 8, 10].map(mm),
};
const rulesOf = (doc: SloydDocument): Rules => (doc.units.display === 'metric-mm' ? METRIC_RULES : IMPERIAL_RULES);

/** Auto thickness for TWO rows (fu 902, spec §4, C3): the largest of the list that is SOUND (`T ≤ 2w/7`: the equal wall and web
 *  each at least half the tenon); else the smallest. */
function twoRowThickness(across: number, r: Rules): number {
  return [...r.thicknesses].reverse().find((t) => t <= (2 * across) / 7 + EPS) ?? r.thicknesses[0]!;
}

/** One joint's steps 2–5 (fu 902): the thickness, each row's centre across per side (`[row][side]`, one row or two), the half-depths,
 *  the shared stops, the usable run, the count per row and the width. */
interface Layout { T: number; centres: [number, number][]; hs: [number, number]; stops: [number, number]; usable: number; N: number; W: number }

/** Auto thickness (spec §7.2, C1, builder check Q4): the largest of the list not more than a third of the across; else the
 *  smallest whose walls still fit; else the smallest (the joint then skips as too thin). */
function autoThickness(across: number, r: Rules): number {
  const third = [...r.thicknesses].reverse().find((t) => t <= across / 3 + EPS);
  return third ?? r.thicknesses.find((t) => across - t >= 2 * r.wall - EPS) ?? r.thicknesses[0]!;
}

/**
 * A world part's mortise centred at face coordinates (`x` along u, `y` along v) on face side `s` (`worldFaceSlot0`'s mortise
 * analogue: a mortise's `station` and `inset` are its CENTRE, inv 67), its flags chosen so the STORED mortise is canonical
 * (`'min'`): a part seen across an odd number of mirrors (`sideAt`) along `along` stores `station = U − x` from `'max'`, along the
 * third dimension `inset = V − y` from `'max'`, so the write-back's flag flip (`mirrorMortise`) lands on `'min'`. Along `face` the
 * face itself flips, which needs nothing here. Fields in `Mortise`'s declared order; blind, no step, tilt or twist.
 */
function worldMortise0(doc: SloydDocument, s: FaceSide, centre: { x: number; y: number }, size: { long: number; short: number; depth: number }, id: string): Mortise {
  const flipped = sideAt(doc, s.b.id) ? mirrorDim(s.b) : null;
  const across = positionAxisOf(s.face, s.along);
  return {
    id, face: s.face, from: s.from, along: s.along, alongFrom: flipped === s.along ? 'max' : 'min',
    station: flipped === s.along ? s.f.U - centre.x : centre.x,
    acrossFrom: flipped === across ? 'max' : 'min', inset: flipped === across ? s.f.V - centre.y : centre.y,
    long: size.long, short: size.short, depth: size.depth,
  };
}

/** A world part's mortises in its storage target's own form (`storedFaceForm`'s analogue; its own inverse). */
const storedMortiseForm = (doc: SloydDocument, b: Board, ms: Mortise[]): Mortise[] =>
  (sideAt(doc, b.id) ? ms.map((m) => mirrorMortise(m, mirrorDim(b))) : ms);

/** Two stored-form mortise lists equal to 1e-9 (planned values, inv 61's rule): the same flags, Domino mark, ends (fu 898) and tenon material (fu 900, C9), numbers within 1e-9. */
function agreeMortises(x: readonly Mortise[], y: readonly Mortise[]): boolean {
  const NUM = ['station', 'inset', 'long', 'short', 'depth'] as const;
  return x.length === y.length && x.every((m, i) => {
    const n = y[i]!;
    if (m.face !== n.face || m.from !== n.from || m.along !== n.along || m.alongFrom !== n.alongFrom || m.acrossFrom !== n.acrossFrom || m.domino !== n.domino || m.ends !== n.ends || m.material !== n.material) return false;
    return NUM.every((k) => Math.abs((m[k] as number) - (n[k] as number)) <= EPS);
  });
}

/** Fu 950 (single-row corner tiers spec, gate 2): two mortise axes in one part are SQUARE (perpendicular) or HEAD-ON (exactly
 *  opposed): the corners fu 947's tiers stagger. The ONE test, at `shopStagger`'s planned pair and clause (b)'s stored mortises. */
const squareOrHeadOn = (u: V3, v: V3): boolean => { const k = dot(u, v); return Math.abs(k) < 1e-9 || k <= -1 + 1e-9; };

/** A mortise's mouth centre in the world (its frame's `centre`, on the entry face, through `toWorld`: inv 44). */
const worldCentre = (b: Board, m: Mortise): V3 => {
  const c = mortiseFrame(b, m).centre;
  return toWorld(b, { length: c[0], width: c[1], thickness: c[2] }) as V3;
};

/** One planned mortise: its joint (index into `taken`), its side (0 = A, 1 = B), its pair index `k`, the face side, its centre
 *  on the face, its UNSHORTENED half-depth `h0` and its current `h` (the corner rule's), and its id (minted once); `domino` its
 *  bought size (fu 899), absent for shop-made; `material` its picked tenon material (fu 900), absent for `Same as the part`;
 *  `reuse` (fu 940) the id of the STORED spare mortise it re-uses (then `id` is that id and `h0` its depth less the clearance): a
 *  stored mortise, never appended, shortened or staggered. `long0` is the layout's width `W` and `long` the current one (fu 947: a
 *  narrowed joint's, from `width`, set with `h` and `x` at the top of every corner pass). */
interface Entry { joint: number; w: 0 | 1; k: number; row: 0 | 1; s: FaceSide; x: number; x0: number; y: number; h0: number; h: number; id: string; long0: number; long: number; short: number; domino?: DominoSize; ends?: 'round'; material?: string; reuse?: string }

/** An entry's world mortise at its current half-depth; a Domino entry's carries its mark and a picked entry its material (in
 *  `Mortise`'s declared order, the material last); a shop-made, unpicked one has NEITHER key (never `undefined`). */
const mortiseOf = (doc: SloydDocument, e: Entry, c: number): Mortise => {
  const m = worldMortise0(doc, e.s, { x: e.x, y: e.y }, { long: e.long, short: e.short, depth: e.h + c }, e.id);
  return { ...m, ...(e.domino ? { domino: e.domino } : {}), ...(e.ends ? { ends: e.ends } : {}), ...(e.material !== undefined ? { material: e.material } : {}) };
};

/** The first fault `after` ADDS to an existing miter slot, key kerf, face biscuit slot, rect tenon or round tenon of `before`
 *  (kind-level, `addedMortiseFaults`' rule; spec §7.2 C11: each by its own decider, `mortiseFaults` never widened), with the
 *  feature it belongs to, or null. */
function addedFeatureFault(before: Board, after: Board, bandTypes: SloydDocument['bandTypes']): { feature: LooseFeature; fault: string } | null {
  const slot = addedMiterSlotFaults(before, after, bandTypes);
  if (slot) return { feature: 'slot', fault: slot.fault };
  const kerf = addedMiterKeyFaults(before, after, bandTypes);
  if (kerf) return { feature: 'kerf', fault: kerf.fault };
  const face = addedBiscuitSlotFaults(before, after, bandTypes);
  if (face) return { feature: 'biscuit slot', fault: face.fault };
  for (const t of rectTenonsOf(before)) {
    const had = rectTenonFaults(before, t);
    const fault = rectTenonFaults(after, t).find((f) => !had.includes(f));
    if (fault) return { feature: 'tenon', fault };
  }
  for (const t of tenonsOf(before)) {
    const had = tenonFaults(before, t).map((x) => x.kind);
    const fault = tenonFaults(after, t).find((x) => !had.includes(x.kind));
    if (fault) return { feature: 'tenon', fault: fault.kind };
  }
  return null;
}

/**
 * Loose tenon the joints (spec §7.3) among world parts `ids`: the plan, or a whole-action refusal sentence. Pure; every refusal is
 * decided here, before any `edit()`. Per joint of `buttJoints` (a leaning part refuses, `buttLeaning`), in this order:
 * 1. a recognised loose pair already between the two parts (`looseAlreadyJoined`, judged FIRST so it names the joint before
 *    `faceBlocked`, which sees its mortises as `already joined`), then `faceBlocked` on either side (one 1/8" (3 mm) wall deep);
 * 2. the across (the contact's short side), `T` typed or Auto (`autoThickness`), skipped `looseTooThin` when the walls do not fit;
 * 3. per side `h` typed, else `min(1", extent − wall − c)` floored to the grid; skipped `looseTooShallow` under 3/8" (9 mm);
 * 4. the stops: `cutStops` over each side's run box `h + c` deep (band strips as BB's), `autoStopNeed` over the prism's corners at
 *    each run end, plus the end margin, ceiled to the grid (a region no stop clears: `looseInTheWay`); usable = run − stops;
 * 5. `N` typed or `round(run / spacing)` in 1..24, `W` typed or `min(2", (usable − (N−1)·g)/N)` floored; skipped `looseTooShort`
 *    when `W < 2T` or the row does not fit the usable run;
 * 6. tenon i's start `usable·(2i+1)/(2N) − W/2` from the usable run's start, rounded by `symmetricRound` in A's STORED frame
 *    (the butt planner's `flip` rule), B's mortise from the same world distance; centred EXACTLY across.
 * Then over every live joint together: 7. the corner rule (two planned mortises in one part that meet only each other and are
 * square: each shortened on that part to clear the other's ORIGINAL prism by `TOUCH`; HEAD-ON (opposed axes, facing mouths, fu 907):
 * both shortened evenly to floorGrid((D − 2c − TOUCH) / 2); still meeting, under 3/8", or neither square nor head-on SKIPS the later
 * joint, `looseWouldMeet`); 8. every planned mortise confirmed by `mortiseFaults` with every live new mortise on
 * its part, and every existing slot, kerf and tenon on the trial part by its own decider (an ADDED fault skips that joint,
 * `looseFaultReason`), until none faults; 9. the document rules; 10. the recogniser ASSERTION. A plan that tenons nothing has no
 * parts.
 *
 * `opts` (Loose tenon again, fu 901, spec §6; absent: byte for byte as before): `only` drops every other joint right after the
 * finder, before any skip (an unrelated joint in the selection is not looked at); `thicknessFor(j)` supplies `T` where the field is
 * Auto (a null return is Auto; a typed Thickness wins).
 *
 * DOMINOS (fu 899, Dominos spec §6): a joint's size is `opts.dominoFor(j)` when that returns a size or `null` (shop-made), else
 * (`undefined`, or no `dominoFor`) the field's. With a size, steps 2–5 read the table: `T`, `W` and `h = l/2` EXACT (never floored
 * to the grid; a typed Thickness, Width or Depth and `thicknessFor` are ignored, Count is honoured); step 3's check is the Domino's
 * own (C11): either part's extent along its mortise axis under `l/2 + c + wall` skips the joint, `dominoTooThin`. Step 7 never
 * shortens a Domino (C12): where it would, the later joint is skipped, `dominoWouldMeet` (`looseMeetsDomino` when the later joint is
 * shop-made and meets the earlier one's Dominos). Every planned mortise carries `domino`,
 * and `newTypes` lists the marked hardware type for each size used that no type is marked with yet (`applyLooseTenons` appends them
 * in the same document).
 */
export function looseTenonPlan(doc: SloydDocument, ids: readonly string[], f: LooseFields, opts?: LooseOpts): LoosePlan | string {
  return besideSplices(flatDocument(doc), ids, (j) => opts?.only?.(j) ?? true, (only) => planBest(doc, ids, f, { ...opts, only }));
}

function planBest(doc: SloydDocument, ids: readonly string[], f: LooseFields, opts: LooseOpts): LoosePlan | string {
  // Fu 953 (spec `2026-12-06-sloyd-corner-skip-readmit-design.md`; final review, the reverse-flow scan): the plan WITHOUT re-admission
  // is planned first (byte for byte as before fu 953); only when it skipped a joint whose blamer it later skipped (`would`) is the plan
  // WITH re-admission tried, and it is kept only when it joins MORE. A tie keeps the first: at an equal count re-admission only SWAPS
  // which joints survive (a re-admitted earlier joint winning a corner the first plan gave a later one), and a swapped table can do
  // worse later (Again on Auto: 2 joints where the first plan's table re-plans to 4). A refusal keeps the first. So one action never
  // joins fewer than the plan without re-admission, and differs from it only by joining more.
  const would = { readmit: false };
  const base = planPasses(doc, ids, f, opts, false, would);
  if (typeof base === 'string' || !would.readmit) return base;
  const more = planPasses(doc, ids, f, opts, true);
  return typeof more !== 'string' && more.joints > base.joints ? more : base;
}

/** `looseTenonPlan`'s passes (fu 942 I2) with re-admission on or off (fu 953); `would.readmit` is set when a plan without it would have re-admitted. */
function planPasses(doc: SloydDocument, ids: readonly string[], f: LooseFields, opts: LooseOpts | undefined, readmit: boolean, would?: { readmit: boolean }): LoosePlan | string {
  const first = planRetried(doc, ids, f, opts, false, readmit, would);
  // Fu 942 I2 (spec `2026-12-04-sloyd-loose-linked-double-rows-design.md`): on a Shape's union, step 7 may skip a joint that only
  // FAILS the depth check, while a square corner with a third joint pushed its mortise too shallow. When a Shape user is selected
  // and the plan skipped anything, step 7 is run again blaming the pair that SET the depth (`blameSetter`); the plan that joins MORE
  // is kept, a tie keeps the first. Neither greedy rule is best everywhere (measured: the second wins on turn-0 linked legs, the
  // first on some mixed-row quarter-turned subsets), so this never joins fewer than the first alone, and a plan with no Shape user
  // is byte for byte as before.
  if (typeof first === 'string' || first.skipped.length === 0) return first;
  if (!worldParts(doc).some((b) => b.shape !== undefined && ids.includes(b.id))) return first;
  const second = planRetried(doc, ids, f, opts, true, readmit, would);
  return typeof second !== 'string' && second.joints > first.joints ? second : first;
}

/** `planOnce` until settled: C10 (fu 902), an AUTO-doubled joint that steps 7–8 skip is planned again as one row, the whole plan
 *  re-run (each pass forces at least one more joint single, so this ends). */
function planRetried(doc: SloydDocument, ids: readonly string[], f: LooseFields, opts: LooseOpts | undefined, blameSetter: boolean, readmit: boolean, would?: { readmit: boolean }): LoosePlan | string {
  const single = new Set<string>();
  for (;;) {
    const retry: string[] = [];
    const p = planOnce(doc, ids, f, opts, single, retry, blameSetter, readmit, would);
    if (typeof p === 'string' || retry.length === 0) return p;
    for (const k of retry) single.add(k);
  }
}

/** The planner's options (see `looseTenonPlan`). */
type LooseOpts = {
  only?: (j: ButtJoint) => boolean; thicknessFor?: (j: ButtJoint) => number | null; dominoFor?: (j: ButtJoint) => DominoSize | null | undefined;
  materialFor?: (j: ButtJoint) => string | null | undefined; rowsFor?: (j: ButtJoint) => 1 | 2 | null;
  /** Again's per-joint ends (fu 898, C5): `'round'` or `null` (square); `undefined` the field's. */
  endsFor?: (j: ButtJoint) => 'round' | null | undefined;
  /** World part ids on which a later Domino joint is never STAGGERED (fu 932 M3): Add apron's Shape-user legs, which it plans
   *  standing alone (`plainOf`) but whose mortises every link-mate shares. A part whose storage another WORLD part shares is never
   *  staggered on either; this names the ones the planner cannot see as shared. */
  noStagger?: ReadonlySet<string>;
  /** World part ids on which the FACE RULE applies (fu 936, Domino linked faces spec): a planned Domino entering one of the part's
   *  `thickness` faces is offset along its run by `ceilGrid(W + TOUCH)` whenever that fits the usable run (a FIXED shift, set before
   *  step 7 and kept through every skip; else centred), so every link-mate's faces agree whatever the order. Add apron passes its
   *  Shape-user legs (which it plans standing alone); every Shape user the planner itself unions (fu 938) takes the rule too,
   *  without being named here. A SHOP-MADE joint typed Rows 2 takes it on a Shape user only (fu 951 A), never on a part named
   *  here alone. */
  offsetFaces?: ReadonlySet<string>;
  /** Again's per-joint FACE PLACEMENT (fu 957), read beside `rowsFor` (Rows Auto only). Signature `(j, centred)`: `centred[w]` is
   *  joint `j`'s mortises on `j.sides[w].b` at step 6's CENTRED station (`x0`, full width `long0`), built on the document planned (Again's
   *  stripped trial). ASKING SCOPE: asked once per pass, only for a SHOP-MADE joint with an entry on a `thickness` face of a Shape user (the only
   *  joints the face rule can move); never for a Domino, nor for a joint with no such entry (a width-face joint's narrowing comes from
   *  its linked set, not its own placement: it stays a set candidate). `false` (the answer calls it CENTRED) plans the joint as before
   *  fu 951: never face-ruled, never in a linked set; `true` or `undefined` as the planner otherwise would. Again answers with
   *  `faceOffset`, the ONE measure. */
  faceRuleFor?: (j: ButtJoint, centred: readonly [readonly Mortise[], readonly Mortise[]]) => boolean | undefined;
};

/**
 * Fu 957 (Again keeps each joint's face placement): whether joint `j`'s STORED mortises (`stored[w]` on `j.sides[w].b`) are
 * FACE-OFFSET against the planner's CENTRED ones (`centred[w]`, as `faceRuleFor` is handed them): the ONE measure. Per side, the MEAN
 * of the stored mouth centres read ALONG the run (the centred mortise's `long` axis, the face rule's axis; never across, so rows do not
 * count) against the MEAN of the centred ones, equal within 1e-9: CLOSED FORM and exact (fix round 1). A face-rule shift moves every
 * station by one amount, so it moves the mean; a symmetric layout of ANY count has its mean at the centre, so a stored layout of
 * another count (a typed Count, re-planned at Auto) still reads centred. The joint is offset when ANY side is. A side with no stored
 * mortises is never offset; one with stored mortises and no centred one is offset (nothing to compare: the planner's own rule stands).
 * Again hands it the joint's OWN recognised halves (`looseTenonJoints`' pairs), all of the contact's old mortises when none is recognised:
 * a Shape user carries every corner's mortises, and another joint's half inside this contact would move the mean (fu 957 final review).
 * Read from stored geometry only: never `mortiseFaults`, never a second plan.
 */
export function faceOffset(j: ButtJoint, stored: readonly (readonly Mortise[])[], centred: readonly (readonly Mortise[])[]): boolean {
  return j.sides.some((s, w) => {
    const ms = stored[w] ?? [];
    if (ms.length === 0) return false;
    const cs = centred[w] ?? [];
    if (cs.length === 0) return true;
    const axis = mortiseFrame(s.b, cs[0]!).long;
    const mean = (xs: readonly Mortise[]) => xs.reduce((n, m) => n + dot(mortiseFrame(s.b, m).centre, axis), 0) / xs.length;
    return Math.abs(mean(ms) - mean(cs)) > 1e-9;
  });
}

/**
 * Fu 849: why an end ↔ end joint `j` is skipped for its links, or null. A Shape's users share their mortises, and one cut in an END nothing
 * meets is an open slot in plain sight: so every user, by its stored place, must have a joint of its own in `found` at that stored end.
 */
function openLinkedEnd(doc: SloydDocument, flat: FlatDocument, found: readonly ButtJoint[], j: ButtJoint): string | null {
  const storedEnd = (s: FaceSide) => (sideAt(doc, s.b.id) && mirrorDim(s.b) === 'length' ? (s.from === 'min' ? 'max' : 'min') : s.from);
  const place = (b: Board, end: string) => `${storageKey(doc, b.id) ?? b.id}/${end}`;
  const met = new Set(found.flatMap((x) => x.sides.filter((s) => s.face === 'length').map((s) => place(s.b, storedEnd(s)))));
  for (const s of j.sides) {
    const open = s.b.shape === undefined ? undefined : flat.boards.find((b) => b.shape === s.b.shape && !met.has(place(b, storedEnd(s))));
    if (open) return looseOpenLinkedEnd(s.b.name, open.name);
  }
  return null;
}

/** One pass of `looseTenonPlan`: joints keyed in `single` plan ONE row on Auto; an Auto-doubled joint skipped at step 7 or 8 has its
 *  key pushed on `retry` (C10). */
function planOnce(doc: SloydDocument, ids: readonly string[], f: LooseFields, opts: LooseOpts | undefined, single: ReadonlySet<string>, retry: string[], blameSetter: boolean, readmit: boolean, would?: { readmit: boolean }): LoosePlan | string {
  if (f.count !== null && !(Number.isInteger(f.count) && f.count >= 1 && f.count <= LOOSE_COUNT_MAX)) return LOOSE_COUNT;
  const flat = flatDocument(doc);
  const found = buttJoints(flat, ids);
  // `buttJoints`' only refusal is a leaning part in an offered joint, in BISCUIT words: re-said in this action's own words.
  if (typeof found === 'string') {
    const lean = flat.boards.find((b) => ids.includes(b.id) && leans(b) && offAxisWords(b, buttLeaning(b.name)) === found);
    if (!lean) throw new Error(`looseTenonPlan: buttJoints refused for a reason other than a lean: ${found}`);
    return offAxisWords(lean, looseLeaning(lean.name));
  }
  if (found.length === 0) return LOOSE_NO_JOINT;
  const joints = opts?.only ? found.filter(opts.only) : found;
  const r = rulesOf(doc);
  const c = mortiseClearance(doc.units);
  const floorGrid = (x: number) => Math.floor(x * r.per + 1e-9) / r.per;
  const ceilGrid = (x: number) => Math.ceil(x * r.per - 1e-9) / r.per;
  const roundGrid = (x: number) => Math.round(x * r.per) / r.per;
  const pairKey = (x: string, y: string) => [x, y].sort().join('\u0000');
  const storedPairs = looseTenonJoints(flat);
  const already = new Set(storedPairs.map((lj) => pairKey(flat.boards[lj.a]!.id, flat.boards[lj.b]!.id)));

  const skipped: LoosePlan['skipped'] = [];
  const skippedIds: [string, string][] = [];
  const taken: ButtJoint[] = [];
  const entries: Entry[] = [];
  /** Per taken joint, the stagger's bounds (fu 932 M3): the least and greatest shift along A's run (the step-6 `from` measure) that
   *  keeps every station inside the usable run, its stops kept. */
  const runBounds = new Map<number, { lo: number; hi: number; flip: boolean }>();
  /** The STAGGER per taken joint (fu 932 M3, Domino corner stagger spec): a later Domino joint's shift along A's run, on the grid;
   *  absent = 0. Cleared by every skip (the rule re-runs from unshifted stations, as from unshortened depths). */
  const shift = new Map<number, number>();
  /** The FACE RULE's shifts (fu 936): per joint, set once before step 7, never cleared by a skip (they depend on no other joint). */
  const fixedShift = new Map<number, number>();
  /** Fu 951 B (linked corner stagger spec): a linked SET's one narrowed width (joint → W'), set once before the face rule, never
   *  cleared by a skip (it depends only on the set's own runs). Absent = not narrowed by its set. */
  const fixedWidth = new Map<number, number>();
  /** The taken joints planned with two rows on Auto (C10). */
  const autoDoubled = new Set<number>();
  /** Fu 947 (shop-made corner stagger spec): the taken joints whose Rows are TYPED 2 (the shop-made stagger's gate), and those whose
   *  width is Auto (the only ones that may be narrowed). */
  const typed2 = new Set<number>();
  const autoWidth = new Set<number>();
  /** Fu 947: a NARROWED joint's width (joint → W'); absent = its layout's `W`. Cleared by every skip, with `shift`. */
  const width = new Map<number, number>();
  const skipJoint = (j: ButtJoint, reason: string) => { skipped.push({ a: j.sides[0].b.name, b: j.sides[1].b.name, reason }); skippedIds.push([j.a, j.b]); };
  // Fu 940 (spec `2026-12-04-sloyd-loose-mix-linked-design.md`): a side on a union Shape user may carry SPARE mortises at its contact
  // (the union's copy of a mate's joint): `looseOldMortises`' candidates there, less every one PAIRED ON THAT WORLD PART (a Shape
  // mortise paired on one user is still spare on another). `faceBlocked` (never widened) judges the side without them; the match is
  // decided after the face rule (below).
  const claimed = claimedMortises(flat);
  const paired = new Set(storedPairs.flatMap((lj) => lj.pairs.flatMap((p) => [`${flat.boards[lj.a]!.id}\u0000${p.ma}`, `${flat.boards[lj.b]!.id}\u0000${p.mb}`])));
  const candsOf = new Map<number, [Mortise[], Mortise[]]>();
  for (const j of joints) {
    const [A, B] = j.sides;
    if (already.has(pairKey(j.a, j.b))) { skipJoint(j, looseAlreadyJoined); continue; }
    const open = j.kind === 'end-end' ? openLinkedEnd(doc, flat, found, j) : null;
    if (open) { skipJoint(j, open); continue; }
    const spares = j.sides.some((s) => s.b.shape !== undefined) ? looseOldMortises(j, claimed) : null;
    const cands = j.sides.map((s, w) => (spares && s.b.shape !== undefined
      ? spares[w]!.filter((m) => !paired.has(`${s.b.id}\u0000${m.id}`)) : [])) as [Mortise[], Mortise[]];
    const without = (s: FaceSide, ms: readonly Mortise[]): FaceSide => (ms.length === 0 ? s
      : { ...s, b: withMortises(s.b, mortisesOf(s.b).filter((m) => !ms.some((x) => x.id === m.id))) });
    const blocked = faceBlocked(without(A, cands[0]), r.wall, doc.bandTypes) ?? faceBlocked(without(B, cands[1]), r.wall, doc.bandTypes);
    if (blocked) { skipJoint(j, blocked); continue; }
    // The joint's Domino size, or null (shop-made): `dominoFor`'s answer unless it is `undefined`, then the field's.
    const asked = opts?.dominoFor?.(j);
    const size = asked === undefined ? f.domino : asked;
    const dims = size ? dominoDims(size) : null;
    // The joint's tenon material (fu 900): `materialFor`'s answer unless it is `undefined`, then the field's; null writes none.
    const askedM = opts?.materialFor?.(j);
    const material = askedM === undefined ? f.material : askedM;
    // The joint's ends (fu 898): `endsFor`'s answer unless it is `undefined`, then the field's; round only on a shop-made joint (C9).
    const askedE = opts?.endsFor?.(j);
    const round = !size && (askedE === undefined ? f.ends ?? null : askedE) === 'round';
    // Steps 2–5 for one or two rows (fu 902, doubled loose tenons spec §3–§4): the layout, or why not.
    const across = A.q[1] - A.q[0];
    const layout = (rows: 1 | 2): Layout | { why: string } => {
      // 2. Thickness. One row: centred exactly across (BB C4). Two rows (§3): symmetric, `c` from each across edge of the shared
      // span, on the grid, nearest equal wall and web. A Domino's thickness is the table's, exact, and wins.
      const T = dims ? dims.thickness : f.thickness ?? opts?.thicknessFor?.(j) ?? (rows === 1 ? autoThickness(across, r) : twoRowThickness(across, r));
      let centres: [number, number][];
      if (rows === 1) {
        if (across - T < 2 * r.wall - EPS) {
          return { why: size ? dominoAcrossTooThin(size, T + 2 * r.wall, doc.units) : looseTooThin(T, T + 2 * r.wall, doc.units) };
        }
        centres = [[(A.q[0] + A.q[1]) / 2, (B.q[0] + B.q[1]) / 2]];
      } else {
        const { web } = rowConsts(doc.units);
        const c2 = rowDistance(T / 2 + r.wall, webBound(across, T, web), across, r.per, across / 3 - T / 6);
        if (c2 === null) {
          const need = ceilGrid(rowsNeed(T, r.wall, web, r.per));
          return { why: size ? dominoTooThinRows(size, need, doc.units) : looseTooThinRows(T, need, doc.units) };
        }
        // Rows labelled by WORLD place (`buttLayout`'s rule): row 0 sits `c` from side A's q0 edge; a side whose v runs against
        // A's finds that place `c` from its own q1 edge.
        const at = (s: FaceSide, row: 0 | 1) => ((row === 0) === (dot(s.v, A.v) >= 0) ? s.q[0] + c2 : s.q[1] - c2);
        centres = ([0, 1] as const).map((row) => [at(A, row), at(B, row)] as [number, number]);
      }
      // 3. Half-depths, per side. A Domino's is `l/2` on both, exact, and its own check (C11): either part's extent along its
      // mortise axis must hold `l/2 + c` and a wall.
      let hs: [number, number];
      if (size && dims) {
        const h = dims.length / 2;
        const thin = j.sides.find((s) => s.b[s.face] < h + c + r.wall - EPS);
        if (thin) return { why: dominoTooThin(thin.b.name, size, h + c + r.wall, doc.units) };
        hs = [h, h];
      } else {
        hs = j.sides.map((s) => f.depth ?? floorGrid(Math.min(r.hMax, s.b[s.face] - r.wall - c))) as [number, number];
        const shallow = hs.findIndex((h) => h < r.hMin - EPS);
        if (shallow >= 0) {
          // Typed Depth: the number is the cause; Auto: the part's own extent is (fu 906 B).
          return { why: f.depth !== null ? looseTypedTooShallow(f.depth, r.hMin, doc.units) : looseTooShallow(j.sides[shallow]!.b.name, r.hMin + r.wall + c, doc.units) };
        }
      }
      // 4. Stops, per row; with two, the LARGER at each end, so both rows share one run (§3).
      const depthOf = (s: Side) => hs[j.sides.indexOf(s as FaceSide)]! + c;
      const corner: FoundCorner = { sides: j.sides, first: 0 };
      const strips = (s: Side) => bandRegions(s.b, doc.bandTypes).flatMap((x) => (x.region ? [x.region] : []));
      const stops: [number, number] = [0, 0];
      for (const row of centres) {
        const y0 = (s: Side) => { const k = j.sides.indexOf(s as FaceSide); if (k < 0) throw new Error('looseTenonPlan: a side that is not the joint\'s'); return row[k]! - T / 2; };
        const pts = (s: Side, _sigma: 1 | -1) => boxEnd(y0(s), T, depthOf(s));
        const cuts = cutStops(corner, (s) => runBox(s, y0(s), T, depthOf(s)), pts, strips);
        if ('blocked' in cuts) return { why: looseInTheWay(cuts.blocked) };
        for (const w of [0, 1] as const) stops[w] = Math.max(stops[w], ceilGrid(autoStopNeed(corner, w, cuts.cutStop, pts) + r.margin));
      }
      const run = A.r[1] - A.r[0];
      const usable = run - stops[0] - stops[1];
      // 5. Count and width (per row).
      const N = f.count ?? Math.min(LOOSE_COUNT_MAX, Math.max(1, Math.round(run / (j.kind.startsWith('end') ? r.spacing.end : r.spacing.edge))));
      const W = dims ? dims.width : f.width ?? floorGrid(Math.min(r.wMax, (usable - (N - 1) * r.gap) / N));
      if (W < 2 * T - EPS || N * W + (N - 1) * r.gap > usable + EPS) {
        // A typed Count names the count (as `buttTooShortFor`); otherwise the run against one tenon's need: the stops plus the
        // least width (twice the thickness, or a typed Width; a Domino's own width) (fu 906 C).
        // A Domino is named (fu 919's rule): its need is the stops plus its own width.
        if (size && dims) return { why: f.count !== null ? dominoTooShortFor(N, size) : dominoTooShort(size, run, stops[0] + stops[1] + dims.width, doc.units) };
        return { why: f.count !== null ? looseTooShortFor(N) : looseTooShort(run, stops[0] + stops[1] + Math.max(2 * T, f.width ?? 0), doc.units) };
      }
      return { T, centres, hs, stops, usable, N, W };
    };
    // The rows: `rowsFor`'s or the field's, typed (never a fallback, C7); Auto (§4) tries two on a THICK joint whose two-row
    // thickness is SOUND, and on any failure plans the single row today's planner would (C10).
    const typed = opts?.rowsFor?.(j) ?? f.rows ?? null;
    let lay: Layout | { why: string };
    if (typed !== null) lay = layout(typed);
    else if (single.has(pairKey(j.a, j.b))) lay = layout(1);
    else {
      const T2 = dims ? dims.thickness : f.thickness ?? opts?.thicknessFor?.(j) ?? twoRowThickness(across, r);
      const two = across >= rowConsts(doc.units).thick - EPS && T2 <= (2 * across) / 7 + EPS ? layout(2) : null;
      lay = two !== null && !('why' in two) ? two : layout(1);
    }
    if ('why' in lay) { skipJoint(j, lay.why); continue; }
    const { T, centres, hs, stops, usable, N, W } = lay;
    // 6. Starts from the usable run's start, rounded in A's STORED frame (a mirrored A along the run reads it from the other end).
    const joint = taken.push(j) - 1;
    if (cands[0].length > 0 || cands[1].length > 0) candsOf.set(joint, cands);
    if (typed === null && centres.length === 2) autoDoubled.add(joint);
    if (typed === 2) typed2.add(joint);
    if (!size && f.width === null) autoWidth.add(joint);
    const flip = sideAt(doc, A.b.id) && mirrorDim(A.b) === A.along;
    const exact = Array.from({ length: N }, (_, i) => (usable * (2 * i + 1)) / (2 * N) - W / 2);
    const rounded = symmetricRound(usable, exact, W, roundGrid);
    // The stagger's bounds (fu 932 M3): every station's `from` stays in [stops0, run − stops1 − W] (the usable run, as step 6 placed it).
    const froms = rounded.map((t) => (flip ? A.r[1] - stops[1] - t - W : A.r[0] + stops[0] + t) - A.r[0]);
    runBounds.set(joint, { lo: stops[0] - Math.min(...froms), hi: A.r[1] - A.r[0] - stops[1] - W - Math.max(...froms), flip });
    rounded.forEach((t, k) => {
      const x0 = flip ? A.r[1] - stops[1] - t - W : A.r[0] + stops[0] + t;
      const from = x0 - A.r[0];
      centres.forEach((row, ri) => {
        j.sides.forEach((s, w) => {
          const sx0 = s.dir === 1 ? s.r[0] + from : s.r[1] - from - W;
          const e: Entry = { joint, w: w as 0 | 1, k, row: ri as 0 | 1, s, x: sx0 + W / 2, x0: sx0 + W / 2, y: row[w]!, h0: hs[w]!, h: hs[w]!, id: nextId(), long0: W, long: W, short: T };
          entries.push({ ...e, ...(size ? { domino: size } : {}), ...(round ? { ends: 'round' as const } : {}), ...(material !== null ? { material } : {}) });
        });
      });
    });
  }

  const world0 = worldParts(doc);
  const byId = new Map(world0.map((b) => [b.id, b]));
  const live = new Set(taken.map((_, k) => k));
  const nameOfJoint = (k: number) => `${taken[k]!.sides[0].b.name} – ${taken[k]!.sides[1].b.name}`;
  /** Fu 953: per joint skipped for a re-admittable cause (`Corner.readmit`), the earlier joint it was skipped for. One pass only. */
  const blamedBy = new Map<number, number>();
  /** Skip joint `k`. `blamer` (fu 953): the earlier PLANNED joint that was `k`'s only cause; `k` is re-admitted when it is skipped.
   *  Every skip that re-admits does so for joints LATER than the one it drops (`blamer < k`), so `live`, read with lower joints more
   *  significant, only decreases: the step 7–8 loop ends. */
  const skipTaken = (k: number, reason: string, blamer?: number) => {
    if (blamer !== undefined && blamer >= k) throw new Error(`fu 953: a re-admittable skip of joint ${k} blames ${blamer}, not an earlier joint`);
    if (autoDoubled.has(k)) retry.push(pairKey(taken[k]!.a, taken[k]!.b));
    live.delete(k); skipJoint(taken[k]!, reason);
    if (blamer !== undefined) blamedBy.set(k, blamer);
    for (const [j, by] of [...blamedBy]) {
      if (by !== k) continue;
      blamedBy.delete(j);
      // Off (the first plan, `looseTenonPlan`): only record that re-admission would have fired.
      if (!readmit) { if (would) would.readmit = true; continue; }
      live.add(j);
      let i = skippedIds.length - 1;
      while (i >= 0 && !(skippedIds[i]![0] === taken[j]!.a && skippedIds[i]![1] === taken[j]!.b)) i -= 1;
      if (i < 0) throw new Error(`fu 953: re-admitted joint ${j} has no skip to withdraw`);
      skippedIds.splice(i, 1); skipped.splice(i, 1);
    }
    shift.clear(); width.clear();
  };
  const onPart = () => {
    const m = new Map<string, Entry[]>();
    for (const e of entries) if (live.has(e.joint)) { const t = targetOf(e.s.b.id); m.set(t, [...(m.get(t) ?? []), e]); }
    return m;
  };
  // Fu 938 (spec `2026-12-02-sloyd-loose-linked-legs-design.md`): the planned entries are judged per STORAGE TARGET. A world part
  // linked as a SHAPE is one target with every other user of its Shape, judged on ONE representative (the Shape's
  // first world user): every geometric field of a linked part is shared (inv 45), so what holds on the representative holds on every
  // user. Each entry's mortise is carried into the representative's frame through the stored form (`mOn`); exact twins (one stored
  // mortise planned by two joints) count once. Any other part is its own target, as before.
  const unionShape = (b: Board): string | undefined => b.shape;
  const targetOf = (id: string): string => { const sh = unionShape(byId.get(id)!); return sh === undefined ? id : `shape:${sh}`; };
  const targetBoard = (key: string): Board => byId.get(key) ?? world0.find((w) => `shape:${w.shape}` === key)!;
  const shared = (b: Board) => unionShape(b) !== undefined;
  /** Entry `e`'s mortise on board `b` (its own part, or its Shape's representative: through the stored form, its own inverse). */
  const mOn = (b: Board, e: Entry): Mortise => {
    const m = mortiseOf(doc, e, c);
    return b.id === e.s.b.id ? m : storedMortiseForm(doc, b, storedMortiseForm(doc, e.s.b, [m]))[0]!;
  };
  const twins = (x: Mortise, y: Mortise) => agreeMortises([{ ...x, id: '' }], [{ ...y, id: '' }]);
  /** `es` on target board `b`, an exact twin of an earlier entry dropped (a Shape target only; elsewhere every entry). */
  const uniq = (b: Board, es: readonly Entry[]): Entry[] => {
    if (!shared(b)) return [...es];
    const out: Entry[] = [];
    for (const e of es) if (!out.some((x) => twins(mOn(b, x), mOn(b, e)))) out.push(e);
    return out;
  };
  // A re-used entry (fu 940) IS a stored mortise: never appended.
  const withNew = (b: Board, es: readonly Entry[]) => withMortises(b, [...mortisesOf(b), ...uniq(b, es.filter((e) => !e.reuse)).map((e) => mOn(b, e))]);
  const meets = (b: Board, e: Entry) => mortiseFaults(b, mOn(b, e), doc.bandTypes).includes('meets');

  // The parts no stagger is tried on (the spec's linked-legs ruling): any world part whose storage another world part shares (a
  // Shape's users, a definition's copies), and `opts.noStagger`'s.
  const sharedKey = (b: Board) => (b.shape !== undefined ? `shape:${b.shape}` : `key:${storageKey(doc, b.id) ?? b.id}`);
  const keyCount = new Map<string, number>();
  for (const b of world0) keyCount.set(sharedKey(b), (keyCount.get(sharedKey(b)) ?? 0) + 1);
  /** Whether another world part shares `b`'s storage (a Shape's users, a definition's copies). */
  const storageShared = (b: Board) => (keyCount.get(sharedKey(b)) ?? 0) > 1;
  // Fu 959: TWINS, the joints at one stored contact of one stored part that several world copies of a definition share (a Shape's
  // users go through the union instead). The contact is compared in the STORED frame: its rectangle (`r` along u, `q` along v) as a
  // depthless mortise through `worldMortise0` and `storedMortiseForm`, so a MIRRORED copy's reflected face coordinates read as the
  // stored ones (final review C1); flags exact, numbers within 1e-6. Classes by union-find, each rooted at its least joint.
  const twinRoot = taken.map((_, k) => k);
  const classOf = (k: number): number => (twinRoot[k] === k ? k : (twinRoot[k] = classOf(twinRoot[k]!)));
  {
    const seen: { key: string; m: Mortise; k: number }[] = [];
    const near = (x: number, y: number) => Math.abs(x - y) <= 1e-6;
    taken.forEach((j, k) => j.sides.forEach((s) => {
      if (s.b.shape !== undefined || !storageShared(s.b)) return;
      const m = storedMortiseForm(doc, s.b, [worldMortise0(doc, s, { x: (s.r[0] + s.r[1]) / 2, y: (s.q[0] + s.q[1]) / 2 }, { long: s.r[1] - s.r[0], short: s.q[1] - s.q[0], depth: 0 }, 'twin')])[0]!;
      const key = storageKey(doc, s.b.id) ?? s.b.id;
      const o = seen.find((x) => x.key === key && x.m.face === m.face && x.m.from === m.from && x.m.along === m.along && x.m.alongFrom === m.alongFrom
        && x.m.acrossFrom === m.acrossFrom && near(x.m.station, m.station) && near(x.m.inset, m.inset) && near(x.m.long, m.long) && near(x.m.short, m.short));
      if (!o) { seen.push({ key, m, k }); return; }
      const [a, b] = [classOf(o.k), classOf(k)];
      if (a !== b) twinRoot[Math.max(a, b)] = Math.min(a, b);
    }));
  }
  /** Fu 959: the first live joint (in joint order) one of whose twins is skipped, with that twin; null when every class is whole. */
  const partTwin = (): { k: number; gone: number } | null => {
    for (const k of [...live].sort((x, y) => x - y)) {
      const gone = taken.findIndex((_, j) => j !== k && !live.has(j) && classOf(j) === classOf(k));
      if (gone >= 0) return { k, gone };
    }
    return null;
  };
  // Fu 957: the joints Again's answer (`faceRuleFor`) calls CENTRED, asked once per pass each with its centred mortises (step 6's `x0`, before
  // any shift), only within the option's asking scope (shop-made, an entry on a Shape user's `thickness` face): planned as before
  // fu 951, never face-ruled (`faceRuled`) and never in a linked set (`linkedSets`).
  const asStored = new Set<number>();
  if (opts?.faceRuleFor) {
    for (const [k, j] of taken.entries()) {
      const es = entries.filter((e) => e.joint === k);
      if (es.some((e) => e.domino !== undefined) || !es.some((e) => e.s.face === 'thickness' && e.s.b.shape !== undefined)) continue;
      const centred = ([0, 1] as const).map((w) => es.filter((e) => e.w === w).map((e) => mortiseOf(doc, { ...e, x: e.x0, long: e.long0 }, c))) as [Mortise[], Mortise[]];
      if (opts.faceRuleFor(j, centred) === false) asStored.add(k);
    }
  }

  /** A definition's copy (shared storage, no Shape): fu 951 B's linked sets and the face rule leave a joint on one alone (a non-goal;
   *  at least master's plan, fu 951 final review).
   *  Fu 947's tier 1 may shift a later joint into a definition's storage, as on master: every copy then gets the same mortises, and
   *  where the copies would disagree the whole action is refused by the link post-condition (fu 951 C: the Q6 gate is gone). */
  const definitionShared = (b: Board) => storageShared(b) && b.shape === undefined;
  const unstaggered = (b: Board) => storageShared(b) || (opts?.noStagger?.has(b.id) ?? false);

  /** An axis-aligned box (the part's own frame) of a mortise's mouth and bottom corners. */
  type Box = { min: V3; max: V3 };
  const boxOf = (b: Board, m: Mortise): Box => boxOfPoints([...mortiseFrame(b, m).mouth, ...mortiseFrame(b, m).bottom]);
  const boxOfPoints = (pts: readonly V3[]): Box => {
    return {
      min: [0, 1, 2].map((i) => Math.min(...pts.map((pt) => pt[i]!))) as V3,
      max: [0, 1, 2].map((i) => Math.max(...pts.map((pt) => pt[i]!))) as V3,
    };
  };
  /**
   * The STAGGER (fu 932 M3, Domino corner stagger spec "The shift"): the least shift `s` along later joint `L`'s run (step 6's `from`
   * measure, on the grid) that moves every one of `L`'s mortises on part `b` clear of every OTHER mortise there — `b`'s stored ones and
   * the other live joints' planned ones at their current depth — by TOUCH, with every station inside the usable run; null when none
   * does, or when a blocker is tilted or the run is not along one of `b`'s axes. CLOSED FORM: each blocker whose section across the
   * run overlaps an entry's forbids an open interval of `s`; the candidates are 0 and each interval's ends rounded outward to the
   * grid; the least `|s|` allowed wins, a tie going UP the world when the run has a vertical component, else toward A's run start.
   * `mortiseFaults` (step 8) still confirms.
   */
  /** Entry `e`'s run on part `b` (in `b`'s frame): `i` the axis it runs along, `sign` its direction per unit of `s`, and `prefer` the
   *  tie's sign of `s` — up the world when the run climbs or falls, else toward A's run start IN ITS STORED FRAME (a negative `s`; a
   *  positive one when A is mirrored along the run, step 6's `flip`; fu 932 M3 final review M5). Null off `b`'s axes. */
  const runOn = (e: Entry, b: Board): { i: number; sign: number; prefer: number; vertical: boolean } | null => {
    // Through `mOn` (fu 951 D): on a Shape target `b` is the representative, in whose frame another user's entry is read. On the
    // entry's own part `mOn` is `mortiseOf`.
    const c0 = mortiseFrame(b, mOn(b, e)).centre;
    const c1 = mortiseFrame(b, mOn(b, { ...e, x: e.x + e.s.dir })).centre;
    const u = [c1[0] - c0[0], c1[1] - c0[1], c1[2] - c0[2]];
    const i = [0, 1, 2].reduce((a, k) => (Math.abs(u[k]!) > Math.abs(u[a]!) ? k : a), 0);
    if (Math.abs(Math.abs(u[i]!) - 1) > 1e-9) return null;
    const up = toWorld(b, { length: c0[0] + u[0]!, width: c0[1] + u[1]!, thickness: c0[2] + u[2]! })[1]! - toWorld(b, { length: c0[0], width: c0[1], thickness: c0[2] })[1]!;
    const prefer = Math.abs(up) > 1e-9 ? Math.sign(up) : runBounds.get(e.joint)!.flip ? 1 : -1;
    return { i, sign: Math.sign(u[i]!), prefer, vertical: Math.abs(up) > 1e-9 };
  };
  /** Joint `L`'s stagger bounds: `runBounds`', widened by `d = (W − W') / 2` each way when it is NARROWED (fu 947: each station keeps
   *  its centre, so its start moves in by `d` and may move `d` further either way), by fu 947's tiers or its linked set (fu 951 B). */
  const boundsOf = (L: number): { lo: number; hi: number; flip: boolean } => {
    const rb = runBounds.get(L)!;
    const w = width.get(L) ?? fixedWidth.get(L);
    if (w === undefined) return rb;
    const d = (entries.find((e) => e.joint === L)!.long0 - w) / 2;
    return { ...rb, lo: rb.lo - d, hi: rb.hi + d };
  };
  /** `staggerOf`, telling a TILTED blocker (no offset is computed past one) from no room (`null`): fu 948 words the two apart.
   *  Fu 951 D: `b` may be a Shape target's representative; its entries are found by TARGET (`targetOf`) and every box is read in its
   *  frame through `mOn` (on a part that is its own target both are as before). `blocks` (fu 951 B's test (ii)), when given, keeps
   *  only the blockers it accepts for each of `L`'s entries: a stored mortise (`by` absent) or another entry's planned one (`by`). */
  const staggerProbe = (L: number, b: Board, blocks?: (mine: Entry, other: Mortise, by?: Entry) => boolean): number | null | 'tilted' => {
    const on = onPart().get(targetOf(b.id)) ?? [];
    const mine = on.filter((e) => e.joint === L);
    if (mine.length === 0) return null;
    const others = [
      ...mortisesOf(b).map((m) => ({ m, tilted: (m.tiltAlong ?? 0) !== 0 || (m.tiltAcross ?? 0) !== 0, by: undefined as Entry | undefined })),
      ...on.filter((e) => e.joint !== L).map((e) => ({ m: mOn(b, e), tilted: false, by: e as Entry | undefined })),
    // Every PIECE `meets` judges (final review I1): a stepped mortise's step piece blocks too.
    ].flatMap(({ m, tilted, by }) => mortisePieceCorners(b, m).map((pts) => ({ box: boxOfPoints(pts), tilted, by, m })));
    const run = runOn(mine[0]!, b);
    if (!run) return null;
    const { i, sign, prefer } = run;
    const forbidden: [number, number][] = [];
    for (const e of mine) {
      const eb = boxOf(b, mOn(b, e));
      const half = (eb.max[i]! - eb.min[i]!) / 2;
      const centre = (eb.max[i]! + eb.min[i]!) / 2;
      for (const o of others) {
        if (blocks && !blocks(e, o.m, o.by)) continue;
        const across = [0, 1, 2].filter((k) => k !== i).every((k) => eb.max[k]! > o.box.min[k]! - TOUCH + 1e-9 && eb.min[k]! < o.box.max[k]! + TOUCH - 1e-9);
        if (!across) continue;
        if (o.tilted) return 'tilted';
        const lo = (o.box.min[i]! - TOUCH - half - centre) * sign;
        const hi = (o.box.max[i]! + TOUCH + half - centre) * sign;
        forbidden.push([Math.min(lo, hi), Math.max(lo, hi)]);
      }
    }
    const { lo, hi } = boundsOf(L);
    const allowed = (x: number) => x >= lo - 1e-9 && x <= hi + 1e-9 && forbidden.every(([a, z]) => !(x > a + 1e-9 && x < z - 1e-9));
    const cands = [0, ...forbidden.flatMap(([a, z]) => [floorGrid(a), ceilGrid(z)])].filter(allowed);
    if (cands.length === 0) return null;
    const rank = (x: number) => (Math.sign(x) === prefer ? 0 : 1);
    cands.sort((x, y) => (Math.abs(Math.abs(x) - Math.abs(y)) > 1e-9 ? Math.abs(x) - Math.abs(y) : rank(x) - rank(y)));
    return cands[0]!;
  };
  const staggerOf = (L: number, b: Board): number | null => { const x = staggerProbe(L, b); return x === 'tilted' ? null : x; };
  // A stored mortise's joint, `A – B`, from the recognised loose pairs; else undefined (an unpaired mortise).
  const storedJointName = (b: Board, m: Mortise | undefined): string | undefined => {
    if (!m) return undefined;
    for (const j of storedPairs) {
      const [pa, pb] = [flat.boards[j.a]!, flat.boards[j.b]!];
      if ((pa.id === b.id && j.pairs.some((x) => x.ma === m.id)) || (pb.id === b.id && j.pairs.some((x) => x.mb === m.id))) {
        // Copy review fu 948 (b): named as a planned joint is (`nameOfJoint`, the END part first, `buttJoints`' A): pb first when its
        // half is in its end (`length` face) and pa's is not; else recogniser order.
        const faceOf = (x: Board, id: string) => mortisesOf(x).find((y) => y.id === id)?.face;
        const endB = faceOf(pb, j.pairs[0]!.mb) === 'length' && faceOf(pa, j.pairs[0]!.ma) !== 'length';
        return endB ? `${pb.name} – ${pa.name}` : `${pa.name} – ${pb.name}`;
      }
    }
    return undefined;
  };
  /** A Domino skip of joint `later` meeting inside `b`: a STAGGER when `later` is a Domino joint not yet staggered and `b` is its own
   *  storage (`'restart'`: the shift is set and the pass re-runs), else the skip, flagged `noRoom` (no stagger fits) or `linked`. */
  const dominoSkip = (later: number, earlier: number, b: Board, shopMade: boolean, other?: string, part = b.name): Corner => {
    const o = other === undefined ? {} : { other };
    if (shopMade) return { later, earlier, part, shopMade, ...o };
    // A shared part is never staggered, and says so (fu 936: tested BEFORE "already shifted", so a face-offset joint that still meets
    // something there reads `dominoLinkedMeet`).
    if (unstaggered(b)) return { later, earlier, part, shopMade, linked: true, ...o };
    // Fu 940 (final review I2): a joint RE-USING a stored mortise is never staggered (its re-used entry would leave that mortise);
    // named by the part whose mortise it uses, never as a shared part.
    const reused = entries.find((e) => e.joint === later && e.reuse);
    if (reused) return { later, earlier, part, shopMade, reusedFrom: reused.s.b.name, ...o };
    if (shift.has(later) || fixedShift.has(later)) return { later, earlier, part, shopMade, ...o };
    const s = staggerOf(later, b);
    if (s === null || Math.abs(s) <= 1e-9) return { later, earlier, part, shopMade, noRoom: true, ...o };
    shift.set(later, s);
    return 'restart';
  };

  /** C10's retry set for a step 7 skip of joint `later` against `earlier` (−1: a stored mortise), in push order: `earlier` when it is
   *  Auto-doubled, then (fu 938 final review I1) every Auto-doubled live joint with an entry on a Shape target `later` touches. The ONE
   *  home: the step 7–8 loop pushes exactly these, and `shopStagger`'s gate 1b reads them (`c10Retries`). */
  const c10RetryJoints = (later: number, earlier: number): number[] => {
    const out = earlier >= 0 && autoDoubled.has(earlier) ? [earlier] : [];
    const laterTargets = new Set(entries.filter((e) => e.joint === later).map((e) => targetOf(e.s.b.id)));
    for (const e of entries) {
      if (e.joint === later || !autoDoubled.has(e.joint) || !live.has(e.joint) || !shared(byId.get(e.s.b.id)!)) continue;
      if (laterTargets.has(targetOf(e.s.b.id))) out.push(e.joint);
    }
    return out;
  };
  /** Gate 1b (fu 949): whether C10 would retry any joint because of this skip (the step 7–8 loop's retry pushes, `c10RetryJoints`). */
  const c10Retries = (later: number, earlier: number): boolean => c10RetryJoints(later, earlier).length > 0;

  /**
   * Fu 947 (shop-made corner stagger spec): a SHOP-MADE corner where the later joint `later` would be skipped inside target board `b`
   * (`earlier` the other joint, or −1 for a stored mortise). The gates (all must hold, else today's `{ later, earlier }`): `later`
   * not Auto-DOUBLED in this pass (fu 949, single-row corner tiers spec: typed Rows 2, typed Rows 1, Auto planned one row and Auto
   * retried single by C10 all pass; a doubled attempt keeps today's skip, so C10 retries it single exactly as before, and only that
   * retry may be staggered: tiering the doubled attempt would replace a single row that joins today, which rule A forbids — "every
   * layout that joins today plans byte for byte as before"); for a later joint NOT typed 2, C10 would retry nothing because of this
   * skip (`c10Retries`, gate 1b: the builder check measured 42 plumb tables, a thick front apron doubled on Auto and thin sides, that
   * join 8 of 8 today by C10's single retry of the EARLIER joint and that the tiers re-planned instead); no Domino on either joint;
   * the two joints' mortises on `b` SQUARE or HEAD-ON (`squareOrHeadOn`, fu 950: a head-on pair the even split leaves under `hMin`
   * is staggered as a square one is; tier 1 judges at `h0`, where the two overlap); `b` not `unstaggered`;
   * no re-used entry (fu 940) in `later`; `later` not yet shifted or narrowed this settle. Then the tiers, in order: (1) stagger `later` at its width, `staggerOf` judged with EVERY entry at its unshortened `h0` (at shortened
   * depths nothing meets and it returns 0: measured). A non-zero shift is set and the pass re-runs (`'restart'`, from `h0`, so a third
   * joint the moved one meets is judged by the rule again). Failing that, NARROW TO FIT (Auto width only, never a Domino or a stored
   * mortise): the better of (2) `later` narrowed alone and (3) both joints narrowed to one width (`earlier` planned now, Auto width,
   * not yet narrowed, the two widths an even number of grid steps apart), each the largest width at which tier 1's stagger is non-zero, by the larger SMALLER tenon width, a tie to (2);
   * the winner's `width` and `shift` are set and the pass re-runs; a tier is not tried when any entry of a joint it would narrow is on a part
   * whose storage another world part shares (`storageShared`; final review C1). Else the skip, flagged `shopNoRoom`
   * (`looseNoRoomToStagger`; a single-row joint in the single-row words, fu 949). A later joint NOT typed 2 keeps fu 953's re-admission
   * wherever master gave it (master returned `today` at the first gate): its no-room skip, its Domino return and its tilted-or-nothing-
   * met return each carry `today`'s `readmit`; typed 2 keeps fu 953's rule byte for byte. Once tier 1 runs it leaves every entry at
   * its `h0`: a caller must not read `h` after it returns (`corners()` resets it each pass).
   */
  const shopStagger = (later: number, earlier: number, b: Board, other?: string, part?: string, readmit = false): Exclude<Corner, null> => {
    const today: Corner = readmit && earlier >= 0 ? { later, earlier, readmit: true } : { later, earlier };
    // Gate 1 (fu 949): every later joint but an Auto-doubled one.
    if (autoDoubled.has(later)) return today;
    // A single-row later joint (typed Rows 1, Auto single or retried single): master took `today` at the old typed-2 gate.
    const one = !typed2.has(later);
    // Gate 1b (fu 949): C10 retries a joint because of this skip, so it does as on master (the retry re-plans; on it the tiers run).
    if (one && c10Retries(later, earlier)) return today;
    // Fu 953 final review I1: a Domino corner is never re-admittable (it takes the same path as before re-admission); a single-row
    // joint keeps master's `today` (fu 949, readmit carry).
    if (entries.some((e) => (e.joint === later || e.joint === earlier) && e.domino !== undefined)) return one ? today : { later, earlier };
    const key = targetOf(b.id);
    const on = (k: number) => entries.find((e) => e.joint === k && live.has(k) && targetOf(e.s.b.id) === key);
    const le = on(later);
    if (!le) return today;
    if (earlier >= 0) {
      const ee = on(earlier);
      if (!ee || !squareOrHeadOn(mortiseFrame(b, mOn(b, le)).axis, mortiseFrame(b, mOn(b, ee)).axis)) return today;
    }
    if (unstaggered(b) || entries.some((e) => e.joint === later && e.reuse)) return today;
    if (shift.has(later) || fixedShift.has(later) || width.has(later)) return today;
    // Tier 1: at its width, every entry at its unshortened depth.
    for (const e of entries) e.h = e.h0;
    const s = staggerProbe(later, b);
    if (typeof s === 'number' && Math.abs(s) > 1e-9) { shift.set(later, s); return 'restart'; }
    // Copy review fu 948 (a): where the offset was not the obstacle (a tilted mortise in the way, or nothing met at full depth: a
    // narrower tenon meets no more) no narrowing can help either: today's path and words.
    // Fu 953: not re-admittable (the met joint is not the only cause).
    // A single-row joint keeps master's `today` (fu 949, readmit carry).
    if (s === 'tilted' || s === 0) return one ? today : { later, earlier };
    // Tiers 2 and 3 (Auto width only): the largest `W' = W − 2k / r.per` (an even number of grid steps, so a start kept about its
    // centre stays on the grid) down to `2T` at which `staggerOf` finds a non-zero shift. Each trial is undone exactly (`width` and
    // every entry's `long`) before the next; only the winner is set.
    const ofJoint = (k: number) => entries.filter((e) => e.joint === k);
    const narrowest = (js: readonly number[]) => Math.max(...js.flatMap((k) => ofJoint(k).map((e) => 2 * e.short)));
    const search = (js: readonly number[], W: number): { w: number; s: number } | null => {
      const savedWidth = new Map(width);
      const savedLong = entries.map((e) => e.long);
      const floor = narrowest(js);
      for (let k = 1; ; k += 1) {
        const w = W - (2 * k) / r.per;
        if (w < floor - EPS) return null;
        for (const j of js) width.set(j, w);
        for (const e of entries) if (js.includes(e.joint)) e.long = w;
        const sw = staggerOf(later, b);
        width.clear();
        for (const [j, x] of savedWidth) width.set(j, x);
        entries.forEach((e, i) => { e.long = savedLong[i]!; });
        if (sw !== null && Math.abs(sw) > 1e-9) return { w, s: sw };
      }
    };
    const W = (k: number) => ofJoint(k)[0]!.long0;
    // Final review C1, fu 951 B: tiers 2 and 3 never narrow a joint with ANY entry on a part whose storage another world part shares.
    // On a Shape user its linked SET has already narrowed it, once, to one width every mate shares (`fixedWidth`; a narrowing here
    // would leave its mate's mouth and the union would keep both, unpaired). A definition's copy is never narrowed (no union: a
    // non-goal). Tier 1 alone, then the no-room skip.
    const narrowable = (k: number) => ofJoint(k).every((e) => !storageShared(byId.get(e.s.b.id)!));
    // Tier 2: narrow the later joint alone; its smaller width is against the earlier joint's (or a stored mortise's: only tier).
    const t2 = autoWidth.has(later) && narrowable(later) ? search([later], W(later)) : null;
    // Tier 3: narrow both to one width, from the smaller of the two; only an earlier joint planned now, Auto width, not yet narrowed,
    // and only when the two widths differ by an EVEN number of grid steps (fix round 1: else one of them would narrow by an odd
    // number, its centre kept, and its mouth's start would leave the grid; tier 2 or the skip decides).
    const evenApart = (j: number, k: number) => Math.abs(Math.round((W(j) - W(k)) * r.per)) % 2 === 0;
    const t3 = earlier >= 0 && autoWidth.has(later) && autoWidth.has(earlier) && !width.has(earlier) && evenApart(later, earlier)
      && narrowable(later) && narrowable(earlier) ? search([later, earlier], Math.min(W(later), W(earlier))) : null;
    // The larger SMALLER tenon width wins, a tie to tier 2 (it changes one joint).
    const small2 = t2 && earlier >= 0 ? Math.min(t2.w, ofJoint(earlier)[0]!.long) : t2?.w;
    const pick = t2 && (!t3 || small2! >= t3.w - EPS) ? { ...t2, js: [later] } : t3 ? { ...t3, js: [later, earlier] } : null;
    if (pick) {
      for (const j of pick.js) width.set(j, pick.w);
      shift.set(later, pick.s);
      return 'restart';
    }
    // Copy review fu 948 (a): the skip says why nothing narrower was tried (a typed Width, a shared part) or that it was.
    const sharedOn = ofJoint(later).find((e) => storageShared(byId.get(e.s.b.id)!));
    // Fu 949: a single-row joint's remedy is never "Rows 1" (`looseTenonText.ts`' single-row tails).
    const why: LooseNoRoom = !autoWidth.has(later) ? (one ? 'single-width' : 'width')
      : sharedOn ? { shared: sharedOn.s.b.name, ...(one ? { single: true as const } : {}) } : one ? 'single' : 'rows';
    // Fu 949 readmit carry (builder check Q3): a single-row joint's no-room skip is re-admittable exactly where master's `today` was.
    return { later, earlier, part: part ?? b.name, shopNoRoom: why, ...(other === undefined ? {} : { other }), ...(one && readmit && earlier >= 0 ? { readmit: true as const } : {}) };
  };

  /** Step 7 (spec §7.2 Corners, C9), from the unshortened depths: one pass; the later joint of the first pair it cannot clear, or
   *  null when every corner is cleared (the shortened depths are then set on the entries). A Domino is never shortened (Dominos
   *  spec C12): a corner that would shorten one returns with `part`, the part they meet in, and nothing is set; `shopMade` when the
   *  skipped LATER joint has no Dominos of its own (the earlier joint's Domino is the one that cannot clear). A later Domino
   *  joint is STAGGERED instead where it can be (fu 932 M3, `dominoSkip`): `'restart'` re-runs the pass with its shift set. `other`
   *  names what it meets when that is no planned joint (a stored mortise, clause (b)). */
  /** `readmit` (fu 953): the skip's ONLY cause is the earlier PLANNED joint (`earlier >= 0`, no part named, not too shallow, not
   *  `shopStagger`'s tilted-or-nothing-met return, no Domino in the pair): the later joint is re-admitted when `earlier` is itself
   *  skipped (`skipTaken`). Fu 949: a later joint NOT typed 2 carries it wherever master did (`shopStagger`'s readmit carry, its
   *  no-room skip included, which then names a part). */
  type Corner = { later: number; earlier: number; part?: string; shopMade?: boolean; noRoom?: boolean; linked?: boolean; other?: string; reusedFrom?: string; shopNoRoom?: LooseNoRoom; readmit?: true } | 'restart' | null;
  const corners = (): Corner => {
    for (const e of entries) { e.h = e.h0; e.x = e.x0 + (shift.get(e.joint) ?? fixedShift.get(e.joint) ?? 0) * e.s.dir; e.long = width.get(e.joint) ?? fixedWidth.get(e.joint) ?? e.long0; }
    const short = new Map<Entry, number>();
    const pairs: [Entry, Entry][] = [];
    // Fu 942 I2: the pair that SET each entry's least depth (`short` is a minimum over every pair; absent when the fu 922 pass, a
    // stored mortise, set it). With `blameSetter`, a pair whose depth is too short blames that pair, not merely the first pair
    // reached: on a Shape's union a head-on pair can be pushed under `hMin` by a square corner with a third joint, which is the
    // joint to skip. Without it, the first failing pair is blamed, as before.
    const setBy = new Map<Entry, readonly [Entry, Entry]>();
    const lower = (x: Entry, h: number, by?: readonly [Entry, Entry]) => {
      if (h >= (short.get(x) ?? Infinity)) return;
      short.set(x, h);
      if (by) setBy.set(x, by); else setBy.delete(x);
    };
    // fu 922 (spec `2026-12-02-sloyd-head-on-existing-domino-design.md`): an EXISTING mortise is fixed. A planned shop-made entry that
    // meets one or more existing mortises (fu 940: several, each cleared; before it, exactly one) and nothing else, each blind and
    // untilted, is shortened alone to clear EVERY one by TOUCH,
    // never past its `h0`, and only when that leaves `hMin` (else step 8 judges it as before), when the two are HEAD-ON (axes opposed,
    // mouths facing, `D` apart) or, since fu 674's apron round (apron loose tenon spec, Ruling T1-a), SQUARE (axes perpendicular: a
    // second apron at a corner leg), cleared as a planned square corner is, from the existing prism's corners (`near`). The existing
    // mortise is never changed.
    for (const [id, es] of onPart()) {
      const b = targetBoard(id);
      const olds = mortisesOf(b);
      for (const e of es) {
        if (e.reuse) continue; // a re-used entry IS a stored mortise (fu 940): never shortened or staggered
        // Clause (b) of the Domino corner stagger (fu 932 M3): a planned DOMINO that meets the part's STORED mortises (and nothing
        // else: not without them) is staggered past them, as a later joint is past an earlier one; the stored ones never move. A
        // tilted, through or depthless one among those it meets leaves it to step 8, as before.
        if (e.domino !== undefined) {
          if (olds.length === 0 || !meets(withNew(b, [e]), e) || meets(withNew(withMortises(b, []), [e]), e)) continue;
          const hit = olds.filter((m) => meets(withNew(withMortises(b, [m]), [e]), e));
          if (hit.some((m) => m.depth === undefined || isThrough(m) || (m.tiltAlong ?? 0) !== 0 || (m.tiltAcross ?? 0) !== 0)) continue;
          // Named from the entry's OWN part (fu 938 final review M6: a Shape's stored ids are every user's, its pairs are not).
          return dominoSkip(e.joint, -1, b, false, storedJointName(byId.get(e.s.b.id)!, hit[0]), e.s.b.name);
        }
        if (olds.length === 0 || !meets(withNew(b, [e]), e)) continue;
        // Fu 940: every existing mortise it meets (each judged alone), and nothing else (not without them); each must be cleared.
        if (meets(withNew(withMortises(b, []), [e]), e)) continue;
        const hit = olds.filter((m) => meets(withNew(withMortises(b, [m]), [e]), e));
        if (hit.length === 0) continue;
        const fe = mortiseFrame(b, mOn(b, e));
        const nears = hit.map((m) => {
          if (m.depth === undefined || isThrough(m) || (m.tiltAlong ?? 0) !== 0 || (m.tiltAcross ?? 0) !== 0) return null;
          const fm = mortiseFrame(b, m);
          const D = dot([fm.centre[0] - fe.centre[0], fm.centre[1] - fe.centre[1], fm.centre[2] - fe.centre[2]], fe.axis);
          const headOn = dot(fe.axis, fm.axis) <= -1 + 1e-9 && D > 0;
          if (!headOn && Math.abs(dot(fe.axis, fm.axis)) >= 1e-9) return null;
          return headOn ? D - m.depth
            : Math.min(...[...fm.mouth, ...fm.bottom].map((pt) => dot([pt[0] - fe.centre[0], pt[1] - fe.centre[1], pt[2] - fe.centre[2]], fe.axis)));
        });
        if (nears.some((x) => x === null)) continue;
        const h = Math.min(e.h0, floorGrid(Math.min(...(nears as number[])) - c - TOUCH));
        if (h < r.hMin - EPS) {
          // Fu 947 clause (b): a shop-made entry that cannot shorten past the stored mortises it meets, EVERY one SQUARE or (fu 950)
          // HEAD-ON to it (`squareOrHeadOn`; before fu 950 a head-on one kept step 8's fault), is staggered past them where
          // `shopStagger`'s gates hold (tiers 1 and 2; a stored mortise never moves or narrows); its plain `{ later, earlier }` (a
          // gate failed) leaves today's path too.
          // A stored DOMINO among them keeps today's path too (fix round 1: the stagger is for two SHOP-MADE entries; a corner with
          // any Domino keeps its current branches).
          if (hit.some((m) => m.domino !== undefined || !squareOrHeadOn(fe.axis, mortiseFrame(b, m).axis))) continue;
          const st = shopStagger(e.joint, -1, b, storedJointName(byId.get(e.s.b.id)!, hit[0]), e.s.b.name);
          if (st !== 'restart' && st.part === undefined) continue;
          return st;
        }
        e.h = h;
        lower(e, h);
      }
    }
    for (const [id, es] of onPart()) {
      const b = targetBoard(id);
      for (let i = 0; i < es.length; i += 1) {
        for (let k = i + 1; k < es.length; k += 1) {
          const [p, q] = [es[i]!, es[k]!];
          if (p.joint === q.joint || p.reuse || q.reuse) continue; // a re-used one is stored: the pass above cleared against it
          // A corner: the two meet each other, and neither meets anything on the part alone (any other meet is step 8's).
          if (!meets(withNew(b, [p, q]), p) || meets(withNew(b, [p]), p) || meets(withNew(b, [q]), q)) continue;
          const [later, earlier] = p.joint > q.joint ? [p.joint, q.joint] : [q.joint, p.joint];
          const [fp, fq] = [mortiseFrame(b, mOn(b, p)), mortiseFrame(b, mOn(b, q))];
          const laterName = (p.joint > q.joint ? p : q).s.b.name;
          // HEAD-ON (fu 907, spec `2026-12-01-sloyd-head-on-mortises-design.md`): axes exactly opposed and the mouths facing, `D`
          // apart. Both are in this part along one axis, so their `h0` are equal: each is shortened EVENLY, floorGrid((D − 2c −
          // TOUCH) / 2), into the same `short` map and `pairs` (the checks below judge them as any corner's). A Domino is never
          // shortened (C12): the later joint is skipped as the square rule's Domino branch says.
          const D = dot([fq.centre[0] - fp.centre[0], fq.centre[1] - fp.centre[1], fq.centre[2] - fp.centre[2]], fp.axis);
          if (dot(fp.axis, fq.axis) <= -1 + 1e-9 && D > 0) {
            if (p.domino !== undefined && q.domino !== undefined) return dominoSkip(later, earlier, b, false, undefined, laterName);
            // fu 923: ONE Domino keeps its depth; the shop-made side takes the rest, or the later joint is skipped in Domino words.
            if (p.domino !== undefined || q.domino !== undefined) {
              const [dom, shop] = p.domino !== undefined ? [p, q] : [q, p];
              const hs = Math.min(shop.h0, floorGrid(D - 2 * c - TOUCH - dom.h0));
              if (hs < r.hMin - EPS) return dominoSkip(later, earlier, b, (p.joint === later ? p : q).domino === undefined, undefined, laterName);
              lower(shop, hs, [p, q]);
              pairs.push([p, q]);
              continue;
            }
            const h = floorGrid((D - 2 * c - TOUCH) / 2);
            for (const x of [p, q]) lower(x, h, [p, q]);
            pairs.push([p, q]);
            continue;
          }
          // Fu 953: re-admittable (the met joint alone), unless either is a Domino (final review I1: Domino corners as before).
          if (Math.abs(dot(fp.axis, fq.axis)) >= 1e-9) return p.domino === undefined && q.domino === undefined ? { later, earlier, readmit: true } : { later, earlier };
          // Each shortened to clear the OTHER's original prism by TOUCH: `near` the least distance along its own axis from its
          // mouth to the other's corners.
          for (const [x, fx, fy] of [[p, fp, fq], [q, fq, fp]] as const) {
            const near = Math.min(...[...fy.mouth, ...fy.bottom].map((pt) => dot([pt[0] - fx.centre[0], pt[1] - fx.centre[1], pt[2] - fx.centre[2]], fx.axis)));
            // C12: a Domino is bought at its length, never shortened; one that does not clear this corner at its own depth (judged
            // exactly, no grid) skips the later joint, nothing set.
            if (x.domino !== undefined) {
              if (near - c - TOUCH < x.h0 - EPS) return dominoSkip(later, earlier, b, (p.joint === later ? p : q).domino === undefined, undefined, laterName);
              continue;
            }
            lower(x, floorGrid(near - c - TOUCH), [p, q]);
          }
          pairs.push([p, q]);
        }
      }
    }
    for (const [e, h] of short) e.h = h;
    // C9 (fu 902): a DOUBLED joint's side keeps ONE depth, the least either row was shortened to (a single row is per mortise, as
    // before). The checks below read it.
    const least = new Map<string, number>();
    const leastAt = new Map<string, Entry>(); // fu 942 I2: the entry whose own depth is the side's least (first on a tie)
    const sideKey = (e: Entry) => `${e.joint}|${e.w}`;
    const doubledJoints = new Set(entries.filter((e) => e.row === 1).map((e) => e.joint));
    for (const [e, h] of short) {
      if (!doubledJoints.has(e.joint) || h >= (least.get(sideKey(e)) ?? Infinity)) continue;
      least.set(sideKey(e), h); leastAt.set(sideKey(e), e);
    }
    for (const e of entries) { const h = least.get(sideKey(e)); if (h !== undefined && live.has(e.joint) && !e.reuse) e.h = Math.min(e.h, h); }
    /** The pair that set `x`'s depth: its own, or (C9) its side's least row's; undefined when a stored mortise set it. */
    const blamed = (x: Entry): readonly [Entry, Entry] | undefined => {
      const at = leastAt.get(sideKey(x));
      return setBy.get(at !== undefined && least.get(sideKey(x))! < (short.get(x) ?? Infinity) ? at : x);
    };
    for (const [p, q] of pairs) {
      const too = p.h < r.hMin - EPS ? p : q.h < r.hMin - EPS ? q : undefined;
      const [bp, bq] = (blameSetter && too ? blamed(too) : undefined) ?? [p, q];
      if (too || meets(withNew(targetBoard(targetOf(p.s.b.id)), [p, q]), p)) {
        // Fu 947: a shop-made square (or, fu 950, head-on) corner whose later joint is not Auto-doubled (fu 949) is staggered where
        // it can be (`shopStagger`'s gates; else today's skip), judged on the BLAMED pair's part.
        const [later, earlier] = [Math.max(bp.joint, bq.joint), Math.min(bp.joint, bq.joint)];
        const lat = bp.joint === later ? bp : bq;
        // Fu 953: re-admittable only when the pair MEETS at depths no third pair set (`too`: a depth cause, not the met joint alone).
        return shopStagger(later, earlier, targetBoard(targetOf(lat.s.b.id)), undefined, lat.s.b.name, !too);
      }
    }
    return null;
  };

  // The FACE RULE's predicate (fu 936, Domino linked faces spec): a Domino entering a `thickness` face of an `offsetFaces` part or a
  // Shape user, and (fu 951 A, linked corner stagger spec; the user's ruling: always offset) a SHOP-MADE entry of a joint typed Rows 2
  // entering a `thickness` face of a Shape user (never on `offsetFaces` alone: Add apron's rows are Auto), unless the joint has an entry
  // on a definition's copy (fu 951 final review, fix (a): `linkedSets` and test (iii) already left one alone; offset, a TURNED copy's
  // mortises disagreed and the whole action was refused where master planned 4). Read by fu 951 B's set width and by the rule itself.
  /** The FACE RULE's DIRECTION (the sign of its shift `s`), the ONE home. A Domino keeps fu 936's tie rule, `run.prefer` (up the
   *  world when the run has a vertical component). A typed-2 SHOP-MADE entry (fu 951 fix round 5, the controller's ruling; the user
   *  ruled "always offset", the direction was the spec's detail) goes the OTHER way on a run with a vertical component: DOWN the world.
   *  An apron is usually flush with the leg's top, so a narrower front or back rail's mortises sit HIGH on the leg; offsetting the
   *  other face's joints downward keeps them clear in any action order (measured: up, the sides joined FIRST were offset into a
   *  narrower front rail's place and the later front and back joints were skipped). A run with no vertical component keeps
   *  `run.prefer`'s rule (toward A's run start in its stored frame). */
  const faceDir = (e: Entry, run: { prefer: number; vertical: boolean }) => (e.domino === undefined && run.vertical ? -run.prefer : run.prefer);
  const faceRuled = (e: Entry) => e.s.face === 'thickness' && (e.domino !== undefined
    ? (opts?.offsetFaces?.has(e.s.b.id) ?? false) || shared(e.s.b)
    : typed2.has(e.joint) && !asStored.has(e.joint) && shared(e.s.b) && !entries.some((x) => x.joint === e.joint && definitionShared(byId.get(x.s.b.id)!)));

  /** Fu 940's MATCH for joint `joint`'s side `w` (its spare mortises `candsOf`) at the entries' CURRENT places and widths: each
   *  planned entry paired one to one with a spare (`sameMortiseBox`, depth set aside; then a Domino's or a typed depth EXACTLY, an
   *  Auto one at most `h0`), every spare used; else null. */
  const sparePicks = (joint: number, w: 0 | 1): Map<Entry, Mortise> | null => {
    const cands = candsOf.get(joint)![w];
    const es = entries.filter((e) => e.joint === joint && e.w === w);
    const picks = new Map<Entry, Mortise>();
    for (const e of es) {
      const pm = mortiseOf(doc, e, c);
      const exact = e.domino !== undefined || f.depth !== null;
      const m = cands.find((x) => ![...picks.values()].includes(x) && x.depth !== undefined
        && (exact ? Math.abs(x.depth - c - e.h0) <= EPS : x.depth - c <= e.h0 + EPS)
        && sameMortiseBox(e.s.b, { ...pm, depth: x.depth }, x));
      if (!m) return null;
      picks.set(e, m);
    }
    return picks.size === es.length && picks.size === cands.length ? picks : null;
  };
  /** Fix round 3 (review): a shop-made joint whose CENTRED, full-width entries already re-use the spare mortises on every side that has
   *  them (an earlier action's union copy of a mate's joint, fu 940). Neither narrowed nor offset (it would no longer match them):
   *  it is planned as before fu 951. */
  const keepsSpare = new Set([...candsOf.keys()].filter((j) => live.has(j) && entries.some((e) => e.joint === j && e.domino === undefined)
    && ([0, 1] as const).every((w) => candsOf.get(j)![w].length === 0 || sparePicks(j, w) !== null)));

  /**
   * Fu 951 B (linked corner stagger spec, the user's pick): ONE WIDTH PER LINKED SET, before the face rule. A SET is a connected
   * component of the live joints that are typed Rows 2, shop-made and Auto width with an entry on a Shape user (none on a
   * definition's copy: a non-goal, as today), two joined when they have entries on users of one Shape. Sets are decided in order of
   * their first joint (`setWidth`).
   */
  const linkedSets = (): number[][] => {
    const cand = [...live].filter((j) => typed2.has(j) && !asStored.has(j) && autoWidth.has(j) && !keepsSpare.has(j)
      && entries.some((e) => e.joint === j && shared(e.s.b))
      && !entries.some((e) => e.joint === j && definitionShared(byId.get(e.s.b.id)!))).sort((x, y) => x - y);
    const root = new Map(cand.map((j) => [j, j]));
    const find = (j: number): number => { let k = j; while (root.get(k)! !== k) k = root.get(k)!; return k; };
    const owner = new Map<string, number>();
    for (const e of entries) {
      if (!root.has(e.joint) || !shared(e.s.b)) continue;
      const t = targetOf(e.s.b.id);
      const o = owner.get(t);
      if (o === undefined) { owner.set(t, e.joint); continue; }
      const [a, z] = [find(o), find(e.joint)];
      if (a !== z) root.set(Math.max(a, z), Math.min(a, z));
    }
    const sets = new Map<number, number[]>();
    for (const j of cand) { const k = find(j); sets.set(k, [...(sets.get(k) ?? []), j]); }
    return [...sets.values()];
  };
  /** Whether `x` and `y` (entries on target board `b`) are SQUARE (axes perpendicular). */
  const square = (b: Board, x: Entry, y: Entry) => Math.abs(dot(mortiseFrame(b, mOn(b, x)).axis, mortiseFrame(b, mOn(b, y)).axis)) < 1e-9;
  /** Whether `x`'s and `y`'s boxes on `b` come within TOUCH of each other on all three axes (`staggerProbe`'s test at shift 0). */
  const clash = (b: Board, x: Entry, y: Entry) => {
    const [p, q] = [boxOf(b, mOn(b, x)), boxOf(b, mOn(b, y))];
    return [0, 1, 2].every((k) => p.max[k]! > q.min[k]! - TOUCH + 1e-9 && p.min[k]! < q.max[k]! + TOUCH - 1e-9);
  };
  /**
   * Set `js`'s widths: per member, its width at the LARGEST nominal `W'` passing a CLOSED-FORM test (never `mortiseFaults`; step 8
   * confirms), or null (not narrowed). The nominal `W'` runs from the set's LARGEST Auto `W` down by `1 / r.per` (fu 954: from the
   * smallest, `at`'s parity put a wider member a step under a narrower member's `W` though nothing met it); each member takes
   * the largest width at most both its own `W` and `W'` that is an EVEN number of grid steps below its own `W` (`at`; fu 947 fix
   * round 1: a start kept about its centre stays on the grid), so members whose `W`s differ by an odd number of steps narrow one step
   * apart (fix round 1, review Important 1: a single shared width had no candidate there, the set was not narrowed, and the face rule
   * moved the side joints into the front ones). Twins on a Shape come from one layout, so they share `W`, parity and width. A nominal
   * giving the same widths as the one before is skipped; the search ends when any member would fall under `2T`. The trial: every
   * member at its width; the sets decided before at theirs; every member of a set NOT YET decided (`pending`) at its own `at` (fu
   * 947's tier 3, both joints of a corner at one width: two sets that meet only in unshared parts, linked rails on unlinked legs, are
   * each decided as if the other will narrow with it; the later set then decides its own); every face-ruled member shifted by
   * `faceDir · ceilGrid(w + TOUCH)`, `w` its width (the face rule's number); every entry at `h0`. It passes when:
   * (i) each shift lies in the member's usable run (`boundsOf` at its width);
   * (ii) on each Shape target, each shifted member's entries clear every UNSHIFTED planned entry (the set's own and, since the final
   *      review's fix (b), any other) and the target's STORED mortises (fix round 3: an earlier action's) that are SQUARE to them by
   *      TOUCH (`staggerProbe`'s intervals at shift 0, read on the representative). A head-on blocker is not one: a PLANNED head-on pair takes fu 907's even split in step 7, and a STORED
   *      head-on mortise is cleared by fu 922's shortening of the planned entry (the stored one never changes). A TILTED stored
   *      mortise overlapping across fails the test whatever its axis (fix round 4: fu 947's tilted blocker; the set stays centred);
   * (iii) at each square corner a member's entry meets (within TOUCH) another planned shop-made entry inside a part that is NOT
   *      shared, fu 947's tier 1 finds a non-zero stagger for the corner's LATER joint (the joint tier 1 moves) at `W'`, its gates held,
   *      and that stagger keeps the later joint's entries on every Shape target clear of every other joint's entries there by TOUCH
   *      (else the union carries two mortises that meet, one user's moved and its mate's not yet, and step 7 skips the mate).
   * When no nominal passes all three (fu 955), the widths of the widest nominal that passed (i) and (ii) and failed only (iii): (iii)
   * only predicts fu 947's tier 1 inside unshared parts, and step 7 still decides there (measured: 31 layouts more, 0 fewer). Null
   * only when no nominal passes (i) and (ii): the set stays centred (fix round 2; rounds 2 and 4 rely on it).
   * Every trial is undone exactly (`fixedWidth` and each entry's `long`, `x`, `h`).
   * Fu 961 (measured): (iii)'s typed-2 gate is not binding. Opened to fu 949's gates (not Auto-doubled; a single row C10 would not
   * retry), it changed no scanned layout: every set it reached then failed (iii)'s Shape-mate clearance.
   */
  const setWidth = (js: readonly number[], pending: readonly number[]): Map<number, number> | null => {
    const ofJ = (j: number) => entries.filter((e) => e.joint === j);
    const own = js.map((j) => ofJ(j)[0]!.long0);
    /** Joint `j`'s width at the set's `w`: the largest at most both its own `W` and `w` an EVEN number of grid steps below `W`. */
    const at = (j: number, w: number) => {
      const W = ofJ(j)[0]!.long0;
      const x = Math.min(W, w);
      return Math.abs(Math.round((W - x) * r.per)) % 2 === 0 ? x : x - 1 / r.per;
    };
    const savedFw = new Map(fixedWidth);
    const saved = entries.map((e) => [e.long, e.x, e.h] as const);
    const restore = () => {
      fixedWidth.clear();
      for (const [j, w] of savedFw) fixedWidth.set(j, w);
      entries.forEach((e, i) => { [e.long, e.x, e.h] = saved[i]!; });
    };
    // Fu 955: whether the last trial passed (i) and (ii) (set before (iii)); the widths of the FIRST (widest) nominal that did but
    // failed (iii), the fallback when no nominal passes all three.
    let passedII = false;
    let fallback: Map<number, number> | null = null;
    const passes = (w: number): boolean => {
      passedII = false;
      for (const j of js) fixedWidth.set(j, at(j, w));
      for (const j of pending) if (at(j, w) < ofJ(j)[0]!.long0) fixedWidth.set(j, at(j, w));
      for (const e of entries) { e.h = e.h0; if (js.includes(e.joint) || (pending.includes(e.joint) && at(e.joint, w) < e.long0)) e.long = at(e.joint, w); }
      // (i): the face rule's shift, per member, from its first face-ruled entry (the rule's own order).
      const shifts = new Map<number, number>();
      for (const e of entries) {
        if (!js.includes(e.joint) || shifts.has(e.joint) || !faceRuled(e)) continue;
        const run = runOn(e, byId.get(e.s.b.id)!);
        const { lo, hi } = boundsOf(e.joint);
        const s0 = run ? faceDir(e, run) * ceilGrid(at(e.joint, w) + TOUCH) : NaN;
        if (!(s0 >= lo - 1e-9 && s0 <= hi + 1e-9)) return false;
        shifts.set(e.joint, s0);
      }
      for (const e of entries) if (shifts.has(e.joint)) e.x = e.x0 + shifts.get(e.joint)! * e.s.dir;
      // (ii)
      for (const L of shifts.keys()) {
        for (const key of new Set(ofJ(L).filter((e) => shared(e.s.b)).map((e) => targetOf(e.s.b.id)))) {
          const b = targetBoard(key);
          // Fix round 3 (review): a mortise already STORED on the target blocks as a planned one does (a later action's set is judged
          // against the earlier action's mortises), when square. Fix round 4 (review): a TILTED stored one is passed through BEFORE the
          // square test (a tilt turns its axis off square), so `staggerProbe` reaches it and answers `'tilted'` wherever it overlaps
          // across: fu 947 treats a tilted blocker as unavailable, and the set fails (centred). Planned entries are never tilted.
          // CONSERVATIVE, consistent with fu 947. Under the down offset no measured layout needs it to stay >= master (fu 951 fix
          // round 5: dropping it joins more on the layouts probed, never fewer); it is kept as a defensive rule, not a pinned count.
          // Fu 951 final review, fix (b): EVERY unshifted planned entry blocks (square), not only the set's own: a definition copy's,
          // a typed-width or a Rows-1 joint's stay centred outside every set (quarter-turned legs, side rails one definition placed
          // twice: the set was offset into them, 2 joints against master's 4).
          const tilted = (om: Mortise) => (om.tiltAlong ?? 0) !== 0 || (om.tiltAcross ?? 0) !== 0;
          const s = staggerProbe(L, b, (m, om, by) => (by === undefined && tilted(om))
            || ((by === undefined || !shifts.has(by.joint))
              && Math.abs(dot(mortiseFrame(b, mOn(b, m)).axis, mortiseFrame(b, om).axis)) < 1e-9));
          if (typeof s !== 'number' || Math.abs(s) > 1e-9) return false;
        }
      }
      passedII = true;
      // (iii)
      for (const j of js) {
        for (const id of new Set(ofJ(j).filter((e) => !shared(e.s.b)).map((e) => e.s.b.id))) {
          const b = byId.get(id)!;
          const here = onPart().get(id) ?? [];
          for (const m of here.filter((e) => e.joint === j)) {
            for (const o of here) {
              if (o.joint === j || o.domino !== undefined || !square(b, m, o) || !clash(b, m, o)) continue;
              const later = Math.max(j, o.joint);
              // Fu 952 (closed with fu 958, 2026-12-06): a later joint on a definition's copy no longer fails the set. The clause was
              // kept while a TURNED copy's mortises "disagreed"; that was step 9's order bug (fu 958), and with it fixed dropping the
              // clause plans MORE (the turned 6" copy 4 -> 8, 80 `defs` layouts) and never fewer, fault-free, no stray.
              if (!typed2.has(later) || unstaggered(b) || shifts.has(later)) return false;
              const s = staggerProbe(later, b);
              if (typeof s !== 'number' || Math.abs(s) <= 1e-9) return false;
              // The stagger moves the later joint's entries on its OTHER parts too: on a Shape target they must still clear every
              // other joint's entry there by TOUCH (else the union carries two mortises that meet, and step 7 skips a mate).
              const moved = ofJ(later).filter((e) => shared(e.s.b));
              const xs = moved.map((e) => e.x);
              for (const e of moved) e.x += s * e.s.dir;
              const hit = moved.some((e) => {
                const t = targetBoard(targetOf(e.s.b.id));
                return (onPart().get(targetOf(e.s.b.id)) ?? []).some((x) => x.joint !== later && clash(t, e, x));
              });
              moved.forEach((e, i) => { e.x = xs[i]!; });
              if (hit) return false;
            }
          }
        }
      }
      return true;
    };
    const W0 = Math.max(...own);
    let last = '';
    for (let k = 0; ; k += 1) {
      const w = W0 - k / r.per;
      if (js.some((j) => ofJ(j).some((e) => at(j, w) < 2 * e.short - EPS))) return fallback;
      const key = js.map((j) => at(j, w)).join();
      if (key === last) continue;
      last = key;
      const ok = passes(w);
      restore();
      if (ok) return new Map(js.map((j) => [j, at(j, w)]));
      if (passedII && !fallback) fallback = new Map(js.map((j) => [j, at(j, w)]));
    }
  };
  // Fix round 2 (review): a set no width passes (i) and (ii) (`setWidth` null; fu 955: one failing only (iii) is offset at its
  // fallback widths) is NOT offset: its members stay CENTRED, as a joint whose offset
  // leaves the usable run does (final review I1: never worse than before the rule). Measured: front 2-5/16", back 5", sides 7" on
  // linked legs, where every offset station lands in the union's front or back mortises and step 7 skipped the side joints too.
  const centred = new Set<number>();
  const sets = linkedSets();
  for (const [n, js] of sets.entries()) {
    const ws = setWidth(js, sets.slice(n + 1).flat());
    if (ws === null) { for (const j of js) centred.add(j); continue; }
    for (const e of entries) {
      const w = ws.get(e.joint);
      if (w === undefined || w >= e.long0 - EPS) continue;
      fixedWidth.set(e.joint, w);
      e.long = w;
    }
  }

  // The FACE RULE itself: each face-ruled entry's joint is offset along its run by ceilGrid(Wj + TOUCH), Wj the joint's width (its
  // own width under its set's nominal `W'`, `at`, else its layout's `W`), in the face rule's direction (`faceDir`); the whole joint moves (both sides,
  // every station and row). Off the usable run (`boundsOf`), or in a set no width passes (i) and (ii) (`centred`), it stays CENTRED (final review
  // I1: never worse than before the rule; step 7 then refuses only what really meets, in today's words). Set once; kept through
  // every skip.
  for (const e of entries) {
    if (!live.has(e.joint) || fixedShift.has(e.joint) || !faceRuled(e) || centred.has(e.joint)
      || (e.domino === undefined && keepsSpare.has(e.joint))) continue;
    const b = byId.get(e.s.b.id)!;
    const run = runOn(e, b);
    const { lo, hi } = boundsOf(e.joint);
    // The joint's width: its own width in its linked set (fu 951 B, `at`), else its layout's `W` (a Domino's size), the ONE read site.
    const Wj = fixedWidth.get(e.joint) ?? e.long0;
    const s0 = run ? faceDir(e, run) * ceilGrid(Wj + TOUCH) : NaN;
    if (!(s0 >= lo - 1e-9 && s0 <= hi + 1e-9)) continue;
    fixedShift.set(e.joint, s0);
  }

  // Fu 940: the MATCH, once, before step 7, at the face rule's place: a side with spare mortises re-uses them when every one of its
  // planned entries is one of them, one to one (`sameMortiseBox`, depth set aside; then a Domino's or a typed depth EXACTLY, an Auto
  // one at most `h0`: the stored depth is adopted). A re-used entry takes the stored id and depth. Anything else skips the joint.
  for (const [joint, cands] of candsOf) {
    for (const w of [0, 1] as const) {
      if (!live.has(joint) || cands[w].length === 0) continue;
      for (const e of entries) if (e.joint === joint) e.x = e.x0 + (fixedShift.get(joint) ?? 0) * e.s.dir;
      const picks = sparePicks(joint, w);
      if (!picks) { skipTaken(joint, looseDifferentMortise(taken[joint]!.sides[w].b.name)); continue; }
      for (const [e, m] of picks) { e.reuse = m.id; e.id = m.id; e.h0 = m.depth! - c; e.h = e.h0; }
    }
  }

  // Steps 7 and 8, until settled: a skip re-runs the corner rule from the unshortened depths (a corner whose partner went keeps
  // its full depth).
  for (;;) {
    const bad = corners();
    if (bad === 'restart') continue;
    if (bad) {
      const stored = bad.earlier < 0;
      // C10 (final review): the EARLIER joint's second row may be what the later one meets; an Auto-doubled earlier joint is retried
      // single too, so Auto never loses a joint one row would cut.
      // Fu 938 final review I1: on a SHAPE target every user's joints meet in one union, so the pair that trips may have been
      // shortened by a THIRD, still-doubled joint (`short` is a minimum over every pair): every Auto-doubled joint with entries on a
      // Shape target the later joint touches is retried single too (step 8's fault path already does this for its part).
      // `c10RetryJoints` is the ONE set: `shopStagger`'s gate 1b (`c10Retries`, fu 949) reads the same, so a skip it leaves to C10 is
      // retried here.
      for (const k of c10RetryJoints(bad.later, bad.earlier)) retry.push(pairKey(taken[k]!.a, taken[k]!.b));
      // Clause (b): a STORED mortise met, named by its joint when it is half of a recognised pair (`other`), else as a mortise.
      if (stored) {
        const part = bad.part!;
        skipTaken(bad.later, bad.shopNoRoom ? (bad.other !== undefined ? looseNoRoomToStagger(bad.other, part, bad.shopNoRoom) : looseNoRoomPastStored(part, bad.shopNoRoom))
          : bad.reusedFrom !== undefined
          ? (bad.other !== undefined ? dominoReusedMeet(bad.other, part, bad.reusedFrom) : dominoReusedMeetStored(part, bad.reusedFrom))
          : bad.other !== undefined
            ? (bad.linked ? dominoLinkedMeet(bad.other, part) : dominoNoRoomToStagger(bad.other, part))
            : (bad.linked ? dominoLinkedMeetStored(part) : dominoNoRoomPastStored(part)));
        continue;
      }
      const other = nameOfJoint(bad.earlier);
      skipTaken(bad.later, bad.part === undefined ? looseWouldMeet(other) : bad.shopNoRoom ? looseNoRoomToStagger(other, bad.part, bad.shopNoRoom) : bad.shopMade ? looseMeetsDomino(other, bad.part)
        : bad.reusedFrom !== undefined ? dominoReusedMeet(other, bad.part, bad.reusedFrom)
        : bad.linked ? dominoLinkedMeet(other, bad.part) : bad.noRoom ? dominoNoRoomToStagger(other, bad.part) : dominoWouldMeet(other, bad.part), bad.readmit ? bad.earlier : undefined);
      continue;
    }
    let fault: { joint: number; part: string; reason: string } | null = null;
    for (const [id, es] of onPart()) {
      const b = targetBoard(id);
      const after = withNew(b, es);
      for (const e of uniq(b, es)) {
        const fs = flatMortiseFaults(after, mOn(b, e), doc.bandTypes);
        if (fs.length > 0) { fault = { joint: e.joint, part: id, reason: looseFaultReason(e.s.b.name, e.s.face, e.s.from, fs[0]!) }; break; }
      }
      if (fault) break;
      const added = addedFeatureFault(b, after, doc.bandTypes);
      if (!added) continue;
      // The joint whose own mortises add the fault (the first, in joint order), else the part's last joint.
      const joints = [...new Set(es.map((e) => e.joint))];
      const alone = joints.map((k) => ({ k, hit: addedFeatureFault(b, withNew(b, es.filter((e) => e.joint === k)), doc.bandTypes) })).find((x) => x.hit);
      const culprit = alone?.k ?? joints[joints.length - 1]!;
      const hit = alone?.hit ?? added;
      const e = es.find((x) => x.joint === culprit)!;
      fault = { joint: culprit, part: id, reason: looseFeatureFaultReason(e.s.b.name, e.s.face, e.s.from, hit.feature, hit.fault) };
      break;
    }
    if (!fault) {
      // Fu 959: copies share one stored part, so a joint skipped on one copy is skipped on every copy (its TWINS), else step 9
      // refuses the whole action. Only once the loop settles, so a plan whose copies agree is byte for byte as before; the skip
      // re-admits what the twin alone blamed (fu 953), and the loop goes on. A twin skip blames nothing: the live joints, read
      // with lower joints more significant, still only decrease.
      const part = partTwin();
      if (!part) break;
      skipTaken(part.k, looseCopySkip(nameOfJoint(part.gone)));
      continue;
    }
    // C10 (final review): any OTHER Auto-doubled joint on the faulted part may be the cause; it is retried single too.
    for (const e of onPart().get(fault.part) ?? []) {
      if (e.joint !== fault.joint && autoDoubled.has(e.joint)) retry.push(pairKey(taken[e.joint]!.a, taken[e.joint]!.b));
    }
    skipTaken(fault.joint, fault.reason);
  }
  if (live.size === 0) return { parts: new Map(), joints: 0, skipped, skippedIds, newTypes: [], doubled: 0 };

  // Step 9: the document rules (`buttBiscuitPlan`'s, in loose-tenon words).
  const kept = onPart();
  // C11 (fu 902): each part's list orders a station's two mortises by ITS OWN stored frame's across place, min side first, so mirrored
  // copies of one storage target store one list (`agreeMortises` compares position by position). A single row has one mortise per
  // station: its order is unchanged.
  // Fu 938: a Shape target's list is built once on its representative, its exact twins once, and written to EVERY world user of the
  // Shape raised into that user's own flags (the stored form, its own inverse), so `oneTargetPerGroup` sees one list and the link
  // post-condition holds.
  const fresh = new Map([...kept].flatMap(([key, es]) => {
    const b = targetBoard(key);
    const keyed = uniq(b, es.filter((e) => !e.reuse)).map((e) => {
      const m = mOn(b, e);
      return { e, m, at: mortiseAcrossPlace(b, storedMortiseForm(doc, b, [m])[0]!) };
    });
    keyed.sort((x, y) => x.e.joint - y.e.joint || x.e.k - y.e.k || x.at - y.at);
    const list = keyed.map((x) => x.m);
    if (!shared(b)) return [[b.id, list] as const];
    const stored = storedMortiseForm(doc, b, list);
    return world0.filter((u) => u.shape === b.shape).map((u) => [u.id, storedMortiseForm(doc, u, stored.map((m) => ({ ...m })))] as const);
  }));
  const nameOf = (id: string) => flat.boards.find((w) => w.id === id)?.name ?? byId.get(id)!.name;
  const disagree = oneTargetPerGroup(doc, byId, fresh, (b, ms) => storedMortiseForm(doc, b, ms), agreeMortises, nameOf, looseLinkedDisagree);
  if (disagree) return disagree;
  const liveJoints = taken.filter((_, k) => live.has(k));
  const outside = outsideDefinition(doc, world0, liveJoints.map(({ sides: [A, B] }) => [A.b, B.b] as const),
    new Set(entries.filter((e) => live.has(e.joint)).map((e) => e.s.b.id)), looseOutsideDefinition);
  if (outside) return outside;
  const parts = new Map<string, Board>();
  for (const [id, added] of fresh) {
    const b = byId.get(id)!;
    parts.set(id, withMortises(b, [...mortisesOf(b), ...added]));
  }
  const after = writePlanned(doc, parts);
  const split = linkSplit(doc, after, world0, nameOf, looseLinkSplit);
  if (split) return split;

  // Step 10: the recogniser ASSERTION. Every live joint's planned pairs are recognised loose pairs between its two parts, each
  // matched by BOTH world mouth centres within TOUCH (never a count alone: a recogniser that pairs a mortise with its neighbour's
  // partner fails it), each recognised pair used once.
  const afterFlat = flatDocument(after);
  const index = new Map(afterFlat.boards.map((b, i) => [b.id, i]));
  const recognised = looseTenonJoints(afterFlat);
  const near = (p: V3, q: V3) => [0, 1, 2].every((a) => Math.abs(p[a]! - q[a]!) <= TOUCH);
  taken.forEach((j, joint) => {
    if (!live.has(joint)) return;
    const fail = () => new Error(`looseTenonPlan: ${j.a} and ${j.b} are not a loose-tenon joint`);
    const [ia, ib] = [index.get(j.a), index.get(j.b)];
    if (ia === undefined || ib === undefined) throw fail();
    const [lo, hi] = ia < ib ? [ia, ib] : [ib, ia];
    const lj = recognised.find((x) => x.a === lo && x.b === hi);
    if (!lj) throw fail();
    const [bl, bh] = [afterFlat.boards[lo]!, afterFlat.boards[hi]!];
    const centres = lj.pairs.map((q) => {
      const [ml, mh] = [mortisesOf(bl).find((m) => m.id === q.ma)!, mortisesOf(bh).find((m) => m.id === q.mb)!];
      return [worldCentre(bl, ml), worldCentre(bh, mh)] as const;
    });
    const used = new Set<number>();
    const mine = entries.filter((e) => e.joint === joint);
    for (const ea of mine.filter((e) => e.w === 0)) {
      const eb = mine.find((e) => e.w === 1 && e.k === ea.k && e.row === ea.row)!;
      const [ca, cb] = [worldCentre(byId.get(j.a)!, mortiseOf(doc, ea, c)), worldCentre(byId.get(j.b)!, mortiseOf(doc, eb, c))];
      const [cl, ch] = ia < ib ? [ca, cb] : [cb, ca];
      const hit = centres.findIndex(([x, y], n) => !used.has(n) && near(x, cl) && near(y, ch));
      if (hit < 0) throw fail();
      used.add(hit);
    }
  });
  // The marked Domino types (Dominos spec §6, inv 55): one per size the live joints use, in first-use order, unless a type is
  // already marked with it; a clashing name is `uniqueName`'d.
  const newTypes: HardwareType[] = [];
  for (const e of entries) {
    const z = e.domino;
    if (z === undefined || !live.has(e.joint) || doc.hardwareTypes.some((t) => t.domino === z) || newTypes.some((t) => t.domino === z)) continue;
    newTypes.push({ id: nextId(), name: uniqueName(dominoTypeName(z), [...doc.hardwareTypes, ...newTypes]), packSize: DOMINO_PACK, pricePerPack: null, domino: z });
  }
  const doubled = new Set(entries.filter((e) => e.row === 1 && live.has(e.joint)).map((e) => e.joint)).size;
  // Fu 942 M3: every pair recognised on the written document that is neither a live planned joint nor one recognised before, nor
  // (final review I1) a definition COPY of a planned joint: a pair whose two parts' STORAGE is a planned joint's two parts' (the
  // write lands in the definition, so every placement gains it, inv 46). A Shape's users each keep their own storage, so a joint the
  // union completes is never a copy.
  const stored = (id: string) => storageKey(doc, id) ?? id;
  const picked = new Set(ids);
  const livePlanned = taken.filter((_, k) => live.has(k));
  const plannedKeys = new Set(livePlanned.map((j) => pairKey(j.a, j.b)));
  const plannedStorage = new Set(livePlanned.map((j) => pairKey(stored(j.a), stored(j.b))));
  const extra = recognised.map((lj) => [afterFlat.boards[lj.a]!, afterFlat.boards[lj.b]!] as const)
    .filter(([x, y]) => !plannedKeys.has(pairKey(x.id, y.id)) && !already.has(pairKey(x.id, y.id))
      && !plannedStorage.has(pairKey(stored(x.id), stored(y.id))))
    .map(([x, y]) => {
      // Copy review fu 943: a selected part first, then an UNLINKED one (the joint is completed through the linked part), else as found.
      const rank = (b: Board) => (picked.has(b.id) ? 0 : 2) + (b.shape === undefined ? 0 : 1);
      return (rank(y) < rank(x) ? [y.name, x.name] : [x.name, y.name]) as [string, string];
    });
  return { parts, joints: live.size, skipped, skippedIds, newTypes, doubled, ...(extra.length > 0 ? { extra } : {}) };
}

/** Write a loose tenon plan (spec §7.3): the parts through `writePlanned` (`writeBackParts`, keepWorld, inv 46) and `newTypes`
 *  appended (Dominos spec §6), ONE document (one `edit()`, one undo entry). A plan with no parts and no types returns `doc` itself. */
export function applyLooseTenons(doc: SloydDocument, plan: LoosePlan): SloydDocument {
  if (plan.parts.size === 0 && plan.newTypes.length === 0) return doc;
  const written = writePlanned(doc, plan.parts);
  return plan.newTypes.length === 0 ? written : { ...written, hardwareTypes: [...written.hardwareTypes, ...plan.newTypes] };
}

