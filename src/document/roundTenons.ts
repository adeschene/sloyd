import { type AngleCut, type Board, type CurveSegment, type Dimension, type Region, type RoundTenon } from './types';
import { honouredHoles } from './holeFaults';
import type { CurveSpan, ViewCurve } from './curves';
import { DIMENSION_ORDER } from './geometry';
import { clippedRegion, cutRemovesNothing } from './cuts';
import { deepestCorner, depthAt, endCutOf, keptHalfSpace, touchedRegion, type V3 } from './angleCuts';
import { holeRegion, mm, type Hole } from './holes';
import { featureMeetsBox, profileClearOfDisc, shapedFeatures } from './featureRegions';
import { mortiseRegion, mortisesOf } from './mortises';
import type { Units } from '../units/length';
import { EPS } from './tolerance';

/**
 * Every field of `RoundTenon` that decides "same tenon": all but `id` (round tenons spec §3.1). A TABLE CHECKED AGAINST THE
 * TYPE (invariant 40's pattern): a new `RoundTenon` field fails `tsc` here until it is listed.
 */
export const TENON_FIELDS = {
  end: true, diameter: true, length: true, depth: true, taper: true,
  wedges: true, wedgeDepth: true, wedgeKerf: true, wedgeSpread: true, wedgeAngle: true, wedgeMaterial: true, wedgeFat: true,
  pinDiameter: true, pinAt: true, pinAcross: true, pinTurn: true, pinTilt: true,
  slopeWidth: true, slopeThickness: true,
} as const satisfies Record<Exclude<keyof RoundTenon, 'id'>, true>;

const TENON_KEYS = Object.keys(TENON_FIELDS) as (keyof typeof TENON_FIELDS)[];
const REQUIRED: ReadonlySet<string> = new Set(['end', 'diameter', 'length']);

/**
 * The kerf's normal angle about the tenon's axis in RADIANS (fu 1099 (h), spec §4): in (width, thickness) section coordinates the
 * normal sits at θ = `wedgeAngle` from +width when the kerf spreads `width`, and at θ = `wedgeAngle` + 90° when it spreads
 * `thickness`. Needs `wedgeSpread` (a tenon without a wedge has no kerf).
 */
export function kerfTheta(t: Pick<RoundTenon, 'wedgeSpread' | 'wedgeAngle'>): number {
  return ((t.wedgeAngle ?? 0) + (t.wedgeSpread === 'thickness' ? 90 : 0)) * Math.PI / 180;
}

/** Reduce degrees into (-90, 90] (a kerf is a line: θ and θ + 180° are one). */
const lineDeg = (d: number): number => { const r = ((d + 90) % 180 + 180) % 180 - 90; return r === -90 ? 90 : r; };

/**
 * Fold any kerf direction (a spread and a finite angle in degrees) to its ONE stored form: the angle in (-45°, 45°] about
 * whichever spread it is nearest, rounded to 0.1° BEFORE the spread is chosen, and no `wedgeAngle` key when it rounds to 0 (|angle| < 0.05; fu 1099 (h), spec §4: absent is
 * never 0). Width 45 and thickness -45 are one kerf; exactly one of the two spreads has it in (-45, 45], so no tie rule.
 */
export function foldKerf(spread: 'width' | 'thickness', angle: number): { wedgeSpread: 'width' | 'thickness'; wedgeAngle?: number } {
  // Degrees from the radians θ, ROUNDED FIRST to 0.1° (which also absorbs the radian round trip's noise at the 45° boundary),
  // and only then choose the spread, so a stored angle is always inside (-45, 45] and a second fold changes nothing.
  const deg = Math.round(lineDeg(kerfTheta({ wedgeSpread: spread, wedgeAngle: angle }) * 180 / Math.PI) * 10) / 10;
  const onWidth = deg > -45 && deg <= 45;
  const wedgeSpread = onWidth ? 'width' : 'thickness';
  const a = Math.round(lineDeg(onWidth ? deg : deg - 90) * 10) / 10;
  return a === 0 ? { wedgeSpread } : { wedgeSpread, wedgeAngle: a };
}

/** One tenon's comparable values as a string, exact: `String()` round-trips a double, and `-0` is told apart from 0. */
export function tenonValues(t: Omit<RoundTenon, 'id'>): string {
  // An ABSENT optional field adds nothing; a present OPTIONAL one is named (`key=value`), so two different optional fields with
  // one value (a stretcher's `depth` 5, fu 479, and a `taper` 5, fu 449) are never the same tenon (fu 1099 (b): found by reading,
  // closed with the wedge keys). The three required fields keep their bare values.
  return TENON_KEYS.filter((k) => t[k] !== undefined).map((k) => {
    const v = t[k];
    const s = typeof v === 'number' && Object.is(v, -0) ? '-0' : String(v);
    return REQUIRED.has(k) ? s : `${k}=${s}`;
  }).join('|');
}

/** Exact equality on every TENON_FIELDS field (stored values, invariant 18). */
export function sameTenon(a: Omit<RoundTenon, 'id'>, b: Omit<RoundTenon, 'id'>): boolean {
  return tenonValues(a) === tenonValues(b);
}

/** A copy that is not the same object, so no two parts ever hold one tenon. */
export function copyTenon(t: RoundTenon): RoundTenon {
  return { ...t };
}

/** Whether the tenon stores a pin (fu 1099 (d), round pins spec R2): the group is all or nothing, so one key decides. */
export function hasRoundPin(t: Pick<RoundTenon, 'pinDiameter'>): boolean {
  return t.pinDiameter !== undefined;
}

/** A tenon's pin group as stored, for a re-fit or a field edit to keep (fu 1099 (d), round pins spec R8); `{}` when unpinned. */
export function tenonPinKeys(t: Pick<RoundTenon, 'pinDiameter' | 'pinAt' | 'pinAcross' | 'pinTurn' | 'pinTilt'>): Pick<RoundTenon, 'pinDiameter' | 'pinAt' | 'pinAcross' | 'pinTurn' | 'pinTilt'> {
  return t.pinDiameter === undefined || t.pinAt === undefined || t.pinAcross === undefined ? {}
    : { pinDiameter: t.pinDiameter, pinAt: t.pinAt, pinAcross: t.pinAcross, ...(t.pinTurn !== undefined ? { pinTurn: t.pinTurn } : {}),
      ...(t.pinTilt !== undefined ? { pinTilt: t.pinTilt } : {}) };
}

/**
 * An oblique pin's ONE stored form (fu 1106, staked pins spec K3). The pin is a LINE: its section angle Φ = (width 0 | thickness
 * 90) + `turn` is stored in (−45, 135], and Φ + 180 is the same line with the tilt negated (the tilt is toward the tip along the
 * pin's own sense). Sign flips and ±90/±180 shifts only, so a fold of a folded value, and a mirror pair, are byte-exact. Zero
 * angles are written ABSENT.
 */
export function foldPin(across: 'width' | 'thickness', turn: number, tilt: number): { pinAcross: 'width' | 'thickness'; pinTurn?: number; pinTilt?: number } {
  let a = across, tu = turn, ti = tilt;
  // Into (−45, 45] on one base: past 45 the other base (Φ unchanged), below −45 likewise; a step across 135/−45 is the Φ+180 wrap.
  for (let k = 0; k < 4 && !(tu > -45 && tu <= 45); k++) {
    if (tu > 45) {
      if (a === 'width') { a = 'thickness'; tu -= 90; } else { a = 'width'; tu -= 90; ti = -ti; }
    } else if (a === 'thickness') { a = 'width'; tu += 90; } else { a = 'thickness'; tu += 90; ti = -ti; }
  }
  return { pinAcross: a, ...(tu !== 0 ? { pinTurn: tu } : {}), ...(ti !== 0 ? { pinTilt: ti } : {}) };
}

const NONE: readonly RoundTenon[] = [];

/** Canonical order: `min` first. */
const byEnd = (p: RoundTenon, q: RoundTenon) => (p.end === q.end ? 0 : p.end === 'min' ? -1 : 1);

/** The part's tenons, canonical order; an absent key reads as none. */
export function tenonsOf(b: Pick<Board, 'tenons'>): readonly RoundTenon[] {
  return b.tenons ?? NONE;
}

export function hasTenons(b: Pick<Board, 'tenons'>): boolean {
  return (b.tenons?.length ?? 0) > 0;
}

/** The tenon on an end of the part's length, if any. */
export function tenonAt(b: Pick<Board, 'tenons'>, end: RoundTenon['end']): RoundTenon | undefined {
  return b.tenons?.find((t) => t.end === end);
}

/** The part with these tenons, `min` first. An empty list REMOVES the key (a tenon-free part has none: never `[]`, never
 *  `undefined`). */
export function withTenons<B extends Pick<Board, 'tenons'>>(b: B, ts: readonly RoundTenon[]): B {
  const { tenons: _drop, ...rest } = b;
  if (ts.length === 0) return rest as B;
  return { ...rest, tenons: [...ts].sort(byEnd) } as B;
}

/** `t` with one shoulder slope negated; the same object when it has none (never `-0`: a stored slope is never 0). */
const negated = (t: RoundTenon, k: 'slopeWidth' | 'slopeThickness'): RoundTenon => (t[k] === undefined ? t : { ...t, [k]: -t[k] });

/** Tenons reflected along dimension `d` (round tenons spec §3.1, inv 44): a FLAG FLIP, never arithmetic. Along the length
 *  each `end` swaps and the list is re-sorted, `min` first. Across the width or thickness a TURNED kerf (fu 1099 (h), spec §4)
 *  reverses its turn, `foldKerf(spread, -angle)` (which may flip the spread: width 45 becomes thickness 45); an unturned
 *  tenon keeps its object and, with none turned, the SAME array comes back. Its own inverse. */
export function mirrorTenons(ts: RoundTenon[], d: Dimension): RoundTenon[] {
  // An oblique pin's tilt is toward the tip, which moves with the end: a length mirror keeps both angles (fu 1106, K3).
  // A sloped shoulder (fu 478, F5): the station reverses along the length, so both slopes negate; across, that one does.
  if (d === 'length') return ts.map((t): RoundTenon => ({ ...negated(negated(t, 'slopeWidth'), 'slopeThickness'), end: t.end === 'min' ? 'max' : 'min' })).sort(byEnd);
  const across = d === 'width' ? 'slopeWidth' : 'slopeThickness';
  if (!ts.some((t) => t.wedgeAngle !== undefined || t.pinTurn !== undefined || t.pinTilt !== undefined || t[across] !== undefined)) return ts;
  return ts.map((t0): RoundTenon => {
    const t = negated(t0, across);
    let out = t;
    if (t.wedgeAngle !== undefined && t.wedgeSpread !== undefined) {
      const { wedgeAngle: _a, ...rest } = t;
      out = { ...rest, ...foldKerf(t.wedgeSpread, -t.wedgeAngle) };
    }
    if (out.pinAcross !== undefined && (out.pinTurn !== undefined || out.pinTilt !== undefined)) {
      // Across a section dimension the turn negates; the tilt negates when the mirror reverses the pin's own base direction
      // (the line is then re-read pointing the other way, staked pins spec K3).
      const { pinTurn: tu = 0, pinTilt: ti = 0, ...rest } = out;
      out = { ...rest, ...foldPin(out.pinAcross, -tu, out.pinAcross === d ? -ti : ti) };
    }
    return out;
  });
}

/**
 * A part's tenons lowered back through ONE mirror along `d` (round tenons spec §3.1; treeEdit's lowerHoles, inv 44, 46):
 * `mirrorTenons`, its own inverse; a tenon equal to the stored one with the same id maps back to THAT object, and when all
 * are reused, the stored array (an untouched list is never rewritten). A draft with no tenons (none, or a removal) adds no
 * key: its own key, present or absent, is the after-state's, as `lowerLean`'s.
 */
export function lowerTenons(stored: RoundTenon[] | undefined, draft: Pick<Board, 'tenons'>, d: Dimension): { tenons?: RoundTenon[] } {
  if (!draft.tenons || draft.tenons.length === 0) return {};
  const byId = new Map((stored ?? []).map((t) => [t.id, t]));
  const out = mirrorTenons(draft.tenons, d).map((t) => {
    const s = byId.get(t.id);
    return s && sameTenon(s, t) ? s : t;
  });
  return { tenons: stored && out.length === stored.length && out.every((t, i) => t === stored[i]) ? stored : out };
}

/** The step a FITTED tenon's length rounds up to (round tenons spec §6.1, Global Constraints): 1/64" in an imperial
 *  project, 0.1 mm in a metric one (the hole grid's fine steps). A type-only `Units` import: no text is produced here. */
export const TENON_STEP = { imperial: 1 / 64, metric: mm(0.1) } as const;
export const tenonStep = (units: Units): number => (units.display === 'metric-mm' ? TENON_STEP.metric : TENON_STEP.imperial);

// ---- The zone and the faults (round tenons spec §3.2, §3.3) ------------------------------------------------------


/** The end's own cut: moved to `angleCuts.ts` (a leaf, so `miterSlots.ts` reads it without an import cycle); re-exported. */
export { endCutOf } from './angleCuts';

/** Depth into the length from the end face at the centre of the section (where the miter plane meets the axis, as
 *  `levelPlan` reads it); 0 for a square end or an `'other'` one. EXACT on a compound miter too, by construction: its
 *  across term is anchored at the through dimension's centre, so `depthAt` at the centre station is its full depth there
 *  (square-set legs spec §3.1). */
function centreDepth(b: Pick<Board, Dimension | 'angleCuts'>, end: RoundTenon['end']): number {
  const c = endCutOf(b, end);
  // Clamped: a miter that reaches depth 0 inside the section (a corner clip) extrapolates negative at the centre, and the
  // end face's centre is never outside the part.
  return c && c !== 'other' ? Math.max(0, depthAt(c, b[c.along] / 2)) : 0;
}

/** The deepest the end's miter reaches into the length over the 4 section corners (the full depth is affine in the
 *  station and cross position, so a corner is the extreme: `deepestCorner`, a compound miter's across term included);
 *  0 for a square end. */
export function deepestDepth(b: Pick<Board, Dimension | 'angleCuts'>, end: RoundTenon['end']): number {
  const c = endCutOf(b, end);
  if (!c || c === 'other') return 0;
  return deepestCorner(c, b);
}

/**
 * The shoulder's length coordinate: `length` inward from the end's centre — `L − length` (max) or `length` (min) on a
 * square end; on a mitered end the centre is where the miter meets the axis (`depthAt` at the centre station).
 */
export function shoulderAt(b: Pick<Board, Dimension | 'angleCuts'>, t: Pick<RoundTenon, 'end' | 'length'>): number {
  const d = centreDepth(b, t.end);
  return t.end === 'min' ? d + t.length : b.length - d - t.length;
}

/** The steepest shoulder slope a tenon may store (fu 478, F1). */
export const MAX_SHOULDER_SLOPE = 1.5;

/** Whether a tenon's shoulder is SLOPED (fu 478): cut to a face that is not square to the length. */
export function slopedShoulder(t: Pick<RoundTenon, 'slopeWidth' | 'slopeThickness'>): boolean {
  return t.slopeWidth !== undefined || t.slopeThickness !== undefined;
}

type Shouldered = Pick<RoundTenon, 'end' | 'length' | 'slopeWidth' | 'slopeThickness'>;

/** THE sloped shoulder's length station at section point (`w`, `th`) (fu 478, F2): `shoulderAt` where the axis crosses it. */
export function shoulderStationAt(b: Pick<Board, Dimension | 'angleCuts'>, t: Shouldered, w: number, th: number): number {
  const s = shoulderAt(b, t);
  return slopedShoulder(t) ? s + (t.slopeWidth ?? 0) * (w - b.width / 2) + (t.slopeThickness ?? 0) * (th - b.thickness / 2) : s;
}

/** How far a sloped shoulder strays from its centre station over the section's corners; 0 for a square one. */
export function shoulderReach(b: Pick<Board, Dimension>, t: Pick<RoundTenon, 'slopeWidth' | 'slopeThickness'>): number {
  return Math.abs(t.slopeWidth ?? 0) * b.width / 2 + Math.abs(t.slopeThickness ?? 0) * b.thickness / 2;
}

/** The shoulder's INNERMOST station over the section (F4): where the full stock surely ends; `shoulderAt` when square. */
export function innerShoulderAt(b: Pick<Board, Dimension | 'angleCuts'>, t: Shouldered): number {
  return shoulderAt(b, t) + (t.end === 'min' ? 1 : -1) * shoulderReach(b, t);
}

/** The shoulder's plane as half-spaces, `n·x + d ≥ 0` kept, board-local: `stock` the part's side, `back` the tenon's. */
export function shoulderSides(b: Pick<Board, Dimension | 'angleCuts'>, t: Shouldered): { stock: { n: V3; d: number }; back: { n: V3; d: number } } {
  const u = t.end === 'max' ? 1 : -1;
  const s = shoulderAt(b, t);
  if (!slopedShoulder(t)) return { stock: { n: [-u, 0, 0], d: u * s }, back: { n: [u, 0, 0], d: -u * s } };
  const sw = t.slopeWidth ?? 0, st = t.slopeThickness ?? 0;
  const m = Math.hypot(1, sw, st) * u;
  const n: V3 = [-1 / m, sw / m, st / m];
  const d = (s - sw * b.width / 2 - st * b.thickness / 2) / m;
  return { stock: { n, d }, back: { n: [-n[0], -n[1], -n[2]], d: -d } };
}

/** The end slab from the shoulder (its innermost corner, when sloped) to the end, over the full section. */
export function tenonZone(b: Pick<Board, Dimension | 'angleCuts'>, t: Shouldered): Region {
  const s = innerShoulderAt(b, t);
  const [lo, hi] = t.end === 'min' ? [Math.min(0, s), Math.max(0, s)] : [Math.min(s, b.length), Math.max(s, b.length)];
  return { length: [lo, hi], width: [0, b.width], thickness: [0, b.thickness] };
}

export type TenonFeature = 'cut' | 'angle-cut' | 'hole' | 'curve' | 'profile' | 'band' | 'mortise';
export interface TenonFault {
  kind: 'too-wide' | 'too-long' | 'cut-reaches-shoulder' | 'shoulder-past-end' | 'meets-feature' | 'taper-closes' | 'wedges' | 'wedge-fat';
  feature?: TenonFeature;
}

/** The two boxes overlap with positive extent on every dimension. */
function meets(a: Region, z: Region): boolean {
  return DIMENSION_ORDER.every((d) => Math.min(a[d][1], z[d][1]) - Math.max(a[d][0], z[d][0]) > EPS);
}

/** The feature kinds whose region's box meets `zone` (spec §3.2): conservative boxes, never sampled. `endCut` is the
 *  end's own miter, which is the tip and not a feature. Shared with the rectangular tenon's `clear` (apron tenons spec §3.4,
 *  `rectTenonFaults`): imported, never copied. `disc` (a round tenon's diameter, passed by `tenonFaults` ONLY; fu 467): a
 *  straight profile along the length whose waste lies wholly outside that centred disc is not met (`profileClearOfDisc`):
 *  the tenon turns it away. A rectangular tenon passes none, so its rule is unchanged. */
export function featuresMeeting(b: Board, zone: Region, end: RoundTenon['end'], endCut: AngleCut | null | 'other', disc?: number): TenonFeature[] {
  const out: TenonFeature[] = [];
  if (endCut === 'other') out.push('angle-cut');
  if (b.cuts.some((c) => !cutRemovesNothing(b, c) && meets(clippedRegion(b, c), zone))) out.push('cut');
  if (b.angleCuts.some((c) => c !== endCut
    && (() => { const r = touchedRegion(b, c); return r !== null && meets(r, zone); })())) {
    if (!out.includes('angle-cut')) out.push('angle-cut');
  }
  if (honouredHoles(b).some((h) => meets(holeRegion(h), zone))) out.push('hole');
  // Curves and profiles through the ONE geometry view (inv 53): true arcs, stopped profiles' run-outs, swept profiles.
  const { view, features } = shapedFeatures(b);
  const hit = features.filter((f) => featureMeetsBox(view, f, zone) && !(disc !== undefined && profileClearOfDisc(view, f, disc)));
  if (hit.some((f) => f.word === 'curve')) out.push('curve');
  if (hit.some((f) => f.word !== 'curve')) out.push('profile');
  // A band covers its side over the part's whole run: a long edge reaches both ends; an end edge sits at its own end (its
  // thickness lives in the band type, which the part does not carry, so only the tenon's own end is judged).
  if (b.bands.some((band) => (band.side.across === 'width' ? zone.length[1] - zone.length[0] > EPS : band.side.from === end))) {
    out.push('band');
  }
  // A mortise (apron tenons spec §3.4, the reverse of `mortiseFaults`' off-flat): its prism's box, exact for the prism.
  if (mortisesOf(b).some((m) => meets(mortiseRegion(b, m), zone))) out.push('mortise');
  return out;
}

/**
 * THE tenon fault decider (spec §3.2). `t` is judged on `b` (it may or may not be stored there; the OTHER end's stored
 * tenon is read from `b`). Faults come in the table's order, one `meets-feature` per feature kind.
 */
export function tenonFaults(b: Board, t: RoundTenon): TenonFault[] {
  const out: TenonFault[] = [];
  if (t.diameter >= Math.min(b.width, b.thickness) - EPS) out.push({ kind: 'too-wide' });
  // Fu 449 (tapered sockets spec §5): a tapered tenon's cone must keep 1/16" of diameter at its tip.
  if (t.taper !== undefined && tenonTip(t) < TENON_TIP_MIN - EPS) out.push({ kind: 'taper-closes' });

  const other = tenonAt(b, t.end === 'min' ? 'max' : 'min');
  const mine = innerShoulderAt(b, t);
  const far = other ? innerShoulderAt(b, other) : t.end === 'min' ? b.length : 0;
  if (t.end === 'min' ? mine >= far - EPS : mine <= far + EPS) out.push({ kind: 'too-long' });

  const endCut = endCutOf(b, t.end);
  if (endCut && endCut !== 'other' && deepestDepth(b, t.end) >= centreDepth(b, t.end) + t.length - shoulderReach(b, t) - EPS) {
    out.push({ kind: 'cut-reaches-shoulder' });
  } else if (slopedShoulder(t) && !endCut && shoulderReach(b, t) >= t.length - EPS) {
    // Fu 478 (F4): on a square end a sloped shoulder's outermost corner must stop short of the end's face.
    out.push({ kind: 'shoulder-past-end' });
  }
  for (const feature of featuresMeeting(b, tenonZone(b, t), t.end, endCut, t.diameter)) out.push({ kind: 'meets-feature', feature });
  // Fu 1099 (b) (wedged round tenons spec §4): the kerf must stop short of the shoulder and leave wood both sides at the tip (one
  // central kerf leaves `(tip − kerf)/2` each side: `kerf < tip` is the exact bound, the rect rule's "wood at both edges"); the
  // fat end is judged only on a kerf that fits (as a rect tenon's).
  if (wedgeFault(t, shoulderReach(b, t))) out.push({ kind: 'wedges' });
  else if (t.wedgeFat !== undefined && t.wedgeKerf !== undefined && !(Number.isFinite(t.wedgeFat) && t.wedgeFat > t.wedgeKerf)) out.push({ kind: 'wedge-fat' });
  return out;
}

/** The `wedges` fault (spec §4). A tenon with none of the four keys has none. */
function wedgeFault(t: RoundTenon, reach: number): boolean {
  const { wedges: n, wedgeDepth: d, wedgeKerf: k, wedgeSpread: s } = t;
  if (n === undefined && d === undefined && k === undefined && s === undefined) return false;
  if (n !== 1 || (s !== 'width' && s !== 'thickness')) return true;
  if (d === undefined || !Number.isFinite(d) || d <= 0 || d >= t.length - reach - EPS) return true;
  return k === undefined || !Number.isFinite(k) || k <= 0 || k >= tenonTip(t) - EPS;
}

/**
 * The tenon Properties' Add round tenon puts on `end` (round tenons spec §4): 1" (25 mm in a metric project), or, when
 * that is `too-wide` (THE decider, `tenonFaults`), the largest whole 1/8" (whole mm) that is not; 1" (25 mm) long. Null
 * when no step fits. Only the diameter is chosen here: whether the default is free of every OTHER fault is the caller's
 * to ask (`tenonFaults`), as a preset is withheld when its default would be refused. `metric` rather than `Units`: this
 * module produces no text (the `→ units` edge rule).
 */
export function defaultTenon(b: Board, end: RoundTenon['end'], metric: boolean): Omit<RoundTenon, 'id'> | null {
  const [steps, step] = metric ? [25, mm] : [8, (k: number) => k / 8];
  const length = step(steps);
  for (let k = steps; k >= 1; k--) {
    const t: RoundTenon = { id: '__default', end, diameter: step(k), length };
    if (!tenonFaults(b, t).some((f) => f.kind === 'too-wide')) return { end, diameter: t.diameter, length };
  }
  return null;
}

const BUILT = new WeakMap<object, readonly RoundTenon[]>();

/** The tenons that BUILD (spec §7): fault-free, judged on the stored part. A faulted tenon builds nothing (the swept-profile
 *  rule Q6), so nothing draws, notes or snaps to it either: `geometryBoard` and every reader of a tenon's shape ask this.
 *  Memoised per board OBJECT (a part is never mutated: an edit makes a new object, as `geometryBoard`'s own cache assumes);
 *  the list is frozen, so no caller can change what the next one reads. */
export function builtTenons(b: Board): readonly RoundTenon[] {
  if (!b.tenons || b.tenons.length === 0) return NONE;
  const hit = BUILT.get(b);
  if (hit) return hit;
  const out = Object.freeze(tenonsOf(b).filter((t) => tenonFaults(b, t).length === 0));
  BUILT.set(b, out);
  return out;
}

/** Fu 449 (tapered sockets spec §5): the smallest tip diameter, in inches, a tapered tenon may narrow to. */
const TENON_TIP_MIN = 1 / 16;

/** A tenon's slope (fu 449): `tan(taper/2)`, the radius lost per inch from the shoulder toward the tip; 0 for a straight tenon. */
export function tenonSlope(t: Pick<RoundTenon, 'taper'>): number {
  return t.taper === undefined ? 0 : Math.tan((t.taper * Math.PI) / 360);
}

/** A tenon's diameter at its tip (fu 449, tapered sockets spec §3): `diameter − 2·length·tan(taper/2)`, the diameter itself when
 *  straight. Derived, never stored. */
export function tenonTip(t: Pick<RoundTenon, 'diameter' | 'length' | 'taper'>): number {
  return t.diameter - 2 * t.length * tenonSlope(t);
}

/** A tenon's radius at length station `l` (fu 449): `diameter / 2` at the shoulder, narrowing toward the tip; constant when straight. */
function tenonRadiusAt(b: Pick<Board, Dimension | 'angleCuts'>, t: RoundTenon, l: number): number {
  // Signed: past the centre station on the stock's side (a sloped shoulder's, fu 478) a cone runs wider.
  return t.diameter / 2 - tenonSlope(t) * (t.end === 'max' ? 1 : -1) * (l - shoulderAt(b, t));
}

/** The built tenons `bodies.ts` builds as convex pieces (the cone's facets, `taperedTenonPlanes`), never as view curves: every
 *  TAPERED one (fu 449) and every WEDGED one (fu 1099 (b): a view curve has one section, so it carries no kerf; a straight
 *  wedged tenon is a cone of slope 0). Every reader of "built as bodies" asks this (fu 1099 (b) retired `taperedTenons`, whose readers all meant this). */
export function bodyTenons(b: Board): readonly RoundTenon[] {
  return builtTenons(b).filter(buildsAsBodies);
}

/** Whether a tenon builds as convex pieces rather than view curves: tapered, wedged, or with a SLOPED shoulder (fu 478: a view
 *  curve's stop is square). */
export function buildsAsBodies(t: RoundTenon): boolean {
  return t.taper !== undefined || t.wedges !== undefined || slopedShoulder(t);
}

/** Whether a board-local point lies on a built tenon's ROUND surface: past the shoulder (inside the zone) and at the
 *  tenon's radius from the axis, within 1e-9. The tip's outline and the rings are chains of chords whose vertices lie on
 *  it; a reader that offers edge endpoints (snapPoints' sloped-face corners) asks this so a tenon's ring is never mistaken
 *  for a sloped face's corners (ruling T4b). */
export function onTenonSurface(b: Board, p: { length: number; width: number; thickness: number }): boolean {
  return builtTenons(b).some((t) => onSurfaceOf(b, t, p));
}

function onSurfaceOf(b: Board, t: RoundTenon, p: { length: number; width: number; thickness: number }): boolean {
  const s = shoulderStationAt(b, t, p.width, p.thickness);
  const inZone = t.end === 'max' ? p.length >= s - EPS : p.length <= s + EPS;
  // A tapered tenon's (fu 449) at the station's radius: its facets are inscribed in the cone.
  return inZone && Math.abs(Math.hypot(p.width - b.width / 2, p.thickness - b.thickness / 2) - tenonRadiusAt(b, t, p.length)) <= EPS;
}

/** The BUILT tenon whose round surface (`onTenonSurface`'s test) holds both board-local ends `p` and `q`, or null: the tenon a
 *  drawn edge belongs to (joint callouts spec §5). At most one tenon per end, so at most one holds an edge. */
export function tenonHolding(b: Board, p: readonly number[], q: readonly number[]): RoundTenon | null {
  const at = (x: readonly number[]) => ({ length: x[0]!, width: x[1]!, thickness: x[2]! });
  return builtTenons(b).find((t) => onSurfaceOf(b, t, at(p)) && onSurfaceOf(b, t, at(q))) ?? null;
}

/** The tenon id a view curve of `tenonViewCurves` was built for (`tenon/<id>/a|b`), else null: THE one reader of that id
 *  format (joint callouts spec §5). Ids never hold `/` (inv 33 re-mints one). */
export function tenonOfViewCurve(id: string): string | null {
  const m = /^tenon\/([^/]+)\/[ab]$/.exec(id);
  return m ? m[1]! : null;
}

const faultKey = (f: TenonFault) => `${f.kind}|${f.feature ?? ''}`;

/** The faults `after`'s tenon at `tenonEnd` has that `before`'s did not (the edit rule: refused only when it ADDS one). A
 *  tenon absent after has none; one absent before added them all. */
export function addedTenonFaults(before: Board, after: Board, tenonEnd: RoundTenon['end']): TenonFault[] {
  const t = tenonAt(after, tenonEnd);
  if (!t) return [];
  const old = tenonAt(before, tenonEnd);
  const had = new Set((old ? tenonFaults(before, old) : []).map(faultKey));
  return tenonFaults(after, t).filter((f) => !had.has(faultKey(f)));
}

// ---- Geometry: the tenon's waste as view curves (round tenons spec §7) -------------------------------------------

/**
 * The waste round a tenon (spec §7, P18's mechanism): the section minus the tenon's disc, through the length, over the zone,
 * with a SQUARE stop at the shoulder (`span.square`: a plain wall, no run-out) and the end side open, so the end's miter (an
 * angle cut, applied first) clips the tip. VIEW-ONLY: never stored, never validated; `geometryBoard` appends them for a
 * fault-free tenon only.
 *
 * A rectangle minus a disc is no one simple outline, so it is TWO, which OVERLAP: each the section minus the disc minus one
 * quadrant (A opens at the (+u, −v) quadrant, B at the (−u, +v) one), each round three quarter arcs of radius d / 2 about the
 * section's centre, every arc MINOR. Their union is the waste. Where one outline leaves the circle (a sharp vertex of its
 * own: a line meeting an arc square), the OTHER runs on round it through a quarter join — a tangent join, so its own outline
 * judges it smooth (`curveOutline`, on the true arcs) — and the two quarters they share are the same arcs from the same
 * points, so their chords are the same planes. So the round side is one inscribed polygon, every vertex of it a smooth
 * vertex of some outline: no seam line along it (inv 16), and the silhouettes come from that outline's smooth vertices. No
 * edge code knows about tenons.
 *
 * Ids `tenon/<tenon id>/a` and `/b`: the loader re-mints every stored id holding a `/` (inv 33's `takeId`, tenon ids too),
 * so no loaded curve, profile or tenon id can equal one. `uFrom`/`vFrom` 'min' (u the width, v the thickness:
 * `uvDims('length')`).
 */
export function tenonViewCurves(b: Pick<Board, Dimension | 'angleCuts'>, t: RoundTenon): ViewCurve[] {
  const W = b.width, T = b.thickness;
  const cx = W / 2, cy = T / 2, r = t.diameter / 2;
  const bottom: [number, number] = [cx, cy - r], left: [number, number] = [cx - r, cy];
  const top: [number, number] = [cx, cy + r], right: [number, number] = [cx + r, cy];
  // Clockwise round the centre: an arc bowing to the LEFT of travel runs clockwise (`arcOf`).
  const arc = (to: [number, number]): CurveSegment => ({ type: 'arc', to, side: 'left', radius: r });
  const line = (to: [number, number]): CurveSegment => ({ type: 'line', to });
  const s = shoulderAt(b, t);
  const span: CurveSpan = t.end === 'max'
    ? { lo: s, hi: b.length, stopLo: true, stopHi: false, square: true }
    : { lo: 0, hi: s, stopLo: false, stopHi: true, square: true };
  const base = { through: 'length' as const, uFrom: 'min' as const, vFrom: 'min' as const, start: [0, 0] as [number, number] };
  return [
    // A: open at the (+u, −v) quadrant; arcs bottom → left → top → right.
    { ...base, id: `tenon/${t.id}/a`, span, segments: [
      line([cx, 0]), line(bottom), arc(left), arc(top), arc(right), line([W, cy]), line([W, T]), line([0, T]), line([0, 0]),
    ] },
    // B: open at the (−u, +v) quadrant; arcs top → right → bottom → left.
    { ...base, id: `tenon/${t.id}/b`, span, segments: [
      line([W, 0]), line([W, T]), line([cx, T]), line(top), arc(right), arc(bottom), arc(left), line([0, cy]), line([0, 0]),
    ] },
  ];
}

// ---- The pin through a round tenon (fu 1099 (d), round pins spec R2, R5) ------------------------------------------------

/** The pin's axis station along the length, board-local: `pinAt` from the shoulder toward the tip. */
function pinStation(b: Pick<Board, Dimension | 'angleCuts'>, t: RoundTenon): number {
  return shoulderAt(b, t) + (t.end === 'max' ? 1 : -1) * (t.pinAt as number);
}

/** Whether a tenon's pin is OBLIQUE (fu 1106, staked pins spec K3): it carries a turn or a tilt. */
export function isOblique(t: Pick<RoundTenon, 'pinTurn' | 'pinTilt'>): boolean {
  return t.pinTurn !== undefined || t.pinTilt !== undefined;
}

/** A tenon pin's unit direction, board-local `[length, width, thickness]` (fu 1106, staked pins spec K3): THE one home. The section
 *  angle Φ = (width 0 | thickness 90) + `pinTurn` from +width toward +thickness, then `pinTilt` toward the tip. A square pin's is
 *  exactly its `pinAcross` axis. */
function tenonPinDir(t: Pick<RoundTenon, 'end' | 'pinAcross' | 'pinTurn' | 'pinTilt'>): V3 {
  if (!isOblique(t)) return t.pinAcross === 'thickness' ? [0, 0, 1] : [0, 1, 0];
  const phi = (((t.pinAcross === 'thickness' ? 90 : 0) + (t.pinTurn ?? 0)) * Math.PI) / 180;
  const tilt = ((t.pinTilt ?? 0) * Math.PI) / 180;
  const k = t.end === 'max' ? 1 : -1;
  return [k * Math.sin(tilt), Math.cos(tilt) * Math.cos(phi), Math.cos(tilt) * Math.sin(phi)];
}

/** The tenon's diameter `s` inches from the shoulder toward the tip: `diameter` when straight, narrowing on a taper. */
const diameterFrom = (t: RoundTenon, s: number): number => t.diameter - 2 * tenonSlope(t) * s;

/**
 * A pinned tenon's bore as a `Hole` (spec R2), board-local, NOT judged (`roundPinFaults` decides; `pinHoles` draws only a clean
 * pin on a BUILT tenon): a bore of `pinDiameter` along the part's `pinAcross`, square to the tenon's axis and crossing it `pinAt`
 * from the shoulder toward the tip, through the tenon only: its mouth on the tenon's surface at the min side of `pinAcross`, its
 * length the tenon's diameter at `pinAt` (on a taper, the cone's). Row `pin:<tenon id>`, index 0; `roundMouths` (builder check
 * Q6). Null for an unpinned tenon.
 */
export function roundPinHole(b: Pick<Board, Dimension | 'angleCuts'>, t: RoundTenon): Hole | null {
  if (!hasRoundPin(t) || t.pinAt === undefined || t.pinAcross === undefined) return null;
  const D = diameterFrom(t, t.pinAt);
  const axis = t.pinAcross;
  const centre: V3 = [pinStation(b, t), b.width / 2, b.thickness / 2];
  const bit: V3 = [0, 0, 0];
  const i = DIMENSION_ORDER.indexOf(axis);
  if (isOblique(t)) {
    // An OBLIQUE pin (fu 1106, staked pins spec K5): the Hole contract kept (its `axis` component exactly 1), the bit along the
    // pin, the mouth where the line crosses the bounding square's `pinAcross` plane: A − R·bit, so the line meets the axis at A.
    const p = tenonPinDir(t);
    for (let k = 0; k < 3; k++) bit[k] = k === i ? 1 : p[k]! / p[i]!;
    for (let k = 0; k < 3; k++) centre[k] = centre[k]! - (D / 2) * bit[k]!;
    return { row: `pin:${t.id}`, index: 0, axis, dir: 1, centre, radius: (t.pinDiameter as number) / 2, depth: D, through: true, bit, reach: D, roundMouths: true };
  }
  centre[i] -= D / 2;
  bit[i] = 1;
  return { row: `pin:${t.id}`, index: 0, axis, dir: 1, centre, radius: (t.pinDiameter as number) / 2, depth: D, through: true, bit, reach: D, roundMouths: true };
}

/** A tenon pin bore's point (board-local) moved along the pin onto the tenon's ROUND surface (fu 1110 (a)): the bore's mouths are
 *  saddle curves on the cylinder, never the flat rings on its bounding square that `roundPinHole`'s depth spans. Null for a hole
 *  that is not a tenon pin (`roundMouths`) of `b`. Plans draws the pin's rims and wall ends through it. */
export function roundMouthOnSurface(b: Board, h: Pick<Hole, 'row' | 'roundMouths'>): ((p: V3) => V3) | null {
  if (!h.roundMouths) return null;
  const t = tenonsOf(b).find((x) => `pin:${x.id}` === h.row);
  if (!t || t.pinAt === undefined || t.pinAcross === undefined) return null;
  if (isOblique(t)) {
    // An OBLIQUE pin (fu 1106, K5): the point moves ALONG THE BORE (never along `pinAcross`) onto the cylinder, the side its own
    // offset from the axis crossing points to; R at the point's own station (a taper's change along the move ignored).
    const w = tenonPinDir(t);
    const st = pinStation(b, t), sn = t.end === 'max' ? 1 : -1;
    const cy = b.width / 2, cz = b.thickness / 2;
    return (p) => {
      const R = diameterFrom(t, (t.pinAt as number) + sn * (p[0]! - st)) / 2;
      const vy = p[1]! - cy, vz = p[2]! - cz;
      const ww = w[1]! * w[1]! + w[2]! * w[2]!;
      const vw = vy * w[1]! + vz * w[2]!;
      const disc = Math.max(0, vw * vw - ww * (vy * vy + vz * vz - R * R));
      // Which way along the bore: the side of the crossing the point sits on (its offset along the pin's own direction).
      const side = (p[0]! - st) * w[0]! + vy * w[1]! + vz * w[2]! >= 0 ? 1 : -1;
      const l = (-vw + side * Math.sqrt(disc)) / ww;
      return [p[0]! + l * w[0]!, p[1]! + l * w[1]!, p[2]! + l * w[2]!] as V3;
    };
  }
  const i = DIMENSION_ORDER.indexOf(t.pinAcross);
  const j = i === 1 ? 2 : 1;
  const c = [0, b.width / 2, b.thickness / 2];
  const station = pinStation(b, t), sense = t.end === 'max' ? 1 : -1;
  return (p) => {
    // The tenon's radius at the point's own station (a tapered tenon narrows along the bore's width).
    const R = diameterFrom(t, (t.pinAt as number) + sense * (p[0]! - station)) / 2;
    const q = p[j]! - c[j]!;
    const out = [...p] as V3;
    out[i] = c[i]! + (p[i]! >= c[i]! ? 1 : -1) * Math.sqrt(Math.max(0, R * R - q * q));
    return out;
  };
}

export type RoundPinFault = 'leaves-tenon' | 'too-wide';

/**
 * THE round tenon pin decider (spec R5), NEVER a kind of `tenonFaults` (a tenon fault would unbuild the tenon): the pin is judged
 * on its own and a faulted pin draws no bore. Empty for an unpinned tenon. In order:
 * - `leaves-tenon`: a pin number not finite and positive; or `pinAt − r ≤ 0` (it would cut the shoulder); or the bore reaches
 *   the tip: `pinAt + r ≥` the length less `wedgeDepth` on a wedged tenon (the kerf), and on a mitered end against the end's
 *   plane at either of the bore's MOUTH centres (its two ends on the surface; the plane is affine along the pin, so its extremes
 *   are there, builder check Q5), each mouth's round wall reaching `r·√(1 + k²)` along the axis toward the plane, `k` the
 *   plane's slope along the section dimension square to the pin (final review #1: `±r` along the axis alone under-reports a
 *   miter sloping square to the pin; the board's square end, a miter never adding wood, is the length bound). An OBLIQUE pin
 *   (fu 1106) reaches `R·tan t + r / cos t` along the axis each side of its crossing in place of `r`, and at a cut tip its two
 *   mouth rims, carried onto the round surface by `roundMouthOnSurface`, are tested against the end plane themselves;
 * - `too-wide`: `pinDiameter ≥` the tenon's diameter at `pinAt + r` (the narrow side on a taper).
 */
export function roundPinFaults(b: Board, t: RoundTenon): RoundPinFault[] {
  if (!hasRoundPin(t)) return [];
  const d = t.pinDiameter as number, a = t.pinAt as number;
  if (![d, a].every((x) => Number.isFinite(x) && x > 0) || (t.pinAcross !== 'width' && t.pinAcross !== 'thickness')) return ['leaves-tenon'];
  const out: RoundPinFault[] = [];
  const r = d / 2;
  const k = t.end === 'max' ? 1 : -1;
  const sh = shoulderAt(b, t);
  let reach = t.length - (t.wedges !== undefined ? (t.wedgeDepth ?? 0) : 0);
  const cut = endCutOf(b, t.end);
  const plane = cut && cut !== 'other' ? keptHalfSpace(b, cut) : null;
  // The pin's reach along the tenon axis each side of its crossing (fu 1106, staked pins spec K7): `R·tan t + r / cos t` (the
  // bore's edge line meets the surface at s = (R + r·sin t) / cos t; final review, Important 2); a square pin's is `r` exactly.
  const tilt = ((t.pinTilt ?? 0) * Math.PI) / 180;
  const half = diameterFrom(t, a) / 2;
  const lean = half * Math.abs(Math.tan(tilt)), rim = r / Math.cos(tilt);
  let tipReach = reach - lean - rim;
  let pastTip = false;
  if (plane && Math.abs(plane.n[0]) > EPS && isOblique(t)) {
    // An OBLIQUE pin at a cut tip (final review, Important 2): its two mouth rims, carried along the bore onto the round surface
    // (`roundMouthOnSurface`), must stay on the kept side of the end plane. Sampled every 3.75°; a square pin keeps the rule below.
    const h = roundPinHole(b, t), on = h ? roundMouthOnSurface(b, h) : null;
    if (h && on) {
      const bl = Math.hypot(h.bit[0], h.bit[1], h.bit[2]);
      const e: V3 = [h.bit[0] / bl, h.bit[1] / bl, h.bit[2] / bl];
      const u0: V3 = Math.abs(e[0]) < 0.9 ? [1, 0, 0] : [0, 1, 0];
      const dd = u0[0] * e[0] + u0[1] * e[1] + u0[2] * e[2];
      const ur: V3 = [u0[0] - dd * e[0], u0[1] - dd * e[1], u0[2] - dd * e[2]];
      const ul = Math.hypot(ur[0], ur[1], ur[2]);
      const u: V3 = [ur[0] / ul, ur[1] / ul, ur[2] / ul];
      const v: V3 = [e[1] * u[2] - e[2] * u[1], e[2] * u[0] - e[0] * u[2], e[0] * u[1] - e[1] * u[0]];
      for (const s0 of [0, 1]) {
        const c = [0, 1, 2].map((i) => h.centre[i]! + s0 * h.depth * h.bit[i]!);
        for (let i = 0; i < 96 && !pastTip; i++) {
          const f = (i / 96) * 2 * Math.PI;
          const m = on([0, 1, 2].map((k) => c[k]! + r * (Math.cos(f) * u[k]! + Math.sin(f) * v[k]!)) as V3);
          if (plane.n[0] * m[0] + plane.n[1] * m[1] + plane.n[2] * m[2] + plane.d <= EPS) pastTip = true;
        }
      }
    }
  } else if (plane && Math.abs(plane.n[0]) > EPS) {
    // The end plane's length coordinate at section point (y, z) (unclamped: the square end is `reach`'s own bound).
    const tipAt = (y: number, z: number) => -(plane.n[1] * y + plane.n[2] * z + plane.d) / plane.n[0];
    const p = tenonPinDir(t);
    const pl = Math.hypot(p[1], p[2]);
    const w = [p[1] / pl, p[2] / pl];
    // The plane's slope along the section direction square to the pin: the wall's extra reach past `r` along the axis.
    const slope = (-w[1]! * plane.n[1] + w[0]! * plane.n[2]) / plane.n[0];
    const wall = rim * (Math.hypot(1, slope) - 1);
    // Each mouth at its own section point, its own distance from the crossing along the axis (`k·p[0]` leans toward the tip).
    const toward = Math.sign(k * p[0]);
    for (const sg of [-1, 1]) {
      const at = sg * toward * lean;
      tipReach = Math.min(tipReach, k * (tipAt(b.width / 2 + sg * half * w[0]!, b.thickness / 2 + sg * half * w[1]!) - sh) - wall - at - rim);
    }
  }
  // A sloped shoulder (fu 478, F4) rises toward the tip along the pin's own line, over the tenon's radius, and across it over the wall.
  let rise = 0;
  if (slopedShoulder(t)) {
    const p = tenonPinDir(t);
    const pl = Math.hypot(p[1], p[2]);
    const sw = t.slopeWidth ?? 0, st = t.slopeThickness ?? 0;
    rise = half * Math.abs((sw * p[1] + st * p[2]) / pl) + rim * (Math.hypot(1, (st * p[1] - sw * p[2]) / pl) - 1);
  }
  if (a - lean - rim - rise <= EPS || a >= tipReach - EPS || pastTip) out.push('leaves-tenon');
  if (d >= diameterFrom(t, a + lean + rim) - EPS) out.push('too-wide');
  return out;
}
