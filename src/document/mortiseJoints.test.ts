import { describe, expect, it } from 'vitest';
import type { Board, Dimension, Mortise, RectTenon } from './types';
import type { V3 } from './angleCuts';
import type { Units } from '../units/length';
import { createBoard, createDocument, flatDocument, migrateDocument } from './document';
import type { FlatDocument } from './document';
import { checkDesign, contactRegions, TOUCH, type DesignLimits } from './designCheck';
import { chooseFace, leans, slopeOf } from './lean';
import { levelPlan } from './levelEnds';
import { mirrorPart } from './frames';
import { boardSnapPoints, fromWorld, toWorld } from './snapPoints';
import { apronFrame } from './aprons';
import { builtRectTenons, rectTenonCorners, rectTenonFaults, shoulderPlane } from './rectTenons';
import { mortiseFaults, mortiseFrame, stepCentre } from './mortises';
import { worldBodyFaces } from './leanContacts';
import { BUILT_IN_BAND_ID } from './bandModel';
import { mortiseJoints, seatedInMortise, relationKey, throughRelation, throughRelations, trioMortiseTenons, withoutRectTenon, type MortiseTenonOf, type TrioMortiseTenon } from './mortiseJoints';
import { FAULT_SUFFIX, partFeatures } from './featureKeys';
import { rectTenonLine, rectTenonText, mortiseText, stepWords, throughRelationText } from './rectTenonText';
import { rawPair } from './looseTenonFixtures';
import { planSlotJoints } from './slotJointKeys';
import { buildCutList } from './cutlist';

/**
 * Apron tenons spec §5.1 (Task 5): a rectangular tenon seated in a matching mortise is a JOINT in the design checks (inv 38,
 * 39 (d)). Every fixture asserts what it claims (the tenons build, the mortises are fault-free, the joints are found) before
 * a check result is read, so a fixture that is wrong cannot pass for the wrong reason.
 */

const NO_LIMITS: DesignLimits = { width: null, depth: null, height: null, maxParts: 100 };
const IN: Units = { display: 'imperial-fractional', precision: 16 };
const DIMS: Dimension[] = ['length', 'width', 'thickness'];
const CLEAR = 1 / 16;
const flatOf = (...boards: Board[]): FlatDocument => flatDocument(migrateDocument({ ...createDocument('Tenons'), boards }));
const checks = (doc: FlatDocument) => checkDesign(doc, NO_LIMITS).map((v) => `${v.kind}:${v.parts.join(',')}`);

type P = readonly number[];
const sub = (a: P, b: P): V3 => [a[0]! - b[0]!, a[1]! - b[1]!, a[2]! - b[2]!];
const add = (a: P, b: P): V3 => [a[0]! + b[0]!, a[1]! + b[1]!, a[2]! + b[2]!];
const scale = (a: P, k: number): V3 => [a[0]! * k, a[1]! * k, a[2]! * k];
const dot = (a: P, b: P) => a[0]! * b[0]! + a[1]! * b[1]! + a[2]! * b[2]!;
const cross = (a: P, b: P): V3 => [a[1]! * b[2]! - a[2]! * b[1]!, a[2]! * b[0]! - a[0]! * b[2]!, a[0]! * b[1]! - a[1]! * b[0]!];
const unit = (a: P): V3 => scale(a, 1 / Math.hypot(a[0]!, a[1]!, a[2]!));
const W = (b: Board, p: P) => toWorld(b, { length: p[0]!, width: p[1]!, thickness: p[2]! });
const L = (b: Board, w: P): V3 => { const q = fromWorld(b, w); return [q.length, q.width, q.thickness]; };

/**
 * The mortise in `leg` that matches tenon `t` of `part` exactly (an independent derivation, never `seatedInMortise`'s): the
 * tenon's world shoulder centre, outward axis and width direction taken into the leg's own frame (`fromWorld`); the entry
 * face is the one the axis enters most squarely; the slopes are the local axis scaled to a face component of ±1
 * (`bitVector`'s form); the twist is solved by trying both signs against `mortiseFrame`'s own long edge.
 */
function mortiseFor(leg: Board, part: Board, t: RectTenon, depth: number, id: string): Mortise {
  const sh = rectTenonCorners(part, t).slice(0, 4);
  const c = scale(sh.reduce((s, p) => add(s, p), [0, 0, 0] as V3), 1 / 4);
  const cW = W(part, c);
  const outW = sub(W(part, add(c, [t.end === 'max' ? 1 : -1, 0, 0])), cW);
  const widthW = sub(W(part, add(c, [0, 1, 0])), cW);
  const cL = L(leg, cW);
  const ax = sub(L(leg, add(cW, outW)), cL);
  const wd = sub(L(leg, add(cW, widthW)), cL);
  const f = [0, 1, 2].reduce((k, i) => (Math.abs(ax[i]!) > Math.abs(ax[k]!) ? i : k), 0);
  const from = ax[f]! > 0 ? 'min' : 'max';
  const onFace = add(cL, scale(ax, ((from === 'min' ? 0 : leg[DIMS[f]!]) - cL[f]!) / ax[f]!));
  const rest = [0, 1, 2].filter((i) => i !== f);
  const al = Math.abs(wd[rest[0]!]!) >= Math.abs(wd[rest[1]!]!) ? rest[0]! : rest[1]!;
  const ac = rest.find((i) => i !== al)!;
  const v = scale(ax, 1 / Math.abs(ax[f]!));
  const tilt = (x: number) => (Math.abs(x) > 1e-12 ? x : 0);
  const base: Mortise = {
    id, face: DIMS[f]!, from, along: DIMS[al]!, alongFrom: 'min', station: onFace[al]!, acrossFrom: 'min', inset: onFace[ac]!,
    long: t.width, short: t.thickness, depth,
    ...(tilt(v[al]!) ? { tiltAlong: v[al]! } : {}), ...(tilt(v[ac]!) ? { tiltAcross: v[ac]! } : {}),
  };
  const axis = mortiseFrame(leg, base).axis;
  const want = unit(sub(wd, scale(axis, dot(wd, axis))));
  const long0 = mortiseFrame(leg, base).long;
  const angle = Math.atan2(dot(cross(long0, want), axis), dot(long0, want));
  if (Math.abs(Math.sin(angle)) <= 1e-12) return base;
  for (const s of [1, -1]) {
    const m = { ...base, twist: s * Math.tan(angle) };
    if (Math.hypot(...cross(mortiseFrame(leg, m).long, want)) <= 1e-9) return m;
  }
  throw new Error('mortiseFor: no twist matches');
}

// ---- Two unleaned posts and a plain rail ------------------------------------------------------------------------------

/** An upright 1.5 x 1.5 x 30 post (X = width, Y = length, Z = thickness at turn 0) whose axis is at x, z = 0. */
const post = (name: string, x: number, mortises: Mortise[] = []): Board =>
  ({ ...createBoard({ name, posture: 'upright', length: 30, width: 1.5, thickness: 1.5, position: [x - 0.75, 0, -0.75] }), ...(mortises.length ? { mortises } : {}) });
const TL = 1;
/** A square 1/2" tenon, `TL` long, centred on a 3 x 3/4 section. */
const sqTenon = (id: string, end: 'min' | 'max', over: Partial<RectTenon> = {}): RectTenon =>
  ({ id, end, length: TL, width: 0.5, widthFrom: 'min', widthInset: 1.25, thickness: 0.5, thicknessFrom: 'min', thicknessInset: 0.125, ...over });
/** An on-edge rail (X = length, Y = width 3, Z = thickness 3/4) between the post faces at x = ±5.25, its centre at y 11.5,
 *  z 0, tenoned at both ends: its shoulders ON the post faces. */
const rail = (tenons: RectTenon[] = [sqTenon('t0', 'min'), sqTenon('t1', 'max')], name = 'Rail'): Board => ({
  ...createBoard({ name, posture: 'on-edge', rotation: 0, length: 10.5 + 2 * TL, width: 3, thickness: 0.75, position: [-5.25 - TL, 10, -0.375] }),
  rectTenons: tenons,
});
/** The matching mortises, written out by hand: Post A's +X face (width max), Post B's −X face (width min). */
const mA: Mortise = { id: 'ma', face: 'width', from: 'max', along: 'length', alongFrom: 'min', station: 11.5, acrossFrom: 'min', inset: 0.75, long: 0.5, short: 0.5, depth: TL + CLEAR };
const mB: Mortise = { ...mA, id: 'mb', from: 'min' };
const plainWith = (a: Mortise[], b: Mortise[], r = rail()) => flatOf(post('Post A', -6, a), post('Post B', 6, b), r);

describe('the plain fixture is what it claims', () => {
  it('both tenons build, both mortises are fault-free, each shoulder lies on its post face, and mortiseFor agrees', () => {
    const doc = plainWith([mA], [mB]);
    const [a, b, r] = doc.boards as [Board, Board, Board];
    expect(builtRectTenons(r)).toHaveLength(2);
    expect(mortiseFaults(a, a.mortises![0]!, doc.bandTypes)).toEqual([]);
    expect(mortiseFaults(b, b.mortises![0]!, doc.bandTypes)).toEqual([]);
    const xs = (t: RectTenon) => rectTenonCorners(r, t).slice(0, 4).map((p) => W(r, p)[0]);
    expect(xs(r.rectTenons![0]!)).toEqual([-5.25, -5.25, -5.25, -5.25]);
    expect(xs(r.rectTenons![1]!)).toEqual([5.25, 5.25, 5.25, 5.25]);
    expect(mortiseFor(a, r, r.rectTenons![0]!, TL + CLEAR, 'ma')).toEqual(mA);
    expect(mortiseFor(b, r, r.rectTenons![1]!, TL + CLEAR, 'mb')).toEqual(mB);
  });
});

describe('seatedInMortise (spec §5.1)', () => {
  const doc = plainWith([mA], [mB]);
  const [a, b, r] = doc.boards as [Board, Board, Board];
  const [t0, t1] = r.rectTenons as [RectTenon, RectTenon];

  it('a round-ended mortise seats no cut tenon (fu 898, inv 67): the same mortise, round, refuses the tenon it seated', () => {
    const mR: Mortise = { ...mA, ends: 'round' };
    const aR = { ...a, mortises: [mR] };
    expect(seatedInMortise(r, t0, a, mA)).toBe(true);
    expect(seatedInMortise(r, t0, aR, mR)).toBe(false);
    expect(seatedInMortise(r, t0, { ...a, mortises: [{ ...mA, domino: '5x30' as const }] }, { ...mA, domino: '5x30' })).toBe(false);
  });
  it('seated: a matching tenon and mortise, each end in its own post only', () => {
    expect(seatedInMortise(r, t0, a, mA)).toBe(true);
    expect(seatedInMortise(r, t1, b, mB)).toBe(true);
    expect(seatedInMortise(r, t0, b, mB)).toBe(false);
    expect(seatedInMortise(r, t1, a, mA)).toBe(false);
  });

  it('a tenon off the axis by more than TOUCH is not seated; one within TOUCH is', () => {
    // The brief's 1/32" is EXACTLY TOUCH, which the spec's "within TOUCH" admits: the refusal is pinned past it.
    expect(TOUCH).toBe(1 / 32);
    expect(seatedInMortise(r, t0, a, { ...mA, station: 11.5 + 1 / 16 })).toBe(false);
    expect(seatedInMortise(r, t0, a, { ...mA, inset: 0.75 + 1 / 16 })).toBe(false);
    expect(seatedInMortise(r, t0, a, { ...mA, station: 11.5 + 1 / 64 })).toBe(true);
  });

  it('a section 1/64" narrower (either side) is not seated', () => {
    expect(seatedInMortise(r, t0, a, { ...mA, long: 0.5 - 1 / 64 })).toBe(false);
    expect(seatedInMortise(r, t0, a, { ...mA, short: 0.5 - 1 / 64 })).toBe(false);
  });

  it('length = depth + 1/16" is not seated; length = depth is', () => {
    expect(seatedInMortise(r, t0, a, { ...mA, depth: TL - 1 / 16 })).toBe(false);
    expect(seatedInMortise(r, t0, a, { ...mA, depth: TL })).toBe(true);
  });

  it('a faulted mortise (breaks-out) seats nothing', () => {
    const deep = { ...mA, depth: 1.6 };
    expect(mortiseFaults(a, deep)).toEqual(['breaks-out']);
    expect(seatedInMortise(r, t0, a, deep)).toBe(false);
  });

  it('a shoulder more than TOUCH off the face plane is not seated', () => {
    const moved = { ...r, position: [r.position[0] + 1 / 16, r.position[1], r.position[2]] as Board['position'] };
    expect(seatedInMortise(moved, moved.rectTenons![0]!, a, mA)).toBe(false);
  });

  it('a mortise whose axis runs AGAINST the tenon is not its seat (directed, not merely parallel)', () => {
    // A block left of the max shoulder whose +X face is the shoulder's plane, mortised from that face: the axis −X, the tenon
    // +X; same line, same plane, same section.
    const block = createBoard({ name: 'Block', posture: 'upright', length: 30, width: 1.5, thickness: 1.5, position: [3.75, 0, -0.75] });
    const back: Mortise = { ...mA, id: 'bk', from: 'max' };
    expect(mortiseFaults(block, back)).toEqual([]);
    expect(W(block, mortiseFrame(block, back).centre)[0]).toBe(5.25);
    expect(seatedInMortise(r, t1, block, back)).toBe(false);
  });

  it('a non-square section seats only with its edges matched: the same mortise turned 90° does not', () => {
    const flatT = { ...sqTenon('n', 'min'), thickness: 0.25, thicknessInset: 0.25 };
    const rr = rail([flatT]);
    const along: Mortise = { ...mA, id: 'n1', long: 0.5, short: 0.25 };
    const turned: Mortise = { ...mA, id: 'n2', along: 'thickness', station: 0.75, inset: 11.5, long: 0.5, short: 0.25 };
    expect(builtRectTenons(rr)).toHaveLength(1);
    const bare = post('Post A', -6);
    expect(mortiseFaults(bare, along)).toEqual([]);
    expect(mortiseFaults(bare, turned)).toEqual([]);
    expect(seatedInMortise(rr, flatT, bare, along)).toBe(true);
    expect(seatedInMortise(rr, flatT, bare, turned)).toBe(false);
    // The SAME rectangle stored the other way round (`long` across the tenon's thickness) seats: the turned pairing. Its
    // sizes swapped on the first pairing's edges (0.25 along Y, 0.5 along Z) is a different rectangle and does not.
    const turnedSame: Mortise = { ...turned, id: 'n3', long: 0.25, short: 0.5 };
    const swapped: Mortise = { ...along, id: 'n4', long: 0.25, short: 0.5 };
    expect(mortiseFaults(bare, turnedSame)).toEqual([]);
    expect(mortiseFaults(bare, swapped)).toEqual([]);
    expect(seatedInMortise(rr, flatT, bare, turnedSame)).toBe(true);
    expect(seatedInMortise(rr, flatT, bare, swapped)).toBe(false);
  });

  it('a faulted tenon builds nothing and is never seated, though its mortise matches', () => {
    // A bore through the min tenon's zone: the tenon faults `clear`; its section, axis and shoulder still match mA exactly.
    const bore = { id: 'h', face: 'thickness' as const, from: 'min' as const, diameter: 0.125, depth: 'through' as const, along: 'length' as const, alongFrom: 'min' as const, station: 0.5, count: 1, pitch: 0, acrossFrom: 'min' as const, inset: 0.5 };
    const rr = { ...rail([sqTenon('t0', 'min')]), holes: [bore] };
    expect(rectTenonFaults(rr, rr.rectTenons![0]!)).toEqual(['clear']);
    expect(builtRectTenons(rr)).toEqual([]);
    expect(seatedInMortise(rr, rr.rectTenons![0]!, a, mA)).toBe(false);
  });

  it('the shoulder must lie IN the face plane, not merely cross it at the centre: a square shoulder against a raked face', () => {
    // The raked fixture's apron with its end miters removed, slid along X so its square max shoulder's centre lies on the
    // mitred one's (on the face plane): the axis, the section and the centre line all match, the planes do not.
    const { apron, f, doc } = raked();
    const t1 = apron.rectTenons![1]!;
    const leg = doc.boards[f.legOf[1]]!;
    const m = leg.mortises![0]!;
    const centre = (b: Board) => { const sh = rectTenonCorners(b, t1).slice(0, 4); return W(b, scale(sh.reduce((s, p) => add(s, p), [0, 0, 0] as V3), 1 / 4)); };
    const square0: Board = { ...apron, angleCuts: [] };
    const dx = centre(apron)[0] - centre(square0)[0];
    const square: Board = { ...square0, position: [apron.position[0] + dx, apron.position[1], apron.position[2]] };
    expect(Math.abs(dx)).toBeGreaterThan(TOUCH);
    expect(Math.hypot(...sub(centre(square), centre(apron)))).toBeLessThan(1e-9);
    expect(builtRectTenons(square)).toHaveLength(2);
    expect(seatedInMortise(apron, t1, leg, m)).toBe(true);
    expect(seatedInMortise(square, t1, leg, m)).toBe(false);
  });

  it('a banded post is judged with the document\'s band types: a clear band does not unseat the tenon', () => {
    const banded: Board = { ...a, bands: [{ side: { across: 'length', from: 'max' }, type: BUILT_IN_BAND_ID }] };
    const bd = flatOf(banded, b, r);
    const pa = bd.boards[0]!;
    expect(pa.bands).toHaveLength(1);
    expect(mortiseFaults(pa, mA)).toEqual(['off-flat']); // without types, any band faults (never an under-report)
    expect(mortiseFaults(pa, mA, bd.bandTypes)).toEqual([]);
    expect(seatedInMortise(r, t0, pa, mA)).toBe(false);
    expect(seatedInMortise(r, t0, pa, mA, bd.bandTypes)).toBe(true);
    expect(mortiseJoints(bd)).toEqual([
      { tenonPart: 2, tenon: 't0', mortisePart: 0, mortise: 'ma' },
      { tenonPart: 2, tenon: 't1', mortisePart: 1, mortise: 'mb' },
    ]);
  });
});

describe('mortiseJoints', () => {
  it('finds both ends of the plain rail', () => {
    expect(mortiseJoints(plainWith([mA], [mB]))).toEqual([
      { tenonPart: 2, tenon: 't0', mortisePart: 0, mortise: 'ma' },
      { tenonPart: 2, tenon: 't1', mortisePart: 1, mortise: 'mb' },
    ]);
  });

  it('a mortise seats one tenon: the first in world order wins it', () => {
    const doc = flatOf(post('Post A', -6, [mA]), post('Post B', 6, [mB]), rail(), rail([sqTenon('u0', 'min'), sqTenon('u1', 'max')], 'Twin'));
    expect(seatedInMortise(doc.boards[3]!, doc.boards[3]!.rectTenons![0]!, doc.boards[0]!, mA)).toBe(true);
    expect(mortiseJoints(doc)).toEqual([
      { tenonPart: 2, tenon: 't0', mortisePart: 0, mortise: 'ma' },
      { tenonPart: 2, tenon: 't1', mortisePart: 1, mortise: 'mb' },
    ]);
  });

  it('none in a document without a rect tenon', () => {
    expect(mortiseJoints(plainWith([mA], [mB], rail([])))).toEqual([]);
  });
});

describe('withoutRectTenon', () => {
  it('keeps exactly the wood on the shoulder\'s kept side', () => {
    const r = rail();
    const faces = worldBodyFaces(r);
    const xs = (fs: typeof faces) => fs.flatMap((body) => body.flatMap((f) => f.verts.map((v) => v[0]!)));
    expect(Math.max(...xs(faces))).toBeCloseTo(5.25 + TL, 12);
    const kept = withoutRectTenon(faces, r, r.rectTenons![1]!);
    expect(Math.max(...xs(kept))).toBeCloseTo(5.25, 12);
    expect(Math.min(...xs(kept))).toBeCloseTo(-5.25 - TL, 12);
    for (const body of kept) expect(body.length).toBeGreaterThanOrEqual(4);
  });
});

// ---- Haunch: both or neither (haunched tenons spec §5, condition 7) --------------------------------------------------------

/** The rail's tenons haunched toward world UP (the width's max side: width runs along Y): a 1.25 strip, 1/4 long. */
const haunchT = (id: string, end: 'min' | 'max', over: Partial<RectTenon> = {}): RectTenon =>
  sqTenon(id, end, { haunchFrom: 'max', haunchInset: 0, haunchLength: 0.25, ...over });
/** A step on `m` toward world UP, whichever flag that is on this post's frame (found by the step's world centre, not assumed). */
function upStep(post0: Board, m: Mortise, over: Partial<Mortise> = {}): Mortise {
  const up = (side: 'min' | 'max') => {
    const s: Mortise = { ...m, haunchSide: side, haunchLong: 1.25, haunchDepth: 0.3125 };
    return W(post0, stepCentre(post0, s)!)[1]! > W(post0, mortiseFrame(post0, s).centre)[1]!;
  };
  const side = up('max') ? 'max' : 'min';
  expect(up(side)).toBe(true);
  return { ...m, haunchSide: side, haunchLong: 1.25, haunchDepth: 0.3125, ...over };
}
const bare = (name: string, x: number) => post(name, x);
const hs = (over: Partial<RectTenon> = {}, stepOver: Partial<Mortise> = {}, plainTenon = false, plainMortise = false) => {
  const t = (id: string, end: 'min' | 'max') => (plainTenon ? sqTenon(id, end) : haunchT(id, end, over));
  const a = bare('Post A', -6);
  const bb = bare('Post B', 6);
  const sa = plainMortise ? mA : upStep(a, mA, stepOver);
  const sb = plainMortise ? mB : upStep(bb, mB, stepOver);
  const doc = plainWith([sa], [sb], rail([t('t0', 'min'), t('t1', 'max')]));
  return { doc, a: doc.boards[0]!, b: doc.boards[1]!, r: doc.boards[2]! };
};
const seatedBoth = (x: ReturnType<typeof hs>) => [
  seatedInMortise(x.r, x.r.rectTenons![0]!, x.a, x.a.mortises![0]!, x.doc.bandTypes),
  seatedInMortise(x.r, x.r.rectTenons![1]!, x.b, x.b.mortises![0]!, x.doc.bandTypes)];

describe('seatedInMortise: a haunch is BOTH or NEITHER (spec §5)', () => {
  it('the fixture is what it claims: haunched tenons build, stepped mortises are fault-free, the step is up', () => {
    const x = hs();
    expect(builtRectTenons(x.r)).toHaveLength(2);
    for (const [p, m] of [[x.a, x.a.mortises![0]!], [x.b, x.b.mortises![0]!]] as const) expect(mortiseFaults(p, m, x.doc.bandTypes)).toEqual([]);
    expect(rectTenonFaults(x.r, x.r.rectTenons![0]!)).toEqual([]);
  });
  it('a haunched tenon in a matching stepped mortise is seated', () => {
    expect(seatedBoth(hs())).toEqual([true, true]);
    expect(mortiseJoints(hs().doc)).toHaveLength(2);
  });
  it('a haunched tenon in a plain mortise is NOT seated', () => {
    expect(seatedBoth(hs({}, {}, false, true))).toEqual([false, false]);
  });
  it('a plain tenon in a stepped mortise is NOT seated', () => {
    expect(seatedBoth(hs({}, {}, true, false))).toEqual([false, false]);
  });
  it('the haunch on the wrong world side (strip down, step up) is NOT seated', () => {
    const x = hs({ haunchFrom: 'min' });
    expect(rectTenonFaults(x.r, x.r.rectTenons![0]!)).toEqual([]);
    expect(mortiseFaults(x.a, x.a.mortises![0]!, x.doc.bandTypes)).toEqual([]);
    expect(seatedBoth(x)).toEqual([false, false]);
  });
  it('the step on the wrong side (step down, strip up) is NOT seated', () => {
    const x = hs();
    const flip = (p: Board) => ({ ...p, mortises: [{ ...p.mortises![0]!, haunchSide: p.mortises![0]!.haunchSide === 'max' ? 'min' : 'max' } as Mortise] });
    const doc = flatOf(flip(x.a), flip(x.b), x.r);
    expect(mortiseFaults(doc.boards[0]!, doc.boards[0]!.mortises![0]!, doc.bandTypes)).toEqual([]);
    expect(rectTenonFaults(doc.boards[2]!, doc.boards[2]!.rectTenons![0]!)).toEqual([]);
    expect(seatedInMortise(doc.boards[2]!, doc.boards[2]!.rectTenons![0]!, doc.boards[0]!, doc.boards[0]!.mortises![0]!, doc.bandTypes)).toBe(false);
  });
  it('the turned pairing (width ↔ short) with a haunch is NOT seated, though the same pair without one is (also with the tenon off-axis by TOUCH/2 either way)', () => {
    // A 0.5-wide x 0.625-thick tenon in a mortise whose long edge (0.625) runs along the post's Z: the tenon's thickness lies on
    // `long` and its width on `short`. The strip (1.75..2 of the rail's width, 0.25 wide) equals the step's haunchLong, and the
    // stepped mortise is fault-free, so only the pairing rule can unseat the haunched pair. Off-axis by up to TOUCH along `long`
    // (condition 4 allows it) the side test alone would be fooled: the pairing rule is not redundant.
    const turned = (haunch: boolean, shift: number): boolean => {
      const t = sqTenon('t0', 'min', { thickness: 0.625, thicknessInset: 0.0625 + shift, ...(haunch ? { haunchFrom: 'max', haunchInset: 1, haunchLength: 0.25 } : {}) });
      const m: Mortise = { id: 'ma', face: 'width', from: 'max', along: 'thickness', alongFrom: 'min', station: 0.75, acrossFrom: 'min', inset: 11.5, long: 0.625, short: 0.5, depth: TL + CLEAR,
        ...(haunch ? { haunchSide: 'max', haunchLong: 0.25, haunchDepth: 0.3125 } : {}) };
      const doc = flatOf(post('Post A', -6, [m]), post('Post B', 6), rail([t]));
      const [pa, , r] = doc.boards as [Board, Board, Board];
      expect(builtRectTenons(r)).toHaveLength(1);
      expect(rectTenonFaults(r, r.rectTenons![0]!)).toEqual([]);
      expect(mortiseFaults(pa, pa.mortises![0]!, doc.bandTypes)).toEqual([]);
      return seatedInMortise(r, r.rectTenons![0]!, pa, pa.mortises![0]!, doc.bandTypes);
    };
    for (const shift of [0, TOUCH / 2, -TOUCH / 2]) {
      expect(turned(false, shift), `plain ${shift}`).toBe(true);
      expect(turned(true, shift), `haunched ${shift}`).toBe(false);
    }
  });
  it('haunchLength past haunchDepth + TOUCH is NOT seated; exactly haunchDepth + TOUCH is', () => {
    expect(seatedBoth(hs({ haunchLength: 0.3125 + TOUCH + 1e-4 }))).toEqual([false, false]);
    expect(seatedBoth(hs({ haunchLength: 0.3125 + TOUCH - 1e-4 }))).toEqual([true, true]);
  });
  it('the strip\'s world width differs from haunchLong by 2e-9: NOT seated; by 5e-10: seated', () => {
    expect(seatedBoth(hs({}, { haunchLong: 1.25 + 2e-9 }))).toEqual([false, false]);
    expect(seatedBoth(hs({}, { haunchLong: 1.25 + 5e-10 }))).toEqual([true, true]);
  });
  it('withoutRectTenon drops the haunch strip\'s wood with the tenon (the shoulder clip is past both)', () => {
    const { r } = hs();
    const faces = worldBodyFaces(r);
    const xs = (fs: typeof faces) => fs.flatMap((body) => body.flatMap((f) => f.verts.map((v) => v[0]!)));
    expect(Math.max(...xs(faces))).toBeCloseTo(5.25 + TL, 12);
    expect(Math.max(...xs(withoutRectTenon(faces, r, r.rectTenons![1]!)))).toBeCloseTo(5.25, 12);
  });
});

describe('checkDesign: a haunched rail in stepped mortises', () => {
  it('is clean: no overlap, no unsupported', () => {
    expect(checks(hs().doc)).toEqual([]);
  });
  it('with the steps taken away the strips and tenons overlap the posts (the exemption is the seat\'s)', () => {
    expect(checks(hs({}, {}, false, true).doc).filter((k) => k.startsWith('overlap'))).toContain('overlap:Rail,Post A');
  });
});

// ---- The checks on the plain fixture -------------------------------------------------------------------------------

describe('checkDesign: the tenoned rail between unleaned posts', () => {
  it('both tenons seated: clean (no overlap, no unsupported)', () => {
    expect(checks(plainWith([mA], [mB]))).toEqual([]);
  });

  it('with one mortise removed the tenon overlaps that post; the square shoulders still hold the rail between the posts', () => {
    // Not `unsupported`: a square shoulder is flat wood on the post's face (a contact), and the other end's joint holds it too.
    const doc = plainWith([mA], []);
    expect(mortiseJoints(doc)).toEqual([{ tenonPart: 2, tenon: 't0', mortisePart: 0, mortise: 'ma' }]);
    expect(checks(doc)).toEqual(['overlap:Rail,Post B']);
  });

  it('a seated tenon is exempt against its mortise\'s part ONLY: a block over the tenon is reported', () => {
    // A block inside Post A's mortise zone, over the tenon (y 11.25..11.75, z −0.25..0.25, x −6.25..−5.25): it overlaps the
    // post and the tenon; the rail–block overlap must stand.
    const block = createBoard({ name: 'Block', posture: 'flat', length: 0.5, width: 0.3, thickness: 0.3, position: [-6, 11.4, -0.15] });
    const doc = flatOf(post('Post A', -6, [mA]), post('Post B', 6, [mB]), rail(), block);
    expect(mortiseJoints(doc)).toHaveLength(2);
    expect(checks(doc).filter((k) => k.startsWith('overlap'))).toEqual(['overlap:Block,Post A', 'overlap:Block,Rail']);
  });
});

describe('one seated tenon holds only toward the floor (inv 39 (d), as round tenons\' T7g)', () => {
  it('a peg seated in a shelf that hangs off a post does not hold the shelf up; the peg is held through the shelf', () => {
    // The shelf (flat, X = length, Y = thickness, Z = width) touches the post's +X face by its end only: it hangs. An upright
    // 3/4" peg stands on the shelf's top on a 1/4" square foot tenon seated in a mortise in the shelf's top face.
    const P = createBoard({ name: 'Post', posture: 'upright', length: 30, width: 1.5, thickness: 1.5, position: [0, 0, 0] });
    const peg: Board = { ...createBoard({ name: 'Peg', posture: 'upright', length: 3, width: 0.75, thickness: 0.75, position: [5, 10.75 - 0.5, 0.375] }),
      rectTenons: [{ id: 'pt', end: 'min', length: 0.5, width: 0.25, widthFrom: 'min', widthInset: 0.25, thickness: 0.25, thicknessFrom: 'min', thicknessInset: 0.25 }] };
    const S0 = createBoard({ name: 'Shelf', posture: 'flat', length: 10, width: 1.5, thickness: 0.75, position: [1.5, 10, 0] });
    const m = mortiseFor(S0, peg, peg.rectTenons![0]!, 0.5, 'sm');
    const S: Board = { ...S0, mortises: [m] };
    const doc = flatOf(P, S, peg);
    expect(builtRectTenons(doc.boards[2]!)).toHaveLength(1);
    expect(mortiseFaults(doc.boards[1]!, m)).toEqual([]);
    expect(mortiseJoints(doc)).toEqual([{ tenonPart: 2, tenon: 'pt', mortisePart: 1, mortise: 'sm' }]);
    const hangs = (d: FlatDocument) => checks(d).filter((k) => k.startsWith('hangs'));
    expect(hangs(doc)).toEqual(['hangs:Shelf']);
    // Without the peg, the same.
    expect(hangs(flatOf(P, S0))).toEqual(['hangs:Shelf']);
  });

  it('a rail joined to a post standing OFF the floor holds neither up: both unsupported', () => {
    const lifted = { ...post('Post A', -6, [{ ...mA, station: 10.5 }]), position: [-6.75, 1, -0.75] as Board['position'] };
    const doc = flatOf(lifted, rail([sqTenon('t0', 'min')]));
    expect(mortiseJoints(doc)).toEqual([{ tenonPart: 1, tenon: 't0', mortisePart: 0, mortise: 'ma' }]);
    expect(checks(doc)).toEqual(['unsupported:Post A', 'unsupported:Rail']);
  });
});

// ---- A mitred apron between two raked posts -------------------------------------------------------------------------

/** Two square-set posts raked 8° outward along X only (so the apron's end miters have no `across`), levelled, axes about
 *  12" apart at the floor. */
function rakedPosts(): [Board, Board] {
  const x = slopeOf(8);
  const level = (b: Board): Board => {
    const p = levelPlan(b, IN);
    if (typeof p === 'string') throw new Error(p);
    return { ...b, length: p.length, position: p.position, angleCuts: p.angleCuts };
  };
  const right = createBoard({ name: 'Post B', length: 24, width: 1.5, thickness: 1.5, posture: 'upright', position: [5.25, 0, -0.75],
    lean: { x, z: 0, face: chooseFace(createBoard({ posture: 'upright' }), x, 0), square: true } });
  const left = { ...mirrorPart(right), name: 'Post A' };
  return [level(left), level(right)];
}

/** The mitred apron (`apronFrame`, then ruling R1: the length extended by both tenon lengths, the min side moved out by the
 *  min tenon's, the miters' depths kept so each moves out with its end) and its two mortises (`mortiseFor`). */
function raked(keep: [boolean, boolean] = [true, true]) {
  const [pa, pb] = rakedPosts();
  const O = { top: 14, width: 3, thickness: 0.75, offset: 0 };
  const f = apronFrame(pa, pb, O, IN);
  if (typeof f === 'string') throw new Error(f);
  const position: Board['position'] = [f.position[0] - TL, f.position[1], f.position[2]];
  const apron: Board = {
    ...createBoard({ name: 'Apron', posture: 'on-edge', rotation: f.rotation, length: f.length + 2 * TL, width: O.width, thickness: O.thickness, position, angleCuts: f.angleCuts }),
    rectTenons: [sqTenon('t0', 'min'), sqTenon('t1', 'max')],
  };
  const legs = [pa, pb] as const;
  const ms = ([0, 1] as const).map((i) => mortiseFor(legs[f.legOf[i]]!, apron, apron.rectTenons![i]!, TL + CLEAR, `m${i}`));
  const withM = (leg: Board, i: number) => (keep[i] ? { ...leg, mortises: [ms[f.legOf.indexOf(i as 0 | 1)]!] } : leg);
  return { f, apron, ms, doc: flatOf(withM(pa, 0), withM(pb, 1), apron) };
}

describe('a mitred apron between two raked posts', () => {
  it('is what it claims: posts lean, both end miters, both tenons build, the mortises are tilted and fault-free', () => {
    const { f, doc } = raked();
    const [pa, pb, ap] = doc.boards as [Board, Board, Board];
    expect([leans(pa), leans(pb)]).toEqual([true, true]);
    expect(f.angleCuts).toHaveLength(2);
    for (const c of f.angleCuts) expect(c.across).toBeUndefined();
    expect(builtRectTenons(ap)).toHaveLength(2);
    for (const leg of [pa, pb]) {
      const m = leg.mortises![0]!;
      expect(m.tiltAlong ?? m.tiltAcross).toBeDefined();
      expect(mortiseFaults(leg, m, doc.bandTypes)).toEqual([]);
    }
    // Each shoulder is oblique (parallel to its miter), so its plane has a width component.
    for (const t of ap.rectTenons!) expect(Math.abs(shoulderPlane(ap, t)!.n[1])).toBeGreaterThan(0.1);
    expect(mortiseJoints(doc).map((j) => [j.tenonPart, j.tenon, j.mortisePart])).toEqual([[2, 't0', f.legOf[0]], [2, 't1', f.legOf[1]]]);
  });

  it('both tenons seated: clean', () => {
    expect(checks(raked().doc)).toEqual([]);
  });

  it('both mortises removed: the apron is unsupported and both tenons overlap their posts', () => {
    // The oblique shoulders are no contact and the posts lean (contacts by level faces only): nothing but a joint holds it.
    const doc = raked([false, false]).doc;
    expect(mortiseJoints(doc)).toEqual([]);
    expect(checks(doc)).toEqual(['overlap:Apron,Post A', 'overlap:Apron,Post B', 'unsupported:Apron']);
  });

  it('one mortise removed: that tenon overlaps its post, and the other end\'s joint still holds the apron (one seated tenon is a joint)', () => {
    // Spec §5.1 / the brief say "unsupported" here; that contradicts "one seated tenon is a joint" (§5.1, clause (d)). Pinned
    // as built; flagged to the controller.
    const doc = raked([true, false]).doc;
    expect(mortiseJoints(doc)).toHaveLength(1);
    expect(checks(doc)).toEqual(['overlap:Apron,Post B']);
  });

  it('the apron\'s contact regions stop at the innermost corner of each oblique shoulder', () => {
    const ap = raked().apron;
    const corners = (t: RectTenon) => rectTenonCorners(ap, t).slice(8, 12).map((p) => p[0]);
    const lo = Math.max(...corners(ap.rectTenons![0]!));
    const hi = Math.min(...corners(ap.rectTenons![1]!));
    const rs = contactRegions(ap);
    expect(rs.length).toBeGreaterThan(0);
    expect(Math.min(...rs.map((r) => r.length[0]))).toBe(lo);
    expect(Math.max(...rs.map((r) => r.length[1]))).toBe(hi);
  });
});

describe('a rect tenon\'s wood is never a contact (inv 38)', () => {
  it('a leaning post standing on a foot rect tenon\'s tip is not on the floor', () => {
    const [, pb] = rakedPosts();
    const footed: Board = { ...pb, rectTenons: [{ id: 'ft', end: 'min', length: 0.5, width: 0.5, widthFrom: 'min', widthInset: 0.5, thickness: 0.5, thicknessFrom: 'min', thicknessInset: 0.5 }] };
    const doc = flatOf(footed);
    expect(builtRectTenons(doc.boards[0]!)).toHaveLength(1);
    expect(checks(flatOf(pb))).toEqual(['tips:']); // alone, it stands on its levelled foot (and tips: it leans 8°)
    expect(checks(doc)).toEqual(['unsupported:Post B']);
  });
});

describe('a through mortise (through-tenons spec §5, §7.3)', () => {
  const thr = (m: Mortise): Mortise => { const { depth: _d, ...rest } = m; return { ...rest, through: true }; };
  const tA = thr(mA);
  const tB = thr(mB);
  /** The trestle's rail with tenons `len` long, its shoulders still ON the post faces. */
  const railOf = (len: number): Board => ({
    ...createBoard({ name: 'Rail', posture: 'on-edge', rotation: 0, length: 10.5 + 2 * len, width: 3, thickness: 0.75, position: [-5.25 - len, 10, -0.375] }),
    rectTenons: [sqTenon('t0', 'min', { length: len }), sqTenon('t1', 'max', { length: len })],
  });
  const through = (len: number, postWidth = 1.5) => {
    // A thicker post is built wider across the joint (its inner face stays at ±5.25).
    const mk = (name: string, x: number, m: Mortise): Board => {
      const p = post(name, x, [m]);
      return postWidth === 1.5 ? p : { ...p, width: postWidth, position: [x < 0 ? -5.25 - postWidth : 5.25, 0, -0.75] };
    };
    return flatOf(mk('Post A', -6, tA), mk('Post B', 6, tB), railOf(len));
  };
  const rel = (len: number, postWidth?: number) => throughRelation(through(len, postWidth), 2, 't0');

  it('seats flush, proud and short (no length condition); the fixture builds and is fault-free', () => {
    for (const len of [1.5, 1.75, 1]) {
      const doc = through(len);
      const [a, , r] = doc.boards as [Board, Board, Board];
      expect(builtRectTenons(r)).toHaveLength(2);
      expect(mortiseFaults(a, a.mortises![0]!, doc.bandTypes)).toEqual([]);
      expect(seatedInMortise(r, r.rectTenons![0]!, a, a.mortises![0]!)).toBe(true);
      expect(mortiseJoints(doc)).toHaveLength(2);
    }
  });
  it('a BLIND mortise of depth 1 still refuses a 1-1/4 tenon (condition 6 unchanged for blind)', () => {
    const doc = flatOf(post('Post A', -6, [{ ...mA, depth: 1 }]), post('Post B', 6, [{ ...mB, depth: 1 }]), railOf(1.25));
    const [a, , r] = doc.boards as [Board, Board, Board];
    expect(mortiseFaults(a, a.mortises![0]!, doc.bandTypes)).toEqual([]);
    expect(seatedInMortise(r, r.rectTenons![0]!, a, a.mortises![0]!)).toBe(false);
    expect(mortiseJoints(doc)).toHaveLength(0);
  });
  it('throughRelation: flush, proud, short; null for a blind seat and for an unseated tenon', () => {
    expect(rel(1.5)).toEqual({ kind: 'flush' });
    expect(rel(1.75)).toEqual({ kind: 'proud', by: 0.25 });
    expect(rel(1)).toEqual({ kind: 'short', by: 0.5 });
    expect(throughRelation(plainWith([mA], [mB]), 2, 't0')).toBeNull();
    const off = flatOf(post('Post A', -6, [{ ...tA, station: 11.5 + 1 }]), post('Post B', 6, [tB]), railOf(1.5));
    expect(throughRelation(off, 2, 't0')).toBeNull();
    expect(throughRelation(through(1.5), 2, 'nope')).toBeNull();
  });
  it('a post resized thicker across the joint (1-3/4) with L = 1.5 is seated, 1/4" short of the far face', () => {
    expect(rel(1.5, 1.75)).toEqual({ kind: 'short', by: 0.25 });
    const doc = through(1.5, 1.75);
    expect(mortiseJoints(doc)).toHaveLength(2);
    expect(throughRelationText(rel(1.5, 1.75)!, IN)).toBe('1/4" short of the far face');
  });
  it('the words', () => {
    expect(throughRelationText({ kind: 'flush' }, IN)).toBe('flush');
    expect(throughRelationText({ kind: 'proud', by: 0.25 }, IN)).toBe('proud 1/4"');
  });
  it('a trestle of flush through tenons on posts standing on the floor: no unsupported, no overlap', () => {
    const doc = through(1.5);
    expect(mortiseJoints(doc)).toHaveLength(2);
    const bad = checks(doc).filter((c) => c.startsWith('unsupported') || c.startsWith('overlap'));
    expect(bad).toEqual([]);
  });
  it('the cut list row is the same for flush and proud twins (the relation is never in rectTenonLine)', () => {
    const lines = (len: number) => rectTenonLine(through(len).boards[2]!, railOf(len).rectTenons![0]!, IN);
    expect(lines(1.5).replace(/1-1\/2"/g, 'L')).toBe(lines(1.75).replace(/1-3\/4"/g, 'L'));
    expect(lines(1.5)).not.toMatch(/flush|proud|short/);
    expect(lines(1.75)).not.toMatch(/flush|proud|short/);
    const rows = (len: number) => buildCutList(through(len)).groups.flatMap((g) => g.rows).flatMap((r) => r.setup).filter((l) => l.startsWith('Tenon '));
    for (const len of [1.5, 1.75]) {
      expect(rows(len).length).toBeGreaterThan(0);
      expect(rows(len).join('\n')).not.toMatch(/flush|proud|short of/);
    }
  });
  it('the Plans key carries the relation after the tenon text; a part with no through seat keeps its text', () => {
    const doc = through(1.75);
    const r = doc.boards[2]!;
    const rels = throughRelations(doc.boards, doc.bandTypes);
    const key = partFeatures(r, IN, doc.bandTypes, (id) => rels.get(relationKey(r.id, id))).find((f) => f.tags[0]!.includes(':tenon:t0'))!;
    expect(key.text).toBe(`${rectTenonText(r, r.rectTenons![0]!, IN)}, proud 1/4"`);
    expect(partFeatures(r, IN, doc.bandTypes).find((f) => f.tags[0]!.includes(':tenon:t0'))!.text).toBe(rectTenonText(r, r.rectTenons![0]!, IN));
  });
  it('mortiseText of a through mortise has no depth; a blind one is unchanged', () => {
    expect(mortiseText(tA, IN)).toBe('Mortise 1/2" × 1/2", through, in the width face (max side), centred 11-1/2" from the length min end and 3/4" in from the thickness min side');
    expect(mortiseText(mA, IN)).toBe('Mortise 1/2" × 1/2" × 1-1/16" deep in the width face (max side), centred 11-1/2" from the length min end and 3/4" in from the thickness min side');
  });
});

describe('a rect tenon ON a leaning part (fu 728, Task 5): the seat composes the TENON part\'s lean', () => {
  // A raked, levelled post (`rakedPosts`' Post B) carries a 1/2" square tenon on its level TOP end; a flat rail lies on that
  // level top, its mortise built from the tenon's WORLD prism (`mortiseFor`), so it is tilted by the rake.
  function tenonedPost(leanKept = true) {
    const post0 = rakedPosts()[1];
    const post: Board = { ...post0, rectTenons: [sqTenon('tp', 'max', { width: 0.5, widthInset: 0.5, thickness: 0.5, thicknessInset: 0.5 })] };
    const topY = Math.max(...rectTenonCorners(post, post.rectTenons![0]!).slice(0, 4).map((p) => W(post, p)[1]!));
    const shoulderX = rectTenonCorners(post, post.rectTenons![0]!).slice(0, 4).map((p) => W(post, p)[0]!);
    const x0 = Math.min(...shoulderX) - 3;
    const rail0 = createBoard({ name: 'Rail', posture: 'flat', length: 8, width: 3, thickness: 1.5, position: [x0, topY, -1.5] });
    const rail: Board = { ...rail0, mortises: [mortiseFor(rail0, post, post.rectTenons![0]!, TL + CLEAR, 'm')] };
    const shown = leanKept ? post : (({ lean: _l, ...rest }) => rest as Board)(post);
    return flatOf(shown, rail);
  }

  it('is what it claims: the post leans, its tenon builds fault-free, the rail\'s mortise is tilted and fault-free', () => {
    const doc = tenonedPost();
    const [post, rail] = doc.boards as [Board, Board];
    expect(leans(post)).toBe(true);
    expect(builtRectTenons(post)).toHaveLength(1);
    expect(rectTenonFaults(post, post.rectTenons![0]!)).toEqual([]);
    const m = rail.mortises![0]!;
    expect(m.tiltAlong ?? m.tiltAcross).toBeDefined();
    expect(mortiseFaults(rail, m, doc.bandTypes)).toEqual([]);
  });

  it('seated: one joint, tenon part the leaning post', () => {
    expect(mortiseJoints(tenonedPost()).map((j) => [j.tenonPart, j.tenon, j.mortisePart, j.mortise])).toEqual([[0, 'tp', 1, 'm']]);
  });

  it('the same mortise with the post\'s lean removed seats nothing (the lean is composed, not ignored)', () => {
    expect(mortiseJoints(tenonedPost(false))).toEqual([]);
  });
});

describe('a leaning part\'s mortise mouth snap points (fu 728, Task 4)', () => {
  it('each raked post offers its mouth\'s four corners and centre where the LEANING part puts them in the world', () => {
    const doc = raked().doc;
    for (const post of (doc.boards as Board[]).slice(0, 2)) {
      expect(leans(post)).toBe(true);
      const pts = boardSnapPoints(post);
      const has = (at: P, kind: string) => pts.some((p) => p.kind === kind && Math.hypot(...sub(p.at, at)) < 1e-9);
      const f = mortiseFrame(post, post.mortises![0]!);
      for (const c of f.mouth) expect(has(W(post, c), 'corner')).toBe(true);
      expect(has(W(post, scale(f.mouth.reduce((s, p) => add(s, p), [0, 0, 0] as V3), 1 / 4)), 'face-center')).toBe(true);
      // Not where the same part would put them unleaned (the rake moves the top of a 24" post well past 1e-9).
      const plain = (({ lean: _l, ...r }) => r as Board)(post);
      expect(f.mouth.some((c) => has(W(plain, c), 'corner'))).toBe(false);
    }
  });
});

describe('trioMortiseTenons and the Plans key (fu 714)', () => {
  type Lookup = Map<string, TrioMortiseTenon>;
  const lookup = (map: Lookup) => (b: Board): MortiseTenonOf => (k, id) => map.get(`${b.id}|${k}:${id}`);
  const keyOf = (b: Board, units: Units, bandTypes: FlatDocument['bandTypes'], of?: MortiseTenonOf, rel?: Parameters<typeof partFeatures>[3]) =>
    partFeatures(b, units, bandTypes, rel, undefined, undefined, undefined, of);
  const feat = (fs: ReturnType<typeof partFeatures>, tag: string) => fs.find((f) => f.tags[0]!.endsWith(tag))!;
  const JOINT = 'Mortise and tenon 1/2" × 1/2": tenon 1" long — length includes it; mortise 1-1/16" deep';

  it('one call: four keys, both halves of a joint → the SAME object, the world joint key, no relation for a blind seat', () => {
    const doc = plainWith([mA], [mB]);
    const [a, b, r] = doc.boards as [Board, Board, Board];
    const map = trioMortiseTenons(doc.boards, doc.bandTypes);
    expect([...map.keys()].sort()).toEqual([`${a.id}|mortise:ma`, `${b.id}|mortise:mb`, `${r.id}|tenon:t0`, `${r.id}|tenon:t1`].sort());
    const j = map.get(`${r.id}|tenon:t0`)!;
    expect(map.get(`${a.id}|mortise:ma`)).toBe(j);
    expect(j.joint).toBe(`mt:${r.id}|t0|${a.id}|ma`);
    expect(j).toMatchObject({ tenonBoard: r, tenon: r.rectTenons![0], mortiseBoard: a, mortise: a.mortises![0], relation: null });
    expect(map.get(`${b.id}|mortise:mb`)).toBe(map.get(`${r.id}|tenon:t1`));
    expect(map.get(`${b.id}|mortise:mb`)!.joint).toBe(`mt:${r.id}|t1|${b.id}|mb`);
  });

  it('no mortise in the parts: an empty map', () => {
    expect(trioMortiseTenons(plainWith([], []).boards).size).toBe(0);
    expect(trioMortiseTenons([]).size).toBe(0);
  });

  it('the key: both halves print ONE line with ONE corner; the other joint has another corner', () => {
    const doc = plainWith([mA], [mB]);
    const [a, b, r] = doc.boards as [Board, Board, Board];
    const of = lookup(trioMortiseTenons(doc.boards, doc.bandTypes));
    const [fa, fb, fr] = [a, b, r].map((p) => keyOf(p, IN, doc.bandTypes, of(p)));
    const t0 = feat(fr!, ':tenon:t0'), ma = feat(fa!, ':mortise:ma'), t1 = feat(fr!, ':tenon:t1'), mb = feat(fb!, ':mortise:mb');
    expect(t0.text).toBe(JOINT);
    expect(ma.text).toBe(JOINT);
    expect(t0.corner).toBe(ma.corner);
    expect(t0.corner).toBe(`mt:${r.id}|t0|${a.id}|ma`);
    expect(t1.text).toBe(JOINT);
    expect(mb.text).toBe(JOINT);
    expect(t1.corner).toBe(mb.corner);
    expect(t1.corner).not.toBe(t0.corner);
    // Tags and true directions unchanged: each half keeps its own tag.
    const plain = [a, b, r].map((p) => keyOf(p, IN, doc.bandTypes));
    for (const [i, fs] of [fa!, fb!, fr!].entries()) {
      expect(fs.map((f) => [f.key, f.tags, f.trueAxis, f.trueNormal])).toEqual(plain[i]!.map((f) => [f.key, f.tags, f.trueAxis, f.trueNormal]));
    }
  });

  it('a seated mortise keeps its stored place in the key, between unseated ones', () => {
    const mz: Mortise = { ...mA, id: 'mz', station: 20 };
    const my: Mortise = { ...mA, id: 'my', station: 5 };
    const doc = plainWith([my, mA, mz], [mB]);
    const a = doc.boards[0]!;
    expect(a.mortises!.every((m) => mortiseFaults(a, m, doc.bandTypes).length === 0)).toBe(true);
    const fs = keyOf(a, IN, doc.bandTypes, lookup(trioMortiseTenons(doc.boards, doc.bandTypes))(a));
    expect(fs.map((f) => f.tags[0]!.split(':').slice(1).join(':'))).toEqual(['mortise:my', 'mortise:ma', 'mortise:mz']);
    expect(fs.map((f) => 'corner' in f)).toEqual([false, true, false]);
  });

  it('absent 8th argument: today\'s keys exactly (no corner, the plain tenon and mortise lines)', () => {
    const doc = plainWith([mA], [mB]);
    for (const p of doc.boards) {
      const fs = keyOf(p, IN, doc.bandTypes);
      expect(fs).toEqual(keyOf(p, IN, doc.bandTypes, () => undefined));
      for (const f of fs) expect('corner' in f).toBe(false);
      for (const t of p.rectTenons ?? []) expect(feat(fs, `:tenon:${t.id}`).text).toBe(rectTenonText(p, t, IN));
      for (const m of p.mortises ?? []) expect(feat(fs, `:mortise:${m.id}`).text).toBe(mortiseText(m, IN, p));
    }
  });

  it('unseated (Post B 1/8" off): t1 and mb keep their plain lines and no corner; t0 and ma still join', () => {
    const doc = flatOf(post('Post A', -6, [mA]), post('Post B', 6 + 1 / 8, [mB]), rail());
    const [a, b, r] = doc.boards as [Board, Board, Board];
    const map = trioMortiseTenons(doc.boards, doc.bandTypes);
    expect(map.size).toBe(2);
    const of = lookup(map);
    const t1 = feat(keyOf(r, IN, doc.bandTypes, of(r)), ':tenon:t1');
    const mb = feat(keyOf(b, IN, doc.bandTypes, of(b)), ':mortise:mb');
    expect(t1.text).toBe(rectTenonText(r, r.rectTenons![1]!, IN));
    expect(mb.text).toBe(mortiseText(b.mortises![0]!, IN, b));
    expect('corner' in t1).toBe(false);
    expect('corner' in mb).toBe(false);
    expect(feat(keyOf(a, IN, doc.bandTypes, of(a)), ':mortise:ma').text).toBe(JOINT);
  });

  it('a faulted half keeps its plain line and the fault suffix, even if a lookup claims it (the fault is re-checked here)', () => {
    const deep: Mortise = { ...mB, depth: 2 };
    const doc = plainWith([mA], [deep]);
    const [, b, r] = doc.boards as [Board, Board, Board];
    expect(mortiseFaults(b, b.mortises![0]!, doc.bandTypes)).not.toEqual([]);
    const map = trioMortiseTenons(doc.boards, doc.bandTypes);
    expect(map.has(`${b.id}|mortise:mb`)).toBe(false);
    expect(map.has(`${r.id}|tenon:t1`)).toBe(false);
    const plainMb = `${mortiseText(b.mortises![0]!, IN, b)}${FAULT_SUFFIX}`;
    expect(feat(keyOf(b, IN, doc.bandTypes, lookup(map)(b)), ':mortise:mb').text).toBe(plainMb);
    // A lookup that (wrongly) joins the faulted mortise: still the plain faulted line, no corner.
    const fake: TrioMortiseTenon = { joint: 'mt:fake', tenonBoard: r, tenon: r.rectTenons![1]!, mortiseBoard: b, mortise: b.mortises![0]!, relation: null };
    const mbF = feat(keyOf(b, IN, doc.bandTypes, (k) => (k === 'mortise' ? fake : undefined)), ':mortise:mb');
    expect(mbF.text).toBe(plainMb);
    expect('corner' in mbF).toBe(false);
    // The tenon half too: a faulted tenon (four wedge kerfs) a lookup claims keeps its plain line and the suffix.
    const bad = { ...r, rectTenons: [r.rectTenons![0]!, { ...r.rectTenons![1]!, wedges: 4 as unknown as 1, wedgeDepth: 0.5, wedgeKerf: 0.0625 }] };
    expect(rectTenonFaults(bad, bad.rectTenons[1]!)).not.toEqual([]);
    const t1F = feat(keyOf(bad, IN, doc.bandTypes, (k) => (k === 'tenon' ? { ...fake, tenonBoard: bad, tenon: bad.rectTenons[1]! } : undefined)), ':tenon:t1');
    expect(t1F.text).toBe(`${rectTenonText(bad, bad.rectTenons[1]!, IN)}${FAULT_SUFFIX}`);
    expect('corner' in t1F).toBe(false);
  });

  it('haunched and stepped: the joint line carries the haunch and the step clauses', () => {
    const x = hs();
    const map = trioMortiseTenons(x.doc.boards, x.doc.bandTypes);
    expect(map.size).toBe(4);
    const of = lookup(map);
    const t0 = feat(keyOf(x.r, IN, x.doc.bandTypes, of(x.r)), ':tenon:t0');
    const ma = feat(keyOf(x.a, IN, x.doc.bandTypes, of(x.a)), ':mortise:ma');
    const tail = rectTenonText(x.r, x.r.rectTenons![0]!, IN).split('long — length includes it')[1]!;
    const step = stepWords(x.a.mortises![0]!, IN, x.a);
    expect(tail).toContain('haunch');
    expect(step).toContain('haunch slot');
    expect(t0.text).toBe(`Mortise and tenon 1/2" × 1/2": tenon 1" long — length includes it${tail}; mortise 1-1/16" deep, ${step}`);
    expect(ma.text).toBe(t0.text);
    expect(ma.corner).toBe(t0.corner);
  });

  it('a wedged AND haunched tenon (it builds and seats): the kerf clause comes before the haunch clause, literally', () => {
    const x = hs({ wedges: 2, wedgeDepth: 0.5, wedgeKerf: 0.0625 });
    const t = x.r.rectTenons![0]!;
    expect(rectTenonFaults(x.r, t)).toEqual([]);
    const map = trioMortiseTenons(x.doc.boards, x.doc.bandTypes);
    expect(map.size).toBe(4);
    const line = feat(keyOf(x.r, IN, x.doc.bandTypes, lookup(map)(x.r)), ':tenon:t0').text;
    expect(line).toBe('Mortise and tenon 1/2" × 1/2": tenon 1" long — length includes it, 2 wedge kerfs 1/2" deep, 1/16" kerf — make 2 wedges per tenon'
      + `, with a 1/4" haunch to the top edge; mortise 1-1/16" deep, ${stepWords(x.a.mortises![0]!, IN, x.a)}`);
    expect(feat(keyOf(x.a, IN, x.doc.bandTypes, lookup(map)(x.a)), ':mortise:ma').text).toBe(line);
  });

  it('through flush: the line ends `; mortise through; tenon flush with the far face`, once, even with relationOf also given', () => {
    const { depth: _d, ...rest } = mA;
    const tA: Mortise = { ...rest, through: true };
    const tB: Mortise = { ...tA, id: 'mb', from: 'min' };
    const len = 1.5;
    const r0: Board = {
      ...createBoard({ name: 'Rail', posture: 'on-edge', rotation: 0, length: 10.5 + 2 * len, width: 3, thickness: 0.75, position: [-5.25 - len, 10, -0.375] }),
      rectTenons: [sqTenon('t0', 'min', { length: len }), sqTenon('t1', 'max', { length: len })],
    };
    const doc = flatOf(post('Post A', -6, [tA]), post('Post B', 6, [tB]), r0);
    const [a, , r] = doc.boards as [Board, Board, Board];
    const map = trioMortiseTenons(doc.boards, doc.bandTypes);
    expect(map.get(`${r.id}|tenon:t0`)!.relation).toEqual({ kind: 'flush' });
    const of = lookup(map);
    const rels = throughRelations(doc.boards, doc.bandTypes);
    const t0 = feat(keyOf(r, IN, doc.bandTypes, of(r), (id) => rels.get(relationKey(r.id, id))), ':tenon:t0');
    const ma = feat(keyOf(a, IN, doc.bandTypes, of(a)), ':mortise:ma');
    expect(t0.text).toBe('Mortise and tenon 1/2" × 1/2": tenon 1-1/2" long — length includes it; mortise through; tenon flush with the far face');
    expect(t0.text.match(/flush/g)).toHaveLength(1);
    expect(ma.text).toBe(t0.text);
  });

  it('through short: a tenon 1" long in a through mortise reads `; mortise through; tenon 1/2" short of the far face`, through the real lookup', () => {
    const { depth: _d, ...rest } = mA;
    const tA: Mortise = { ...rest, through: true };
    const tB: Mortise = { ...tA, id: 'mb', from: 'min' };
    const len = 1;
    const r0: Board = {
      ...createBoard({ name: 'Rail', posture: 'on-edge', rotation: 0, length: 10.5 + 2 * len, width: 3, thickness: 0.75, position: [-5.25 - len, 10, -0.375] }),
      rectTenons: [sqTenon('t0', 'min', { length: len }), sqTenon('t1', 'max', { length: len })],
    };
    const doc = flatOf(post('Post A', -6, [tA]), post('Post B', 6, [tB]), r0);
    const [a, , r] = doc.boards as [Board, Board, Board];
    const map = trioMortiseTenons(doc.boards, doc.bandTypes);
    expect(map.get(`${r.id}|tenon:t0`)!.relation).toEqual({ kind: 'short', by: 0.5 });
    const of = lookup(map);
    const t0 = feat(keyOf(r, IN, doc.bandTypes, of(r)), ':tenon:t0');
    expect(t0.text).toBe('Mortise and tenon 1/2" × 1/2": tenon 1" long — length includes it; mortise through; tenon 1/2" short of the far face');
    expect(feat(keyOf(a, IN, doc.bandTypes, of(a)), ':mortise:ma').text).toBe(t0.text);
  });

  it('a loose tenon beside the M&T keeps `Loose tenon, …`; none of its mortises is in the map', () => {
    const doc = migrateDocument({ ...createDocument('Mixed'), boards: [post('Post A', -6, [mA]), post('Post B', 6, [mB]), rail(), ...rawPair().boards] });
    const flat = flatDocument(doc);
    const map = trioMortiseTenons(flat.boards, flat.bandTypes);
    expect(map.size).toBe(4);
    for (const k of map.keys()) expect(k.startsWith('rail-b|') || k.startsWith('stile-l|')).toBe(false);
    const look = planSlotJoints(doc, null);
    const of = lookup(map);
    for (const p of flat.boards.slice(3)) {
      const fs = partFeatures(p, IN, flat.bandTypes, undefined, (id, fam) => look(p.id, id, fam), undefined, undefined, of(p));
      const m = fs.find((f) => f.tags[0]!.includes(':mortise:'))!;
      expect(m.text).toMatch(/^Loose tenon, /);
      expect('corner' in m).toBe(false);
    }
    const a = flat.boards[0]!;
    expect(feat(keyOf(a, IN, flat.bandTypes, of(a)), ':mortise:ma').text).toBe(JOINT);
  });
});
