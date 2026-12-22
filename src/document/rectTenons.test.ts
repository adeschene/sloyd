import { createBoard } from './document';
import { sameShared } from './links';
import type { AngleCut, Board, Dimension, HoleRow, Mortise, RectTenon, SloydDocument } from './types';
import {
  RECT_TENON_FIELDS, builtRectTenons, copyRectTenon, hasRectTenons, lowerRectTenons, mirrorRectTenons, rectTenonAt, rectTenonFaults, rectTenonValues, tenonOffset, tenonPlace, rectTenonClearHits, addedRectTenonFaults, faultOfKey, kerfSlabs,
  onRectTenonSurface, rectTenonsOf, haunchHalfSpaces, rectTenonWaste, sameRectTenon, hasHaunch, shoulderPlane, tenonHalfSpaces, withRectTenons,
} from './rectTenons';
import { boardBodies, bodyVerts, bodyVolume, partGeometry, type Body } from './bodies';
import { keptHalfSpace, miterCut, type V3 } from './angleCuts';
import { apronPlan } from './aprons';
import { squareStoolDocument } from './stoolFixture';
import { worldParts } from './tree';
import { realBodied } from './designCheck';
import { geometryBoard } from './profiles';

const DIMS: Dimension[] = ['length', 'width', 'thickness'];
const lo: RectTenon = { id: 'r1', end: 'min', length: 1, width: 2, widthFrom: 'min', widthInset: 0.25, thickness: 0.25, thicknessFrom: 'max', thicknessInset: 0.5 };
const hi: RectTenon = { id: 'r2', end: 'max', length: 1.25, width: 1.5, widthFrom: 'max', widthInset: 0.125, thickness: 0.25, thicknessFrom: 'min', thicknessInset: 0.25 };

describe('rect tenons: the stored form (apron tenons spec §3.1)', () => {
  it('lists every field but id in the table', () => {
    expect(Object.keys(RECT_TENON_FIELDS).sort()).toEqual(['end', 'length', 'thickness', 'thicknessFrom', 'thicknessInset', 'wedgeDepth', 'wedgeKerf', 'wedges', 'wedgeMaterial', 'wedgeFat', 'width', 'widthFrom', 'widthInset', 'haunchFrom', 'haunchInset', 'haunchLength', 'ends', 'flare', 'pinDiameter', 'pinAt', 'pinOffset', 'pinSpacing', 'pinStagger'].sort());
  });
  it('a part with no key reads as none', () => {
    const b = createBoard({ name: 'Leg' });
    expect('rectTenons' in b).toBe(false);
    expect(rectTenonsOf(b)).toEqual([]);
    expect(hasRectTenons(b)).toBe(false);
  });
  it('withRectTenons(b, []) has no key, and orders min first', () => {
    const b = withRectTenons(createBoard({ name: 'Leg' }), [hi, lo]);
    expect(b.rectTenons!.map((t) => t.end)).toEqual(['min', 'max']);
    expect(rectTenonAt(b, 'max')).toBe(hi);
    const bare = withRectTenons(b, []);
    expect('rectTenons' in bare).toBe(false);
    expect('rectTenons' in withRectTenons(createBoard({ name: 'Leg' }), [])).toBe(false);
  });
  it('sameRectTenon tells apart every field, ignores id, and copies are distinct objects', () => {
    expect(sameRectTenon(lo, { ...lo, id: 'z' } as RectTenon)).toBe(true);
    for (const k of Object.keys(RECT_TENON_FIELDS) as (keyof typeof RECT_TENON_FIELDS)[]) {
      const changed = { ...lo, [k]: typeof lo[k] === 'number' ? (lo[k] as number) + 1 : lo[k] === 'min' ? 'max' : 'min' } as RectTenon;
      expect(sameRectTenon(lo, changed), k).toBe(false);
    }
    expect(copyRectTenon(lo)).not.toBe(lo);
    expect(rectTenonValues(lo)).toBe(rectTenonValues(copyRectTenon(lo)));
  });
});

describe('rect tenons: mirrors (apron tenons spec §3.1, inv 44)', () => {
  it('mirror along each dimension is its own inverse, exactly', () => {
    for (const d of DIMS) {
      const m = mirrorRectTenons([lo, hi], d);
      expect(m, d).not.toEqual([lo, hi]);
      expect(mirrorRectTenons(m, d), d).toEqual([lo, hi]);
    }
  });
  it('the length mirror swaps ends and re-sorts; width and thickness flip only their own flag', () => {
    const m = mirrorRectTenons([lo, hi], 'length');
    expect(m.map((t) => [t.id, t.end])).toEqual([['r2', 'min'], ['r1', 'max']]);
    expect(mirrorRectTenons([lo], 'width')[0]).toEqual({ ...lo, widthFrom: 'max' });
    expect(mirrorRectTenons([lo], 'thickness')[0]).toEqual({ ...lo, thicknessFrom: 'min' });
  });
  it('a drawbore pin has no side: every mirror keeps pinDiameter and pinAt as they are (spec D8, fu 711)', () => {
    const pinned: RectTenon = { ...lo, pinDiameter: 0.25, pinAt: 0.375 };
    for (const d of DIMS) {
      const t = mirrorRectTenons([pinned], d)[0]!;
      expect([t.pinDiameter, t.pinAt], d).toEqual([0.25, 0.375]);
    }
  });
  it('an empty list comes back as the same array', () => {
    const e: RectTenon[] = [];
    for (const d of DIMS) expect(mirrorRectTenons(e, d)).toBe(e);
  });
  it('lowerRectTenons returns the stored array when nothing changed', () => {
    const stored = [lo, hi];
    for (const d of DIMS) expect(lowerRectTenons(stored, { rectTenons: mirrorRectTenons(stored, d) }, d).rectTenons, d).toBe(stored);
  });
  it('lowerRectTenons maps an edited draft back through the mirror, and a draft with none adds no key', () => {
    const stored = [lo];
    const draft = { rectTenons: mirrorRectTenons([{ ...lo, length: 2 }], 'width') };
    expect(lowerRectTenons(stored, draft, 'width').rectTenons).toEqual([{ ...lo, length: 2 }]);
    expect('rectTenons' in lowerRectTenons(stored, {}, 'width')).toBe(false);
    expect('rectTenons' in lowerRectTenons(stored, { rectTenons: [] }, 'width')).toBe(false);
  });
});

// ---- Task 3: the tenon in the bodies, and its faults (apron tenons spec §3.2, §3.4) ---------------------------------------

/** A 10 x 3 x 3/4 apron-sized part, square ends. */
const bar = (over: Partial<Board> = {}) => createBoard({ length: 10, width: 3, thickness: 0.75, ...over });
/** Centred on both section axes: 2 x 1/4 from 1/2 and 1/4 in, 1 long. */
const centred = (end: RectTenon['end'] = 'max', over: Partial<RectTenon> = {}): RectTenon =>
  ({ id: `t-${end}`, end, length: 1, width: 2, widthFrom: 'min', widthInset: 0.5, thickness: 0.25, thicknessFrom: 'min', thicknessInset: 0.25, ...over });
const tenoned = (ts: RectTenon[], over: Partial<Board> = {}) => withRectTenons(bar(over), ts);

const boxOf = (body: Body) => {
  const vs = bodyVerts(body);
  const lo = [0, 1, 2].map((k) => Math.min(...vs.map((v) => v[k]!)));
  const hi = [0, 1, 2].map((k) => Math.max(...vs.map((v) => v[k]!)));
  return { lo, hi };
};
const tagged = (body: Body) => body.faces.some((f) => f.rtenon !== undefined);

/** The square stool's front apron (its ends compound miters), its dowel rows removed, a tenon on each end. */
function stoolApron(): Board {
  const doc: SloydDocument = squareStoolDocument();
  const ids = ['Front right', 'Front left'].map((n) => worldParts(doc).find((x) => x.name === n)!.id) as [string, string];
  const p = apronPlan(doc, ids, { top: 16, width: 3, thickness: 0.75, dowels: 2, diameter: 3 / 8, legDepth: 5 / 16, apronDepth: 1 });
  if (typeof p === 'string') throw new Error(p);
  const t = (end: RectTenon['end']): RectTenon =>
    ({ id: `s-${end}`, end, length: 1, width: 2.25, widthFrom: 'max', widthInset: 0.5, thickness: 0.25, thicknessFrom: 'min', thicknessInset: 0.125 });
  return withRectTenons({ ...p.apron, holes: [] }, [t('min'), t('max')]);
}

describe('rect tenons: the planes (apron tenons spec §3.2)', () => {
  it('a square end: the shoulder is the end plane moved `length` back; the four sides bound the section', () => {
    const b = tenoned([centred('max'), centred('min')]);
    expect(shoulderPlane(b, centred('max'))).toEqual({ n: [-1, 0, 0], d: 9 });
    expect(shoulderPlane(b, centred('min'))).toEqual({ n: [1, 0, 0], d: -1 });
    const inside = (p: V3) => tenonHalfSpaces(b, centred('max')).every((h) => h.n[0] * p[0] + h.n[1] * p[1] + h.n[2] * p[2] + h.d >= -1e-12);
    expect(inside([9.5, 0.5, 0.25]) && inside([9.5, 2.5, 0.5])).toBe(true);
    expect(inside([9.5, 0.49, 0.3]) || inside([9.5, 1, 0.51]) || inside([9.5, 2.51, 0.3]) || inside([9.5, 1, 0.24])).toBe(false);
    // From the max side: the same sizes measured from the other faces.
    const m = centred('max', { widthFrom: 'max', widthInset: 0.25, thicknessFrom: 'max', thicknessInset: 0.125 });
    const inM = (p: V3) => tenonHalfSpaces(b, m).every((h) => h.n[0] * p[0] + h.n[1] * p[1] + h.n[2] * p[2] + h.d >= -1e-12);
    expect(inM([9.5, 0.75, 0.375]) && inM([9.5, 2.75, 0.625])).toBe(true);
    expect(inM([9.5, 0.74, 0.5]) || inM([9.5, 2.76, 0.5]) || inM([9.5, 1, 0.36]) || inM([9.5, 1, 0.63])).toBe(false);
  });
});

describe('rect tenons: the bodies (apron tenons spec §3.2)', () => {
  it('a square-ended part with a centred tenon has two bodies: the stock to the shoulder, and the section box past it', () => {
    const b = tenoned([centred('max')]);
    const bodies = boardBodies(b);
    expect(bodies).toHaveLength(2);
    const [main, tenon] = bodies.map(boxOf);
    expect(main).toEqual({ lo: [0, 0, 0], hi: [9, 3, 0.75] });
    expect(tenon).toEqual({ lo: [9, 0.5, 0.25], hi: [10, 2.5, 0.5] });
    expect(bodies.every(tagged)).toBe(true);
    // The tenon body is exactly that box: six faces, every vertex at a corner of it.
    expect(bodies[1]!.faces).toHaveLength(6);
    for (const v of bodyVerts(bodies[1]!)) {
      expect([9, 10]).toContain(v[0]);
      expect([0.5, 2.5]).toContain(v[1]);
      expect([0.25, 0.5]).toContain(v[2]);
    }
  });

  it('on a compound end miter the shoulder is parallel to the tip, `length` back along the length axis', () => {
    const b = stoolApron();
    expect(builtRectTenons(b)).toHaveLength(2);
    const bodies = boardBodies(b);
    for (const t of b.rectTenons!) {
      const cut = b.angleCuts.find((c) => c.face === 'length' && c.from === t.end) as AngleCut;
      expect(cut.across).toBeDefined();
      const tip = keptHalfSpace(b, cut)!;
      const g = (p: V3) => tip.n[0] * p[0] + tip.n[1] * p[1] + tip.n[2] * p[2] + tip.d;
      const toward = t.end === 'max' ? 1 : -1;
      const sides = tenonHalfSpaces(b, t);
      const inSection = (p: V3) => sides.every((h) => h.n[0] * p[0] + h.n[1] * p[1] + h.n[2] * p[2] + h.d >= -1e-9);
      const ten = bodies.filter((body) => bodyVerts(body).every(inSection) && bodyVerts(body).some((v) => (t.end === 'max' ? v[0] > 5 : v[0] < 5)));
      expect(ten).toHaveLength(1);
      let tipSide = 0;
      const shoulderVerts: V3[] = [];
      for (const v of bodyVerts(ten[0]!)) {
        if (Math.abs(g(v)) < 1e-9) { tipSide += 1; continue; }
        shoulderVerts.push(v);
        expect(Math.abs(g([v[0] + toward * t.length, v[1], v[2]]))).toBeLessThan(1e-12);
      }
      expect([tipSide, shoulderVerts.length]).toEqual([4, 4]);
      // `shoulderPlane` passes through the BUILT shoulder (its offset, read off the bodies; its normal is the tip's by
      // construction, fu 729: asserting that alone was a tautology).
      const sh = shoulderPlane(b, t)!;
      for (const v of shoulderVerts) expect(Math.abs(sh.n[0] * v[0] + sh.n[1] * v[1] + sh.n[2] * v[2] + sh.d)).toBeLessThan(1e-9);
      // The shoulder face of the stock and the tip face: equal outward normals.
      const shoulderFace = bodies.flatMap((x) => x.faces).find((f) => f.rtenon === t.id && f.n.every((c, k) => c === -tip.n[k]!));
      const tipFace = bodies.flatMap((x) => x.faces).find((f) => f.cut === cut.id);
      expect(shoulderFace).toBeDefined();
      expect(shoulderFace!.n).toEqual(tipFace!.n);
    }
  });

  it('no body vertex lies outside the stock box (the stool apron, a tenon on both ends)', () => {
    const b = stoolApron();
    expect(builtRectTenons(b)).toHaveLength(2);
    const vs = boardBodies(b).flatMap(bodyVerts);
    expect(vs.length).toBeGreaterThan(0);
    for (const v of vs) {
      expect(v[0]).toBeGreaterThanOrEqual(-1e-9);
      expect(v[0]).toBeLessThanOrEqual(b.length + 1e-9);
      expect(v[1]).toBeGreaterThanOrEqual(-1e-9);
      expect(v[1]).toBeLessThanOrEqual(b.width + 1e-9);
      expect(v[2]).toBeGreaterThanOrEqual(-1e-9);
      expect(v[2]).toBeLessThanOrEqual(b.thickness + 1e-9);
    }
  });
});

describe('rectTenonFaults (apron tenons spec §3.4)', () => {
  const hole: HoleRow = { id: 'h', face: 'thickness', from: 'max', diameter: 0.25, depth: 0.25, along: 'length', alongFrom: 'max', station: 0.5, count: 1, pitch: 1, acrossFrom: 'min', inset: 1.5 };

  it('a fault-free tenon: none; a tenon on each end of a long part: none', () => {
    expect(rectTenonFaults(tenoned([centred('max')]), centred('max'))).toEqual([]);
    const both = tenoned([centred('min'), centred('max')]);
    expect(both.rectTenons!.map((t) => rectTenonFaults(both, t))).toEqual([[], []]);
  });

  it('size: an inset past the section, a size or inset not positive, a non-finite number', () => {
    const b = bar();
    expect(rectTenonFaults(b, centred('max', { widthInset: 1, width: 2.25 }))).toEqual(['size']);
    expect(rectTenonFaults(b, centred('max', { thicknessInset: 0.5, thickness: 0.3 }))).toEqual(['size']);
    expect(rectTenonFaults(b, centred('max', { width: 0 }))).toEqual(['size']);
    expect(rectTenonFaults(b, centred('max', { thicknessInset: 0 }))).toEqual(['size']);
    expect(rectTenonFaults(b, centred('max', { widthInset: NaN }))).toEqual(['size']);
    // A zero shoulder across the THICKNESS faults on either side; a plain tenon may be flush across the WIDTH, on one side or both (stub frames spec ST0, fu 1226 (b)).
    for (const o of [{ widthInset: 1, width: 2 }, { widthInset: 0, width: 2 }, { widthInset: 0, width: 3 }]) expect(rectTenonFaults(b, centred('max', o))).toEqual([]);
    expect(rectTenonFaults(b, centred('max', { widthInset: 1, width: 2.01 }))).toEqual(['size']);
    const flush = { widthInset: 0, width: 2 };
    for (const o of [{ wedges: 1, wedgeDepth: 0.25, wedgeKerf: 0.0625 }, { ends: 'round' }, { pinDiameter: 0.25, pinAt: 0.5 }, { haunchFrom: 'max', haunchInset: 0, haunchLength: 0.25 }] as const) {
      expect(rectTenonFaults(b, centred('max', { ...flush, ...o }))).toContain('size');
    }
    const mitered = { ...b, angleCuts: [{ id: 'a', ...miterCut({ end: 'max', across: 'width', longSide: 'min', ratio: 0.25 }, b) }] };
    expect(rectTenonFaults(mitered, centred('max', flush))).toContain('size');
    expect(rectTenonFaults(b, centred('max', { thicknessInset: 0.25, thickness: 0.5 }))).toEqual(['size']);
    // Clear by a hair: a shoulder of 0.001 on the far side.
    expect(rectTenonFaults(b, centred('max', { widthInset: 1, width: 1.999 }))).toEqual([]);
    expect(rectTenonFaults(b, centred('max', { thicknessInset: 0.25, thickness: 0.499 }))).toEqual([]);
  });

  it('end: a bevel and a miter on the end; a round tenon, on the same end only', () => {
    const miter: AngleCut = { id: 'm', kind: 'miter', face: 'length', from: 'max', along: 'width', alongFrom: 'min', points: [[0, 0], [3, 0.5]] };
    const bevel: AngleCut = { id: 'v', kind: 'bevel', face: 'length', from: 'max', along: 'thickness', alongFrom: 'min', points: [[0, 0], [0.75, 0.25]] };
    expect(rectTenonFaults(bar({ angleCuts: [miter] }), centred('max'))).toEqual([]);
    expect(rectTenonFaults(bar({ angleCuts: [miter, bevel] }), centred('max'))).toContain('end');
    expect(rectTenonFaults(bar({ angleCuts: [bevel] }), centred('max'))).toContain('end');
    // The bevel and miter on the OTHER end: nothing.
    const atMin = [miter, bevel].map((c) => ({ ...c, from: 'min' as const }));
    expect(rectTenonFaults(bar({ angleCuts: atMin }), centred('max'))).toEqual([]);
    expect(rectTenonFaults(bar({ tenons: [{ id: 'r', end: 'max', diameter: 0.5, length: 1 }] }), centred('max'))).toEqual(['end', 'clear']);
    expect(rectTenonFaults(bar({ tenons: [{ id: 'r', end: 'min', diameter: 0.5, length: 1 }] }), centred('max'))).toEqual([]);
  });

  it('length: two shoulders crossing on a short part, and a tenon as long as the part', () => {
    const short = tenoned([centred('min', { length: 1 }), centred('max', { length: 1 })], { length: 1.5 });
    expect(rectTenonFaults(short, short.rectTenons![0]!)).toContain('length');
    expect(rectTenonFaults(short, short.rectTenons![1]!)).toContain('length');
    // Meeting exactly (1 + 1 = 2) is crossing too: no stock between the shoulders.
    const meet = tenoned([centred('min'), centred('max')], { length: 2 });
    expect(rectTenonFaults(meet, meet.rectTenons![0]!)).toContain('length');
    // Clear by a hair past the touching case.
    const just = tenoned([centred('min'), centred('max')], { length: 2.001 });
    expect(rectTenonFaults(just, just.rectTenons![0]!)).toEqual([]);
    expect(rectTenonFaults(bar({ length: 1 }), centred('max'))).toContain('length');
  });

  it('clear: a hole, a cut or a mortise in the tenon region; none just outside it', () => {
    expect(rectTenonFaults(bar({ holes: [hole] }), centred('max'))).toEqual(['clear']);
    const dado = { id: 'd', face: 'thickness' as const, from: 'max' as const, across: 'width' as const, offset: 9.25, width: 0.25, depth: 0.125, stopMin: 0, stopMax: 0 };
    expect(rectTenonFaults(bar({ cuts: [dado] }), centred('max'))).toEqual(['clear']);
    expect(rectTenonFaults(bar({ cuts: [{ ...dado, offset: 8.5 }] }), centred('max'))).toEqual([]);
    expect(rectTenonFaults(bar({ holes: [{ ...hole, station: 1.5 }] }), centred('max'))).toEqual([]);
    const mortise: Mortise = { id: 'mo', face: 'thickness', from: 'max', along: 'length', alongFrom: 'max', station: 0.5, acrossFrom: 'min', inset: 1.5, long: 0.5, short: 0.25, depth: 0.25 };
    expect(rectTenonFaults(withRectTenons({ ...bar(), mortises: [mortise] }, []), centred('max'))).toEqual(['clear']);
    expect(rectTenonFaults({ ...bar(), mortises: [{ ...mortise, station: 2 }] }, centred('max'))).toEqual([]);
  });

  it('R15 (M3 B9; inv 48): a body wholly on the stock side of the shoulder keeps its box, exactly the plain part\'s', () => {
    // A dado near the min end splits the stock into cells; the tenon is at the max end, so the cells short of it are untouched.
    const dado = { id: 'd', face: 'thickness' as const, from: 'max' as const, across: 'width' as const, offset: 2, width: 0.25, depth: 0.125, stopMin: 0, stopMax: 0 };
    const plain = bar({ cuts: [dado] });
    const b = withRectTenons(plain, [centred('max')]);
    expect(builtRectTenons(b)).toHaveLength(1);
    const kept = boardBodies(b).filter((x) => x.box !== null);
    expect(kept.length).toBeGreaterThan(0);
    const plainBoxed = boardBodies(plain).filter((x) => x.box !== null);
    for (const k of kept) expect(plainBoxed).toContainEqual(k);
  });

  it('a faulted tenon builds nothing: the part\'s bodies are the plain part\'s', () => {
    const plain = bar({ holes: [hole] });
    const b = withRectTenons(plain, [centred('max')]);
    expect(builtRectTenons(b)).toEqual([]);
    expect(partGeometry(b).bodies).toBe(partGeometry(plain).bodies);
    expect(boardBodies(b)).toEqual(boardBodies(plain));
    // And the same part without the hole builds it (the fixture is not faulted for some other reason).
    expect(builtRectTenons(withRectTenons(bar(), [centred('max')]))).toHaveLength(1);
  });
});

describe('rect tenons: the checks read the real bodies (apron tenons spec §3.2)', () => {
  it('realBodied: a part with a BUILT rect tenon is; a faulted one and a plain one are not', () => {
    expect(realBodied(bar())).toBe(false);
    expect(realBodied(tenoned([centred('max')]))).toBe(true);
    expect(realBodied(tenoned([centred('max', { width: 4 })]))).toBe(false);
  });
});

describe('rect tenons: one judging basis (the stored part\'s features, never a joint\'s view curves)', () => {
  const t = centred('max');
  const cases: [string, Partial<Board>][] = [
    ['a round tenon on the other end', { tenons: [{ id: 'r', end: 'min', diameter: 0.5, length: 1 }] }],
    ['a dovetail on the other end', { dovetails: [{ id: 'dv', dim: 'length', end: 'min', role: 'tails', count: 2, slope: 8, pin: 0.25, depth: 0.75 }] }],
  ];
  for (const [name, over] of cases) {
    it(`${name}: the same tenons build in the bodies' basis (the geometry view) and in realBodied's (the stored part)`, () => {
      const b = withRectTenons(bar(over), [t]);
      const view = geometryBoard(b);
      expect(view).not.toBe(b);   // the other end's joint built: the view carries its view curves
      expect(builtRectTenons(b)).toEqual([t]);
      // ONE basis, ONE memo entry: the stored part and its geometry view get the same frozen list.
      expect(builtRectTenons(view)).toBe(builtRectTenons(b));
      expect(realBodied(b)).toBe(true);
      expect(boardBodies(b).some((body) => body.faces.some((f) => f.rtenon === t.id))).toBe(true);
    });
  }
});

describe('onRectTenonSurface (controller ruling R2, Task 4)', () => {
  // A 20 × 4 × 0.75 bar, a 2.5 × 0.25 × 1 tenon at the min end: width 0.75 … 3.25, thickness 0.25 … 0.5, length 0 … 1.
  const t: RectTenon = { id: 't', end: 'min', length: 1, width: 2.5, widthFrom: 'min', widthInset: 0.75, thickness: 0.25, thicknessFrom: 'min', thicknessInset: 0.25 };
  const b = createBoard({ length: 20, width: 4, thickness: 0.75, rectTenons: [t] });
  const on = (p: V3) => onRectTenonSurface(b, t, p, 1e-9);
  it('holds on its sides, its shoulder outline and its tip outline', () => {
    expect(on([0.5, 0.75, 0.3])).toBe(true);     // the width-min side
    expect(on([1, 3.25, 0.5])).toBe(true);       // a shoulder corner
    expect(on([0, 2, 0.25])).toBe(true);         // the tip's outline
  });
  it('fails inside the section, past the shoulder, and on a side plane\'s extension outside the section', () => {
    expect(on([0.5, 2, 0.375])).toBe(false);     // inside the tenon
    expect(on([1.5, 0.75, 0.3])).toBe(false);    // on the stock's side of the shoulder
    expect(on([0.5, 0.75, 0.1])).toBe(false);    // the width-min plane, below the section
    expect(on([1, 0, 0])).toBe(false);           // the stock's corner at the shoulder
  });
});

describe('tenonOffset / tenonPlace (hand tenons, fu 712)', () => {
  it('round-trips exactly for 0, +-1/8, 3/32, both flags', () => {
    for (const off of [0, 1 / 8, -1 / 8, 3 / 32]) {
      const p = tenonPlace(0.25, off, 0.75);
      expect(tenonOffset(0.25, p.from, p.inset, 0.75)).toBe(off);
    }
  });
  it('flush is exactly 0, whatever the rounding: the loader drops a negative inset (fu 1226 (b))', () => {
    for (let w = 20; w < 120; w += 1) for (let s = 7; s < w; s += 1) {
      const [dim, size] = [w / 25.4, s / 25.4];
      for (const at of [(w - s) / 2 / 25.4, w / 2 / 25.4 - s / 2 / 25.4]) expect(tenonPlace(size, at, dim)).toEqual({ from: 'max', inset: 0 });
    }
  });
  it('centred is min-side with equal shoulders', () => expect(tenonPlace(0.25, 0, 0.75)).toEqual({ from: 'min', inset: 0.25 }));
  it('mirrors by flag flip: flipping from negates the offset', () =>
    expect(tenonOffset(0.25, 'max', 0.125, 0.75)).toBe(-tenonOffset(0.25, 'min', 0.125, 0.75)));
  it('a positive offset is max-side and its inset is the shrinking shoulder', () =>
    expect(tenonPlace(0.25, 1 / 8, 0.75)).toEqual({ from: 'max', inset: 0.125 }));
});

describe('rectTenonClearHits / addedRectTenonFaults (hand tenons, fu 712)', () => {
  const hole: HoleRow = { id: 'h', face: 'thickness', from: 'max', diameter: 0.25, depth: 0.25, along: 'length', alongFrom: 'max', station: 0.5, count: 1, pitch: 1, acrossFrom: 'min', inset: 1.5 };
  const arch = { id: 'c', through: 'thickness' as const, uFrom: 'min' as const, vFrom: 'min' as const, start: [9.25, 0] as [number, number],
    segments: [{ type: 'line' as const, to: [10, 0] as [number, number] }, { type: 'line' as const, to: [10, 0.5] as [number, number] }, { type: 'line' as const, to: [9.25, 0] as [number, number] }] };
  const t = centred('max');
  it('hits are empty iff clear is not a fault, and name what met', () => {
    expect(rectTenonClearHits(bar(), t)).toEqual([]);
    expect(rectTenonClearHits(bar({ holes: [hole] }), t)).toEqual(['hole']);
    expect(rectTenonFaults(bar({ holes: [hole] }), t)).toContain('clear');
    const withRound = bar({ tenons: [{ id: 'r', end: 'max', diameter: 0.5, length: 1 }] });
    expect(rectTenonClearHits(withRound, t)).toContain('tenon');
  });
  it('a tenon already meeting a hole, edited to also meet a curve, ADDS clear|curve', () => {
    const before = tenoned([t], { holes: [hole] });
    const after = tenoned([t], { holes: [hole], curves: [arch] });
    expect(rectTenonClearHits(after, t)).toContain('curve');
    expect(addedRectTenonFaults(before, after, 'max')).toEqual(['clear|curve']);
  });
  it('an edit keeping the same hit adds nothing', () => {
    expect(addedRectTenonFaults(tenoned([t], { holes: [hole] }), tenoned([t], { holes: [hole] }), 'max')).toEqual([]);
  });
  it('a tenon absent before adds all its faults; absent after adds none', () => {
    const bad = { ...t, width: 99 };
    expect(addedRectTenonFaults(bar(), tenoned([bad]), 'max')).toContain('size');
    expect(addedRectTenonFaults(tenoned([t]), bar(), 'max')).toEqual([]);
  });
});

describe('wedge kerf fields (through-tenons spec §4.2, schema 38)', () => {
  const w: RectTenon = { ...lo, wedges: 2, wedgeDepth: 0.5, wedgeKerf: 0.125 };
  it('the old string is unchanged for a field-free entry; each wedge key is appended by name only when present', () => {
    expect(rectTenonValues(lo)).toBe('min|1|2|min|0.25|0.25|max|0.5');
    expect(rectTenonValues(hi)).toBe('max|1.25|1.5|max|0.125|0.25|min|0.25');
    expect(rectTenonValues(w)).toBe('min|1|2|min|0.25|0.25|max|0.5|wedges=2|wedgeDepth=0.5|wedgeKerf=0.125');
  });
  it('sameRectTenon tells apart every wedge field', () => {
    expect(sameRectTenon(lo, w)).toBe(false);
    expect(sameRectTenon(w, { ...w, id: 'z' } as Omit<RectTenon, 'id'>)).toBe(true);
    for (const patch of [{ wedges: 3 }, { wedgeDepth: 0.75 }, { wedgeKerf: 0.0625 }]) expect(sameRectTenon(w, { ...w, ...patch } as RectTenon), JSON.stringify(patch)).toBe(false);
    expect(Object.keys(RECT_TENON_FIELDS)).toEqual(expect.arrayContaining(['wedges', 'wedgeDepth', 'wedgeKerf', 'haunchFrom', 'haunchInset', 'haunchLength', 'pinDiameter', 'pinAt', 'pinOffset']));
  });
  it('mirrors keep the wedge fields unchanged along every dimension; lower is the exact inverse', () => {
    for (const d of DIMS) {
      const m = mirrorRectTenons([w], d);
      expect(m[0]!.wedges, d).toBe(2);
      expect(m[0]!.wedgeDepth, d).toBe(0.5);
      expect(m[0]!.wedgeKerf, d).toBe(0.125);
      expect(mirrorRectTenons(m, d), d).toEqual([w]);
      expect(lowerRectTenons([w], { rectTenons: m }, d).rectTenons, d).toEqual([w]);
    }
  });
  it('a Shape whose users differ only in wedges is not the same shared set', () => {
    const a = createBoard({ name: 'A', rectTenons: [lo] });
    expect(sameShared(a, { ...a, rectTenons: [w] })).toBe(false);
    expect(sameShared(a, { ...a, rectTenons: [{ ...lo }] })).toBe(true);
  });
});

describe('rect tenons: wedge kerfs (through-tenons spec §4.2, §7.1)', () => {
  const part = () => createBoard({ id: 'a', name: 'Apron', length: 20, width: 5, thickness: 1 });
  const base: RectTenon = { id: 'w', end: 'max', length: 2, width: 3, widthFrom: 'min', widthInset: 1, thickness: 0.5, thicknessFrom: 'min', thicknessInset: 0.25 };
  const wedged: RectTenon = { ...base, wedges: 2, wedgeDepth: 1.5, wedgeKerf: 0.0625 };
  const faults = (t: RectTenon) => rectTenonFaults({ ...part(), rectTenons: [t] }, t);

  it('a good 2-kerf tenon has no fault, and a kerf-free one none either', () => {
    expect(faults(wedged)).toEqual([]);
    expect(faults(base)).toEqual([]);
  });
  it('wedgeDepth at or past length faults, equal included', () => {
    expect(faults({ ...wedged, wedgeDepth: 2 })).toEqual(['wedges']);
    expect(faults({ ...wedged, wedgeDepth: 2.5 })).toEqual(['wedges']);
    expect(faults({ ...wedged, wedgeDepth: 1.999 })).toEqual([]);
  });
  it('n kerfs filling the width, a kerf not positive and a count of 4 fault', () => {
    expect(faults({ ...wedged, wedgeKerf: 1.5 })).toEqual(['wedges']);           // slabs 0 wide
    expect(faults({ ...wedged, wedgeKerf: 3 })).toEqual(['wedges']);
    expect(faults({ ...wedged, wedgeKerf: 0 })).toEqual(['wedges']);
    expect(faults({ ...wedged, wedgeKerf: -1 })).toEqual(['wedges']);
    expect(faults({ ...wedged, wedges: 4 as 3 })).toEqual(['wedges']);
    expect(faults({ ...wedged, wedgeDepth: undefined })).toEqual(['wedges']);
  });
  it('wedges is judged after length and before clear, and faultOfKey reads it', () => {
    const t = { ...wedged, length: 1, wedgeDepth: 1 };
    expect(faults(t)).toEqual(['wedges']);
    expect(faultOfKey('wedges')).toBe('wedges');
  });
  it('a faulted wedge builds nothing', () => {
    const b = { ...part(), rectTenons: [{ ...wedged, wedgeDepth: 2 }] };
    expect(builtRectTenons(b)).toEqual([]);
  });
  it('kerfSlabs: width 3, 2 kerfs of 1/16", centred at 1 and 2 from the tenon\'s min face', () => {
    const s = kerfSlabs(part(), wedged);
    expect(s).toHaveLength(3);
    const w0 = 1;
    expect(s[0]![0]).toBeCloseTo(w0, 12);
    expect(s[0]![1]).toBeCloseTo(w0 + 1 - 0.03125, 12);
    expect(s[1]![0]).toBeCloseTo(w0 + 1 + 0.03125, 12);
    expect(s[1]![1]).toBeCloseTo(w0 + 2 - 0.03125, 12);
    expect(s[2]![0]).toBeCloseTo(w0 + 2 + 0.03125, 12);
    expect(s[2]![1]).toBeCloseTo(w0 + 3, 12);
    expect(kerfSlabs(part(), base)).toEqual([]);
  });
  it('kerfSlabs follows a max-sided tenon: stations measured from the tenon\'s own min face', () => {
    const t = { ...wedged, widthFrom: 'max' as const, widthInset: 0.5, wedges: 1 as const };
    const s = kerfSlabs(part(), t);                                      // section [1.5, 4.5], centre 3
    expect(s[0]![1]).toBeCloseTo(3 - 0.03125, 12);
    expect(s[1]![0]).toBeCloseTo(3 + 0.03125, 12);
  });
  it('wedged bodies: root piece plus slabs, convex, none crossing a kerf, volume exact', () => {
    const b = { ...part(), rectTenons: [wedged] };
    const plain = { ...part(), rectTenons: [base] };
    const bodies = boardBodies(b);
    const plainBodies = boardBodies(plain);
    expect(bodies).toHaveLength(plainBodies.length + 3);                   // the tenon's one piece becomes root + 3 slabs
    const vol = (xs: readonly Body[]) => xs.reduce((a, x) => a + bodyVolume(x), 0);
    expect(vol(plainBodies) - vol(bodies)).toBeCloseTo(2 * 0.0625 * 0.5 * 1.5, 9);
    const slabs = kerfSlabs(b, wedged);
    for (const body of bodies) {
      for (const f of body.faces) {
        for (const v of body.faces.flatMap((g) => g.verts)) expect(f.n[0] * v[0] + f.n[1] * v[1] + f.n[2] * v[2] - (f.n[0] * f.verts[0]![0] + f.n[1] * f.verts[0]![1] + f.n[2] * f.verts[0]![2])).toBeLessThanOrEqual(1e-9);
      }
      const vs = bodyVerts(body);
      const tip = vs.filter((v) => v[0] > 18.5 + 1e-9);                    // past the kerf bottom
      if (tip.length === 0) continue;
      const ys = tip.map((v) => v[1]);
      const inSlab = slabs.some(([lo2, hi2]) => Math.min(...ys) >= lo2 - 1e-9 && Math.max(...ys) <= hi2 + 1e-9);
      expect(inSlab).toBe(true);
    }
  });
  it('a kerf-free tenon\'s bodies keep their object identity run to run', () => {
    const b = { ...part(), rectTenons: [base] };
    expect(partGeometry(b).bodies).toBe(partGeometry({ ...b }).bodies);
  });
  it('a mitred tip: every slab\'s root face lies on the tip plane moved wedgeDepth back', () => {
    const miter: AngleCut = { id: 'c', kind: 'miter', face: 'length', from: 'max', along: 'width', alongFrom: 'min', points: [[0, 0], [5, 1]] } as AngleCut;
    const b = { ...part(), angleCuts: [miter], rectTenons: [wedged] };
    expect(builtRectTenons(b)).toHaveLength(1);
    const tip = keptHalfSpace(b, miter)!;
    const bottom = { n: tip.n, d: tip.d - Math.abs(tip.n[0]) * 1.5 };
    const on = (v: readonly number[]) => Math.abs(bottom.n[0] * v[0]! + bottom.n[1] * v[1]! + bottom.n[2] * v[2]! + bottom.d) < 1e-9;
    const rootFaced = boardBodies(b).filter((body) => body.faces.some((f) => f.verts.every(on)));
    expect(rootFaced).toHaveLength(4);                                   // the root piece's tip side and each slab's root face
  });
});

describe('haunch fields (through-tenons spec §4.3, schema 38)', () => {
  const h: RectTenon = { ...lo, haunchFrom: 'max', haunchInset: 0, haunchLength: 0.25 };
  it('the old string is unchanged for a haunch-free entry; each haunch key is appended by name, a zero inset included', () => {
    expect(rectTenonValues(lo)).toBe('min|1|2|min|0.25|0.25|max|0.5');
    expect(rectTenonValues(h)).toBe('min|1|2|min|0.25|0.25|max|0.5|haunchFrom=max|haunchInset=0|haunchLength=0.25');
    expect(rectTenonValues({ ...h, wedges: 1, wedgeDepth: 0.5, wedgeKerf: 0.125 })).toBe('min|1|2|min|0.25|0.25|max|0.5|wedges=1|wedgeDepth=0.5|wedgeKerf=0.125|haunchFrom=max|haunchInset=0|haunchLength=0.25');
  });
  it('sameRectTenon tells apart every haunch field; hasHaunch reads the group', () => {
    expect(sameRectTenon(lo, h)).toBe(false);
    for (const patch of [{ haunchFrom: 'min' }, { haunchInset: 0.125 }, { haunchLength: 0.5 }]) expect(sameRectTenon(h, { ...h, ...patch } as RectTenon), JSON.stringify(patch)).toBe(false);
    expect(hasHaunch(lo)).toBe(false);
    expect(hasHaunch(h)).toBe(true);
  });
  it('mirroring along the width flips haunchFrom and keeps the inset and length; the others keep all three; lower is the exact inverse', () => {
    for (const d of DIMS) {
      const m = mirrorRectTenons([h], d)[0]!;
      expect(m.haunchFrom, d).toBe(d === 'width' ? 'min' : 'max');
      expect(m.haunchInset, d).toBe(0);
      expect(m.haunchLength, d).toBe(0.25);
      expect(mirrorRectTenons(mirrorRectTenons([h], d), d), d).toEqual([h]);
      expect(lowerRectTenons([h], { rectTenons: mirrorRectTenons([h], d) }, d).rectTenons, d).toEqual([h]);
    }
  });
});

describe('rect tenons: the haunch (through-tenons spec §4.3, §7.1, §7.2)', () => {
  const part = () => createBoard({ id: 'a', name: 'Apron', length: 20, width: 5, thickness: 1 });
  const base: RectTenon = { id: 'h', end: 'max', length: 2, width: 3, widthFrom: 'min', widthInset: 1, thickness: 0.5, thicknessFrom: 'min', thicknessInset: 0.25 };
  const haunched: RectTenon = { ...base, haunchFrom: 'min', haunchInset: 0, haunchLength: 0.5 };
  const faults = (t: RectTenon, over: Partial<Board> = {}) => rectTenonFaults({ ...part(), ...over, rectTenons: [t] }, t);
  const vol = (xs: readonly Body[]) => xs.reduce((a, x) => a + bodyVolume(x), 0);
  const key = (v: readonly number[]) => v.map((x) => x.toFixed(9)).join(',');

  it('a to-the-edge haunch on a tenon with both shoulders positive is fault-free; the tenon\'s own zero shoulder still faults size', () => {
    expect(faults(haunched)).toEqual([]);
    expect(faults({ ...haunched, haunchFrom: 'max' as const, widthInset: 0, width: 4 })).toEqual(['size']);
    expect(faults({ ...haunched, widthFrom: 'max' as const, haunchFrom: 'max' as const })).toEqual([]);
  });
  it('haunchLength at or past length faults, equal included', () => {
    expect(faults({ ...haunched, haunchLength: 2 })).toEqual(['haunch']);
    expect(faults({ ...haunched, haunchLength: 2.5 })).toEqual(['haunch']);
    expect(faults({ ...haunched, haunchLength: 1.999 })).toEqual([]);
  });
  it('a haunch with no width left faults, on either side', () => {
    expect(faults({ ...haunched, haunchInset: 1 })).toEqual(['haunch']);          // shoulder 1, inset 1
    expect(faults({ ...haunched, haunchInset: 1.5 })).toEqual(['haunch']);
    expect(faults({ ...haunched, haunchInset: 0.999 })).toEqual([]);
    const mx = { ...haunched, haunchFrom: 'max' as const };                        // far shoulder 1
    expect(faults({ ...mx, haunchInset: 1 })).toEqual(['haunch']);
    expect(faults({ ...mx, haunchInset: 0.5 })).toEqual([]);
  });
  it('a partial, negative or non-finite group faults', () => {
    expect(faults({ ...haunched, haunchLength: undefined })).toEqual(['haunch']);
    expect(faults({ ...haunched, haunchFrom: undefined })).toEqual(['haunch']);
    expect(faults({ ...haunched, haunchInset: -0.1 })).toEqual(['haunch']);
    expect(faults({ ...haunched, haunchLength: 0 })).toEqual(['haunch']);
    expect(faults({ ...haunched, haunchLength: NaN })).toEqual(['haunch']);
    expect(faults({ ...haunched, haunchFrom: 'up' as 'min' })).toEqual(['haunch']);
  });
  it('a haunch end outside the stock (an end miter running out past the end at the strip) faults; a short haunch there does not', () => {
    const miter = { id: 'c', kind: 'miter', face: 'length', from: 'max', along: 'width', alongFrom: 'min', points: [[0, 2], [2, 0]] } as AngleCut;
    // The 45 degree tip plane is at x = 18 at width 0 and 23 at width 5 (past the end); the shoulder stays inside, the strip's end does not.
    const t = { ...base, length: 4, haunchFrom: 'max' as const, haunchInset: 0, haunchLength: 3.5 };
    expect(faults(t, { angleCuts: [miter] })).toEqual(['haunch']);
    expect(faults({ ...t, haunchLength: 1 }, { angleCuts: [miter] })).toEqual([]);
    // the same at the min end: the tip plane runs out past x = 0
    const lowMiter = { ...miter, from: 'min' } as AngleCut;
    const lowT = { ...t, end: 'min' as const };
    expect(faults(lowT, { angleCuts: [lowMiter] })).toEqual(['haunch']);
    expect(faults({ ...lowT, haunchLength: 1 }, { angleCuts: [lowMiter] })).toEqual([]);
  });
  it('haunch is judged after wedges and before clear; faultOfKey reads it', () => {
    const t = { ...haunched, haunchLength: 2, wedges: 1 as const, wedgeDepth: 2, wedgeKerf: 0.0625 };
    expect(faults(t)).toEqual(['wedges', 'haunch']);
    expect(faultOfKey('haunch')).toBe('haunch');
    const hole: HoleRow = { id: 'x', face: 'thickness', from: 'max', diameter: 0.25, depth: 0.75, along: 'length', alongFrom: 'max', station: 1.75, count: 1, pitch: 1, acrossFrom: 'min', inset: 0.5 };
    expect(faults({ ...haunched, haunchLength: 2 }, { holes: [hole] })).toEqual(expect.arrayContaining(['haunch']));
  });
  it('clear: a hole in the haunch strip\'s region faults clear (the full-width slab covers it)', () => {
    const hole: HoleRow = { id: 'x', face: 'thickness', from: 'max', diameter: 0.25, depth: 0.75, along: 'length', alongFrom: 'max', station: 1.75, count: 1, pitch: 1, acrossFrom: 'min', inset: 0.5 };
    expect(faults(haunched, { holes: [hole] })).toEqual(['clear']);
    expect(faults({ ...haunched, haunchLength: 0.25 }, { holes: [{ ...hole, station: 0.5 }] })).toEqual(['clear']);   // a hole elsewhere in the slab: the same fault
  });
  it('a faulted haunch builds nothing', () => {
    expect(builtRectTenons({ ...part(), rectTenons: [{ ...haunched, haunchLength: 2 }] })).toEqual([]);
  });
  it('haunchHalfSpaces: six planes, null without a haunch, the strip box exactly', () => {
    expect(haunchHalfSpaces(part(), base)).toBeNull();
    const hs = haunchHalfSpaces(part(), haunched)!;
    expect(hs).toHaveLength(6);
    const inside = (p: V3, eps = 1e-9) => hs.every((q) => q.n[0] * p[0] + q.n[1] * p[1] + q.n[2] * p[2] + q.d >= -eps);
    expect(inside([18.25, 0.5, 0.5])).toBe(true);
    expect(inside([17.9, 0.5, 0.5])).toBe(false);           // stock side of the shoulder (18)
    expect(inside([18.6, 0.5, 0.5])).toBe(false);          // past the haunch end (18.5)
    expect(inside([18.2, 1.1, 0.5])).toBe(false);           // inside the tenon's width, not the strip
    expect(inside([18.2, 0.5, 0.1])).toBe(false);           // outside the tenon's thickness
    expect(inside([18.2, -0.1, 0.5])).toBe(false);          // outside the part
    const mx = haunchHalfSpaces(part(), { ...haunched, widthFrom: 'max', haunchFrom: 'max', haunchInset: 0.25 })!;
    const inMx = (p: V3) => mx.every((q) => q.n[0] * p[0] + q.n[1] * p[1] + q.n[2] * p[2] + q.d >= -1e-9);
    expect(inMx([18.2, 4.5, 0.5])).toBe(true);
    expect(inMx([18.2, 4.8, 0.5])).toBe(false);             // 1/4 short of the edge at 5
  });
  it('bodies: the haunch-free twin\'s bodies plus ONE strip, convex, volume exact', () => {
    const b = { ...part(), rectTenons: [haunched] };
    const twin = boardBodies({ ...part(), rectTenons: [base] });
    const bodies = boardBodies(b);
    expect(bodies).toHaveLength(twin.length + 1);
    const verts = (xs: readonly Body[]) => new Set(xs.flatMap((x) => bodyVerts(x).map(key)));
    for (const v of verts(twin)) expect(verts(bodies.slice(0, twin.length)).has(v)).toBe(true);
    expect(vol(bodies) - vol(twin)).toBeCloseTo(1 * 0.5 * 0.5, 9);
    const strip = bodies[bodies.length - 1]!;
    const sv = bodyVerts(strip);
    expect(Math.min(...sv.map((v) => v[1]))).toBeCloseTo(0, 12);
    expect(Math.max(...sv.map((v) => v[1]))).toBeCloseTo(1, 12);
    expect(Math.min(...sv.map((v) => v[0]))).toBeCloseTo(18, 12);
    expect(Math.max(...sv.map((v) => v[0]))).toBeCloseTo(18.5, 12);
    for (const body of bodies) for (const f of body.faces) for (const v of bodyVerts(body)) {
      expect(f.n[0] * (v[0] - f.verts[0]![0]) + f.n[1] * (v[1] - f.verts[0]![1]) + f.n[2] * (v[2] - f.verts[0]![2])).toBeLessThanOrEqual(1e-9);
    }
    // no body crosses the tenon's width face (y = 1) inside the haunch zone
    for (const body of bodies) {
      const vs = bodyVerts(body).filter((v) => v[0] > 18 + 1e-9 && v[0] < 18.5 - 1e-9);
      if (vs.length) expect(vs.every((v) => v[1] <= 1 + 1e-9) || vs.every((v) => v[1] >= 1 - 1e-9)).toBe(true);
    }
  });
  it('a haunch-free tenon\'s bodies are unchanged: same objects run to run', () => {
    const b = { ...part(), rectTenons: [base] };
    expect(partGeometry(b).bodies).toBe(partGeometry({ ...b }).bodies);
  });
  it('haunched and kerfed: kerfs only in the main tenon, the strip one piece, volume exact', () => {
    const k = { ...haunched, wedges: 2 as const, wedgeDepth: 1.5, wedgeKerf: 0.0625 };
    const bodies = boardBodies({ ...part(), rectTenons: [k] });
    const kerfOnly = boardBodies({ ...part(), rectTenons: [{ ...base, wedges: 2, wedgeDepth: 1.5, wedgeKerf: 0.0625 }] });
    expect(bodies).toHaveLength(kerfOnly.length + 1);
    expect(vol(bodies) - vol(kerfOnly)).toBeCloseTo(0.25, 9);
    const strip = bodies[bodies.length - 1]!;
    expect(bodyVerts(strip).every((v) => v[1] <= 1 + 1e-9)).toBe(true);
  });
  it('a width resize keeps a to-the-edge strip\'s outer face on the part\'s face', () => {
    for (const width of [5, 6.5]) {
      const b = { ...createBoard({ id: 'a', name: 'Apron', length: 20, width, thickness: 1 }), rectTenons: [{ ...haunched, widthInset: 1 }] };
      const strip = boardBodies(b).pop()!;
      expect(Math.min(...bodyVerts(strip).map((v) => v[1]))).toBeCloseTo(0, 12);
    }
    const mx = { ...haunched, widthFrom: 'max' as const, haunchFrom: 'max' as const };
    for (const width of [5, 6.5]) {
      const strip = boardBodies({ ...createBoard({ id: 'a', name: 'Apron', length: 20, width, thickness: 1 }), rectTenons: [mx] }).pop()!;
      expect(Math.max(...bodyVerts(strip).map((v) => v[1]))).toBeCloseTo(width, 12);
    }
  });
  it('the haunch strip is wood, not the shoulder\'s waste (inv 16); the rest of the shoulder waste stays', () => {
    const waste = rectTenonWaste({ ...part(), rectTenons: [haunched] })!;
    const plain = rectTenonWaste({ ...part(), rectTenons: [base] })!;
    expect(plain([18.25, 0.5, 0.5])).toBe(true);
    expect(waste([18.25, 0.5, 0.5])).toBe(false);
    expect(waste([18.75, 0.5, 0.5])).toBe(true);     // past the haunch's end
    expect(waste([18.25, 4.5, 0.5])).toBe(true);     // the far side, no haunch
  });
});
