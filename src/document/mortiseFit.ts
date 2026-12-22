import type { Board, CutFrom, Dimension, Mortise, RectTenon, SloydDocument } from './types';
import type { V3 } from './angleCuts';
import { DIMENSION_ORDER, snapStep } from './geometry';
import { enteredFrom, keepMortisePin, mortiseFor, mortiseNullCause, type WorldTenon } from './aprons';
import { grooveSeatFault, mortiseJointsOf, seatedInMortise, seatSide, standsBeside } from './mortiseJoints';
import { fromOtherFace, grooveUnder, hasStep, isThrough, mortiseClearance, mortiseDepth, mortiseFaults, mortiseFrame, mortiseGroove, mortisesOf, withMortises } from './mortises';
import { looseLockedMortises } from './looseTenons';
import { TAIL_NO_MORTISE } from './slidingDovetailText';
import { builtRectTenons, hasHaunch, isTail, rectTenonCorners, rectTenonsOf, sectionOf } from './rectTenons';
import { legRefusal } from './stretchers';
import { fromWorld, toWorld } from './snapPoints';
import { stockProbe } from './cuts';
import { TOUCH } from './checkTolerances';
import { displayNames, worldParts } from './tree';
import { storageKey } from './treeEdit';
import {
  MORTISE_FIT_BETWEEN, MORTISE_FIT_DONE, MORTISE_FIT_ENDS_CHANGED, MORTISE_FIT_FLARE_ACROSS, MORTISE_FIT_GROOVE_SHORT, MORTISE_FIT_ROUND_TILTED, MORTISE_FIT_INTERNAL, MORTISE_FIT_NO_FACE, MORTISE_FIT_NOW_THROUGH, MORTISE_FIT_SHALLOW, MORTISE_FIT_STEP_CHANGED, MORTISE_FIT_TWO, MORTISE_FIT_WEDGED_BLIND, mortiseFaultText, mortiseFitContainers,
  mortiseFitHaunchAcross, mortiseFitMirrored, mortiseFitTooSteep, rectTenonFaultWords,
} from './rectTenonText';
import { cross, dot, sub } from './vec';
import { EPS } from './tolerance';

/**
 * Mortise to fit (hand-placed tenons spec §5): the ONE fitting planner for a hand-placed rect tenon. Pure; reads the WORLD
 * (`worldParts`: the lean composed, inv 57 R1; hidden parts counted, inv 43). Its sentences are `rectTenonText.ts`'; it takes
 * no `→ units` edge (they name parts only; the lengths the BETWEEN / WEDGED_BLIND sentences and the readout print are formatted in
 * `rectTenonText.ts`, from numbers and the document's `Units`). Every refusal is decided here, before
 * anything is written; the store re-runs it and adds its own gates (`rectTenonHit`, `holesZoneRefusal`).
 */

/** What Mortise to fit will do: the receiver (a world id), the mortise (board-local to it, `mortiseFor`'s), whether it has a
 *  slope or twist, how many world copies of the receiver's stored part it lands in (1 when it is placed once), and whether
 *  the receiver has Shape mates (the mortise is shared, inv 45). */
export interface FitPlan { receiverId: string; mortise: Omit<Mortise, 'id'>; tilted: boolean; copies: number; linked: boolean }

/** What Fit again will do (fu 738): a `FitPlan` whose mortise takes the place (and the id) of the receiver's empty one `replaces`;
 *  `moved` is how far apart the two mouths' centres are when the old one lies clear of the new, 0 when they run into each other. */
export interface MortiseRefit extends FitPlan { replaces: string; moved: number }

/** The trial mortise's id: a `/` is never in a stored id (inv 33), so it cannot be another mortise's. The store mints the real
 *  one (`nextId`); the planner mints none, so a readout memo burns no ids. */
const TRIAL = 'mortise-to-fit/trial';

type P = readonly number[];
const unit = (a: P): V3 => { const l = Math.hypot(a[0]!, a[1]!, a[2]!); return [a[0]! / l, a[1]! / l, a[2]! / l]; };
const neg = (a: P): V3 => [0 - a[0]!, 0 - a[1]!, 0 - a[2]!];
const mean = (ps: readonly P[]): V3 => [0, 1, 2].map((i) => ps.reduce((acc, p) => acc + p[i]!, 0) / ps.length) as V3;
/** A board-local point `[length, width, thickness]` in the world. */
const world = (b: Board, p: P) => toWorld(b, { length: p[0]!, width: p[1]!, thickness: p[2]! });

/** The tenon in the world, as `seatedInMortise` reads it, in BOTH section pairings (fix round 1, controller ruling 1): `w`
 *  with `up` the width edge's world direction (`long` the width, `short` the thickness), `turned` with `up` the thickness
 *  edge's (`long` the thickness, `short` the width) — geometrically the same rectangle; the shoulder's section centre, the
 *  tip's, the unit outward length direction (`into`), and the shoulder plane's unit normal pointing toward the tip (through
 *  three mapped shoulder corners: `toWorld` is affine, so the plane through mapped points is the mapped plane). `t` must
 *  build. */
export function worldTenonOf(a: Board, t: RectTenon, depth: number): { w: WorldTenon; turned: WorldTenon; tip: V3; shoulderN: V3 } {
  const k = rectTenonCorners(a, t);
  const c = mean(k.slice(0, 4));
  const centre = world(a, c);
  const tip = world(a, mean(k.slice(4, 8)));
  const dir = (v: P) => unit(sub(world(a, [c[0] + v[0]!, c[1] + v[1]!, c[2] + v[2]!]), centre));
  const into = dir([t.end === 'max' ? 1 : -1, 0, 0]);
  const up = dir([0, 1, 0]);
  const s0 = world(a, k[0]!);
  let n = unit(cross(sub(world(a, k[1]!), s0), sub(world(a, k[3]!), s0)));
  if (dot(n, into) < 0) n = neg(n);
  // A haunched tenon's strip (spec §6.2): beside the section on `haunchFrom`'s width side, out to `haunchInset` from the part's
  // face there; the step is as deep as the haunch is long plus the clearance `depth − length`.
  const [w0, w1] = sectionOf(a, t).width;
  const haunch = hasHaunch(t) && t.haunchInset !== undefined && t.haunchLength !== undefined
    ? { dir: t.haunchFrom === 'max' ? up : neg(up), width: t.haunchFrom === 'max' ? a.width - t.haunchInset - w1 : w0 - t.haunchInset,
      depth: t.haunchLength + (depth - t.length) }
    : undefined;
  const w: WorldTenon = { centre, into, up, long: t.width, short: t.thickness, depth, ...(haunch ? { haunch } : {}) };
  const { haunch: _h, ...plain } = w;
  return { w, turned: { ...plain, up: dir([0, 0, 1]), long: t.thickness, short: t.width }, tip, shoulderN: n };
}

/** `b`'s `face`/`from` stock face as a world plane: a point on it and its unit OUTWARD normal (three mapped corners, the sense
 *  taken away from the mapped centre of the box). */
export function stockFace(b: Board, face: Dimension, from: CutFrom): { p: V3; n: V3 } {
  const i = DIMENSION_ORDER.indexOf(face);
  const [j, l] = [0, 1, 2].filter((x) => x !== i) as [number, number];
  const size = DIMENSION_ORDER.map((d) => b[d]);
  const at = (u: number, v: number): V3 => {
    const q: V3 = [0, 0, 0];
    q[i] = from === 'max' ? size[i]! : 0;
    q[j] = u;
    q[l] = v;
    return world(b, q);
  };
  const p = at(0, 0);
  let n = unit(cross(sub(at(size[j]!, 0), p), sub(at(0, size[l]!), p)));
  if (dot(n, sub(world(b, size.map((x) => x / 2)), p)) > 0) n = neg(n);
  return { p, n };
}

const NUM_KEYS = ['station', 'inset', 'long', 'short'] as const;
const SLOPE_KEYS = ['tiltAlong', 'tiltAcross', 'twist'] as const;
/** `x` is at planned mortise `m`'s placement: the frame keys equal, the placement, size and slopes within 1e-9 (the plan is
 *  recomputed, so an exact match would miss by an ulp; an absent slope reads 0). Depth and kind are not compared. */
function samePlace(x: Mortise, m: Omit<Mortise, 'id'>): boolean {
  if (x.face !== m.face || x.from !== m.from || x.along !== m.along || x.alongFrom !== m.alongFrom || x.acrossFrom !== m.acrossFrom) return false;
  if (NUM_KEYS.some((k) => Math.abs(x[k] - m[k]) > EPS)) return false;
  return !SLOPE_KEYS.some((k) => Math.abs((x[k] ?? 0) - (m[k] ?? 0)) > EPS);
}

/** `x` is planned (blind) mortise `m` but shallower: `samePlace`, both blind, and `x.depth < m.depth`. */
function shallowerTwin(x: Mortise, m: Omit<Mortise, 'id'>): boolean {
  return samePlace(x, m) && !x.through && !m.through && (x.depth as number) < (m.depth as number) - EPS;
}

/** `x` is at planned mortise `m`'s placement (`samePlace`) but its step differs: stepped and not (a haunch added to or removed
 *  from the tenon after the fit), or stepped otherwise (side, width or depth beyond 1e-9). */
function stepTwin(x: Mortise, m: Omit<Mortise, 'id'>): boolean {
  if (!samePlace(x, m)) return false;
  if (hasStep(x) !== hasStep(m)) return true;
  return hasStep(m) && (x.haunchSide !== m.haunchSide || Math.abs((x.haunchLong as number) - (m.haunchLong as number)) > EPS
    || Math.abs((x.haunchDepth as number) - (m.haunchDepth as number)) > EPS);
}

/** `x` is a BLIND mortise at planned THROUGH mortise `m`'s placement (`samePlace`): a tenon lengthened into the through band
 *  after a blind fit (final review item 1). */
function blindTwin(x: Mortise, m: Omit<Mortise, 'id'>): boolean {
  return m.through === true && !x.through && samePlace(x, m);
}

/**
 * Mortise to fit's plan for rect tenon `tenonId` of WORLD part `boardId` (spec §5.1), or the refusal, in order:
 * 1. the tenon faulted (it must BUILD): its first fault's words (`rectTenonFaultWords`: a `clear` names what it met);
 * 2. the receiver: every OTHER world part with a stock face whose world plane IS the shoulder plane — the shoulder's section
 *    centre on it within `TOUCH`, the face's outward normal the shoulder normal's exact opposite (1e-9), the centre taken onto
 *    the plane on KEPT wood (`stockProbe` without holes and mortises: a face cut away there is no candidate) — and whose
 *    wood (`stockProbe`, holes and mortises left out) holds the centre line `TOUCH` past the shoulder toward the tip (through spec §6.2:
 *    the tip may be in the stock, on its far face or past it — a proud tenon). None: `MORTISE_FIT_NO_FACE`; two or more:
 *    `MORTISE_FIT_TWO`, naming the first two in world order. On a mitred end (a raked leg) the shoulder is not square to the
 *    tenon, so the plane is compared with the SHOULDER's normal, never `−into` (as `seatedInMortise`'s check 5);
 * 3. the two parts' checks (`legRefusal`, called with `[part, receiver]`: a turned-twist lean, the container, a mirrored
 *    instance on the chain, `mortiseFitMirrored`);
 * 4. a mortise of the receiver's already seating the tenon (`seatSide`; at a through one's exit, only when the tenon holds the
 *    joint): `MORTISE_FIT_DONE`;
 * 5. the mortise (`mortiseFor`, planned THROUGH first for the receiver's depth `D`: `L ≥ D − TOUCH` stays through; `L + c < D` is
 *    blind, depth `L + c` (`c` = `mortiseClearance`; a wedged tenon refuses it, `MORTISE_FIT_WEDGED_BLIND`); between them
 *    `MORTISE_FIT_BETWEEN`; planned in both section pairings and the
 *    one with the finite, smaller twist taken, a tie to the width edge's; a HAUNCHED tenon forces `width ↔ long` and the step
 *    (`haunchSide`, `haunchLong`, `haunchDepth = haunchLength + c`), refusing when its width runs across the face) past the
 *    tilt bound: `mortiseFitTooSteep`;
 * 5a. a mortise of the receiver's that is the planned one but shallower (`shallowerTwin`: a tenon lengthened after its fit):
 *    `MORTISE_FIT_SHALLOW` (copy review fu 737; it would otherwise read as meeting another mortise);
 * 5b. a BLIND mortise of the receiver's at the planned THROUGH one's placement (`blindTwin`: a tenon lengthened into the through
 *    band after a blind fit): `MORTISE_FIT_NOW_THROUGH` (final review item 1; it too would read as meeting another mortise);
 * 5c. a mortise of the receiver's at the planned place that differs only in its step (`stepTwin`: a haunch added or removed
 *    after the fit): `MORTISE_FIT_STEP_CHANGED` (it would otherwise read as meeting another mortise);
 * 6. any `mortiseFaults` of it on the receiver with it added (THE decider, the document's band types): its words;
 * 7. it not seating the tenon there (`seatedInMortise`, THE recogniser; support is never granted by proximity):
 *    `MORTISE_FIT_INTERNAL`.
 * `flare` (flared mortises spec M9; read for a WEDGED tenon only): the mortise's flare; it lets a wedged tenon that does not run through take a
 * BLIND one (fox wedging), which without it refuses.
 * Throws for a stale part or tenon id (the store checks them first).
 */
export function mortiseToFitPlan(doc: SloydDocument, boardId: string, tenonId: string, flare?: number): FitPlan | string {
  const straight = aimMortise(doc, boardId, tenonId);
  if (typeof straight === 'string') return straight;
  const aim = withFlare(straight, flare);
  if (typeof aim === 'string') return aim;
  const { part, t, receiver, m, nameOf } = aim;
  // The tenon's own mortise, too shallow (a Length edit after the fit): every stored key the planned one's but a smaller depth.
  if (mortisesOf(receiver).some((x) => shallowerTwin(x, m))) return MORTISE_FIT_SHALLOW(nameOf(part), nameOf(receiver));
  // The tenon's own blind mortise, now that the tenon runs through (a Length edit into the through band after a blind fit).
  if (mortisesOf(receiver).some((x) => blindTwin(x, m))) return MORTISE_FIT_NOW_THROUGH(nameOf(part), nameOf(receiver));
  // A mortise at the planned place that differs only in its step (the tenon's haunch added or removed after the fit).
  if (mortisesOf(receiver).some((x) => stepTwin(x, m))) return MORTISE_FIT_STEP_CHANGED(nameOf(part), nameOf(receiver));
  // A mortise at the planned place whose ends differ (the tenon rounded or squared after the fit; fu 926).
  if (mortisesOf(receiver).some((x) => samePlace(x, m) && (x.ends === 'round') !== (m.ends === 'round'))) return MORTISE_FIT_ENDS_CHANGED(nameOf(part), nameOf(receiver), t.ends === 'round');
  return judged(doc, aim, receiver, { ...m, id: TRIAL }) ?? planned(doc, aim, m);
}

/** One stock face of another part. */
export interface PartFace { b: Board; entry: { face: Dimension; from: CutFrom } }

/** Whether `b`'s wood can come near the line through `c` along the unit `into` (or, with none, the point `c`): its box's centre within
 *  2.5 half diagonals of it. A lean may stretch the box (inv 59: a shear of slopes up to 1 either way, under 1 + √2 times), so this
 *  only ever passes too much; it spares a part far off its six planes. */
export function mayReach(b: Board, c: P, into?: P): boolean {
  const v = sub(world(b, [b.length / 2, b.width / 2, b.thickness / 2]), c);
  const along = into ? dot(v, into) : 0;
  return Math.sqrt(Math.max(0, dot(v, v) - along * along)) <= 1.25 * Math.hypot(b.length, b.width, b.thickness) + TOUCH;
}

/** Whether the world point `q` on `b`'s stock face, and the point `TOUCH` further along `into`, are kept wood (fix round 1, ruling
 *  3): `stockProbe` (cuts, angle cuts, curves and profiles, a rect tenon's waste) with the part's holes and mortises left out — a bore
 *  or an existing mortise in the face is not a cut-away face (`mortiseFaults` judges those; a seated one is DONE). `q`'s face
 *  coordinate is set exactly; the tip may be in the stock, on its far face or past it (a proud tenon). */
export function onKeptFace(b: Board, { face, from }: PartFace['entry'], q: V3, into: P, part: Board, t: RectTenon): boolean {
  const on = fromWorld(b, q);
  on[face] = from === 'max' ? b[face] : 0;
  // Off the stock's box is off its wood: decided before the probe is built, which costs far more.
  if (DIMENSION_ORDER.some((d) => on[d] < -TOUCH || on[d] > b[d] + TOUCH)) return false;
  const kept = stockProbe(withMortises({ ...b, holes: [] }, []));
  // Over a groove on this face (fu 759, G7): the shoulder standing on the face either side of it, the wood under its floor is what must be there. Over a
  // cut as wide as the shoulder the face is cut away.
  const groove = grooveUnder(b, face, from, DIMENSION_ORDER.map((d) => on[d]) as unknown as V3);
  if (groove !== null) {
    if (!standsBeside(part, t, b, face, groove.region)) return false;
    const deep = groove.depth;
    const at = (s: number) => ({ ...on, [face]: from === 'max' ? b[face] - s : s });
    return kept(at(deep)) && kept(at(deep + TOUCH));
  }
  return kept(on) && kept(fromWorld(b, [0, 1, 2].map((i) => q[i]! + TOUCH * into[i]!) as unknown as V3));
}

/** The other parts' stock faces the built tenon `t`'s shoulder lies on: the planes opposed, the shoulder's centre within `TOUCH` of the
 *  face and on kept wood. */
export function facesOnShoulder(all: readonly Board[], part: Board, t: RectTenon): PartFace[] {
  const { w, shoulderN } = worldTenonOf(part, t, t.length);
  const hits: PartFace[] = [];
  for (const b of all) {
    if (b.id === part.id || !mayReach(b, w.centre)) continue;
    for (const face of DIMENSION_ORDER) for (const from of ['min', 'max'] as const) {
      const f = stockFace(b, face, from);
      const opposed = Math.hypot(...[0, 1, 2].map((i) => f.n[i]! + shoulderN[i]!)) <= EPS;
      const off = dot(f.n, sub(w.centre, f.p));
      if (!opposed || Math.abs(off) > TOUCH) continue;
      const q: V3 = [w.centre[0] - off * f.n[0], w.centre[1] - off * f.n[1], w.centre[2] - off * f.n[2]];
      if (onKeptFace(b, { face, from }, q, w.into, part, t)) hits.push({ b, entry: { face, from } });
    }
  }
  return hits;
}

interface Aim { all: readonly Board[]; part: Board; t: RectTenon; receiver: Board; m: Omit<Mortise, 'id'>; nameOf: (b: Board) => string;
  /** A wedged tenon that does not run through (else null): why a straight mortise won't do, and, null for none, why a flared blind one won't. */
  blind: { straight: string; flared: string | null } | null;
  /** Why the mortise won't flare: the tenon's width lies ACROSS it, so its wedges would spread past the long sides (M9); null when it may. */
  noFlare: string | null }

/** Whether a mortise for `t` may flare (flared mortises spec M2, M9): a wedged tenon, square-edged, with no haunch. */
export const mayFlare = (t: RectTenon) => t.wedges !== undefined && takesFlare(t);
/** Whether a flared mortise can fit `t` at all (M2: never round-ended or stepped). */
const takesFlare = (t: RectTenon) => t.ends !== 'round' && !hasHaunch(t);

/** The aim with the mortise's `flare` (undefined: straight), or why a wedged tenon that does not run through has no mortise. A `kept` one (Fit again,
 *  M10) is the mortise's own: it stays whatever the tenon's wedges do, unless the tenon can no longer take one. */
function withFlare(aim: Aim, flare: number | undefined, kept = false): Aim | string {
  const flared = flare !== undefined && (kept ? takesFlare(aim.t) : mayFlare(aim.t));
  if (flared && !kept && aim.noFlare !== null) return aim.noFlare;
  const refused = aim.blind && (flared ? aim.blind.flared : aim.blind.straight);
  if (refused !== null) return refused;
  return flared ? { ...aim, m: { ...aim.m, flare } } : aim;
}

/** Steps 1 to 5 of `mortiseToFitPlan`: the receiver and the mortise planned in it, before any of its own mortises is judged. */
function aimMortise(doc: SloydDocument, boardId: string, tenonId: string): Aim | string {
  // Mortise to fit and Fit again both ask on every change of the document (the panel): one answer per document (never written, inv 1).
  let own = aims.get(doc);
  if (!own) aims.set(doc, own = new Map());
  const key = JSON.stringify([boardId, tenonId]);
  const kept = own.get(key);
  if (kept !== undefined) return kept;
  const aim = findAim(doc, boardId, tenonId);
  own.set(key, aim);
  return aim;
}
const aims = new WeakMap<SloydDocument, Map<string, Aim | string>>();

function findAim(doc: SloydDocument, boardId: string, tenonId: string): Aim | string {
  const all = worldParts(doc);
  const part = all.find((b) => b.id === boardId);
  const t = part && rectTenonsOf(part).find((x) => x.id === tenonId);
  if (!part || !t) throw new Error(`mortiseToFitPlan: no tenon ${tenonId} on ${boardId}`);
  const names = displayNames(doc);
  const nameOf = (b: Board) => names.get(b.id) ?? b.name;

  const fault = rectTenonFaultWords(part, t)[0];
  if (fault) return fault;
  if (isTail(t)) return TAIL_NO_MORTISE;   // sliding dovetails spec S4

  const { w, turned } = worldTenonOf(part, t, t.length + mortiseClearance(doc.units));
  const hits = facesOnShoulder(all, part, t);
  if (hits.length === 0) return MORTISE_FIT_NO_FACE(nameOf(part));
  if (hits.length > 1) return MORTISE_FIT_TWO(nameOf(hits[0]!.b), nameOf(hits[1]!.b));
  const { b: receiver, entry } = hits[0]!;

  const refused = legRefusal(doc, [part, receiver], nameOf, mortiseFitMirrored, mortiseFitContainers(nameOf(part), nameOf(receiver)));
  if (refused) return refused;
  // At an exit (fu 1131, E7) it is done only when this tenon HOLDS the hole: an apron on the leg's other face may.
  const sides = mortisesOf(receiver).map((m) => seatSide(part, t, receiver, m, doc.bandTypes));
  if (sides.includes('mouth') || (sides.includes('exit')
    && mortiseJointsOf(all, doc.bandTypes).some((j) => all[j.tenonPart]!.id === part.id && j.tenon === t.id))) return MORTISE_FIT_DONE(nameOf(part));

  // Both pairings (ruling 1): the one whose twist is finite and smaller in magnitude, a tie to the width edge's. A width edge
  // lying along the face's across axis (a flat rail into a post) gives the width pairing an infinite twist. The slopes are
  // the bore's, the same for both, so both are null or neither.
  // Planned THROUGH first: its axis length `D` (mortiseDepth) decides through / blind / refuse below; the pairing and the
  // slopes do not depend on the depth.
  // A haunched tenon forces `width ↔ long` (spec §6.2): HT-R8's twist rule yields; a width edge across the face (no finite
  // twist) or a tilt past the bound refuses as too steep.
  const byWidth = mortiseFor(receiver, entry, { ...w, through: true });
  const byThickness = w.haunch ? null : mortiseFor(receiver, entry, { ...turned, through: true });
  const twistOf = (x: Omit<Mortise, 'id'> | null) => (x === null ? Number.NaN : Math.abs(x.twist ?? 0));
  const [tw, tt] = [twistOf(byWidth), twistOf(byThickness)];
  const useTurned = Number.isFinite(tt) && !(tw <= tt);
  const thru = useTurned ? byThickness : byWidth;
  if (thru === null) {
    // Copy review fu 756 F: a null with the haunch but not without it is the haunch pairing (the width edge across the face: an
    // infinite twist); the tilt bound does not read the haunch, so a null without it is the real tilt-bound refusal.
    if (mortiseNullCause(receiver, entry, { ...w, through: true }) === 'haunch') return mortiseFitHaunchAcross(nameOf(part), nameOf(receiver));
    return mortiseFitTooSteep(nameOf(receiver));
  }
  const pairing = useTurned ? turned : w;
  // Through or blind from the tenon's length `L` against the receiver's through depth `D` and the clearance `c` (spec §6.2).
  const L = t.length;
  const D = mortiseDepth(receiver, { ...thru, id: TRIAL });
  const c = mortiseClearance(doc.units);
  const isThru = L >= D - TOUCH;
  // A wedged tenon that does not plan through needs the far face, whatever the band (the between band's "shorten it" would
  // lead straight into this refusal).
  // Whether a flare lets it be blind is the caller's (`withFlare`), once it knows the flare.
  const between = !isThru && !(L + c < D) ? MORTISE_FIT_BETWEEN(nameOf(part), nameOf(receiver), D - L, L + c - D + snapStep(doc.units), doc.units) : null;
  const blind = !isThru && t.wedges !== undefined ? { straight: MORTISE_FIT_WEDGED_BLIND(nameOf(part), D - L, doc.units, mayFlare(t) && !useTurned && between === null), flared: between } : null;
  if (blind === null && between !== null) return between;
  // Blind: planned again at the tenon's own depth `L + c` (`pairing.depth`), so the keys stay in `MORTISE_FIELDS` order.
  const cut: Omit<Mortise, 'id'> = isThru ? thru : mortiseFor(receiver, entry, pairing)!;
  // Round ends (fu 926, spec §6): the mortise takes the tenon's; a round mortise can never tilt (inv 67), so a round tenon whose
  // mortise would tilt or twist (a raked leg) is refused.
  if (t.ends === 'round' && ((cut.tiltAlong ?? 0) !== 0 || (cut.tiltAcross ?? 0) !== 0 || (cut.twist ?? 0) !== 0)) return MORTISE_FIT_ROUND_TILTED;
  const flat: Omit<Mortise, 'id'> = t.ends === 'round' ? { ...cut, ends: 'round' } : cut;
  // A haunch no longer than its groove is deep fills the groove (fu 759, G6): the step is the groove, and nothing more is cut for it.
  const groove = t.haunchLength === undefined || flat.haunchDepth === undefined ? null : mortiseGroove(receiver, { ...flat, id: TRIAL });
  const m = groove && t.haunchLength! <= groove.depth + EPS ? { ...flat, haunchDepth: groove.depth } : flat;
  return { all, part, t, receiver, m, nameOf, blind, noFlare: useTurned ? MORTISE_FIT_FLARE_ACROSS(nameOf(part), nameOf(receiver)) : null };
}

/** Steps 6 and 7: `row` added to `on` (the receiver, without the mortise it replaces) faults, or does not seat the tenon; else null. */
function judged(doc: SloydDocument, { part, t, nameOf }: Aim, on: Board, row: Mortise): string | null {
  const trial = withMortises(on, [...mortisesOf(on), row]);
  const faults = mortiseFaults(trial, row, doc.bandTypes);
  if (faults.length > 0) return mortiseFaultText(faults[0]!, trial, row);
  // In a groove (fu 759, G10): why the tenon does not sit there.
  const groove = grooveSeatFault(part, t, trial, row);
  if (groove === 'short') return MORTISE_FIT_GROOVE_SHORT(nameOf(part), nameOf(on));
  return seatedInMortise(part, t, trial, row, doc.bandTypes) ? null : MORTISE_FIT_INTERNAL;
}

/** The world parts whose mortises are the receiver's own (inv 45): one Shape's users, or one stored part's placements. */
function sharing(doc: SloydDocument, all: readonly Board[], receiver: Board): Board[] {
  const key = storageKey(doc, receiver.id);
  return all.filter((u) => u.id === receiver.id || (key !== null && storageKey(doc, u.id) === key) || (receiver.shape !== undefined && u.shape === receiver.shape));
}

/** The plan for mortise `m` in the receiver, once judged. */
function planned(doc: SloydDocument, { all, receiver }: Aim, m: Omit<Mortise, 'id'>): FitPlan {
  const key = storageKey(doc, receiver.id);
  const copies = key === null ? 1 : all.filter((u) => storageKey(doc, u.id) === key).length;
  const linked = receiver.shape !== undefined
    && all.some((u) => u.id !== receiver.id && u.shape === receiver.shape && (key === null || storageKey(doc, u.id) !== key));
  return { receiverId: receiver.id, mortise: m, tilted: m.tiltAlong !== undefined || m.tiltAcross !== undefined || m.twist !== undefined, copies, linked };
}

/** Mortise `x`'s mouth centre on `b`, in the world. */
const mouthOf = (b: Board, x: Mortise) => world(b, mortiseFrame(b, x).centre);

/**
 * The receiver's EMPTY mortise Fit again takes over for planned mortise `m` (fu 738), or null for none. Nothing stored ties a
 * mortise to its tenon, so it is found from the geometry, every time:
 * - on the planned one's face (or, through, on the opposite one: the same hole from its other side), no Domino's;
 * - the ONE the planned mortise runs into (`mortiseFaults`' own `meets`, between the two alone), whatever its size: two cannot
 *   both stay. Two of them: null, for the user to choose;
 * - else, of those of the planned one's size (either way round), the nearest mouth; two equally near: null;
 * - EMPTY on every part that shares it (`sharing`): no rect tenon of any part is seated there (`seatedInMortise`, not the joint's
 *   claim: a tenon at an exit counts), and it is half of no loose pair. This tenon seated in a linked copy counts too: moving the
 *   mortise would unseat it.
 */
function emptyMortise(doc: SloydDocument, { all, receiver }: Aim, m: Omit<Mortise, 'id'>): { x: Mortise; moved: number } | null {
  const row: Mortise = { ...m, id: TRIAL };
  const onFace = mortisesOf(receiver).filter((x) => x.domino === undefined && x.face === m.face && (x.from === m.from || isThrough(x)));
  if (onFace.length === 0) return null;
  const mates = sharing(doc, all, receiver);
  const locked = looseLockedMortises(doc, receiver.id);
  const empty = onFace.filter((x) => !locked.has(x.id) && !mates.some((g) => {
    const own = mortisesOf(g).find((y) => y.id === x.id);
    return own !== undefined && all.some((a) => a.id !== g.id && builtRectTenons(a).some((t) => seatedInMortise(a, t, g, own, doc.bandTypes)));
  }));
  const meets = empty.filter((x) => mortiseFaults(withMortises({ ...receiver, holes: [] }, [x, row]), row, doc.bandTypes).includes('meets'));
  if (meets.length > 0) return meets.length === 1 ? { x: meets[0]!, moved: 0 } : null;
  const same = (p: number, q: number) => Math.abs(p - q) <= EPS;
  const at = mouthOf(receiver, row);
  const near = empty.filter((x) => (same(x.long, m.long) && same(x.short, m.short)) || (same(x.long, m.short) && same(x.short, m.long)))
    .map((x) => {
      const y = x.from === m.from ? x : fromOtherFace(receiver, x);
      return { x, moved: y === null ? Infinity : Math.hypot(...sub(mouthOf(receiver, y), at)) };
    }).filter((n) => n.moved < Infinity).sort((p, q) => p.moved - q.moved);
  if (near.length === 0 || (near.length > 1 && near[1]!.moved - near[0]!.moved <= EPS)) return null;
  return near[0]!;
}

/**
 * Fit again's plan for rect tenon `tenonId` of world part `boardId` (fu 738): `mortiseToFitPlan`'s mortise in the place of the
 * receiver's `emptyMortise`, judged on the receiver WITHOUT that one. Null when nothing is offered: the tenon is already seated or
 * lands on no face (`mortiseToFitPlan` says which), or no one empty mortise is its to take. A sentence when the new mortise cannot
 * be cut. A through hole cut from the far face stays cut from it (`enteredFrom`, inv 67), and a pinned tenon's mortise keeps its
 * pin (`keepMortisePin`, D8). Throws for a stale part or tenon id, as `mortiseToFitPlan`.
 */
export function mortiseRefitPlan(doc: SloydDocument, boardId: string, tenonId: string, flare?: number): MortiseRefit | string | null {
  const straight = aimMortise(doc, boardId, tenonId);
  if (typeof straight === 'string') return null;
  const { receiver, t } = straight;
  const old = emptyMortise(doc, straight, straight.m);
  if (!old) return null;
  // The old one's flare is kept unless one is given (M10), on the plan before it is judged: unlike a pin, a flare can fault it.
  const aim = flare !== undefined ? withFlare(straight, flare) : withFlare(straight, old.x.flare, true);
  if (typeof aim === 'string') return null;
  const cut = enteredFrom(receiver, { ...aim.m, id: old.x.id }, old.x);
  const pinned = t.pinDiameter === undefined ? null : old.x.from === cut.from ? old.x : fromOtherFace(receiver, old.x);
  const row = keepMortisePin(cut, pinned);
  const on = withMortises(receiver, mortisesOf(receiver).filter((x) => x.id !== old.x.id));
  const refused = judged(doc, aim, on, row);
  if (refused) return refused;
  const { id: replaces, ...m } = row;
  return { ...planned(doc, aim, m), replaces, moved: old.moved };
}
