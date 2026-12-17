import { describe, expect, it } from 'vitest';
import { createBoard, createDocument, migrateDocument } from './document';
import type { Board, RoundTenon, Shape, SloydDocument } from './types';
import { stoolDocument, stoolLegs, stoolSeat } from './stoolFixture';
import { worldParts, flatDocument } from './tree';
import { mapWorld } from './treeEdit';
import { socketPlan, boreRow } from './legSockets';
import { kerfOffSquare, roundWedgeGrainRisks, wedgeSquareTo } from './mortiseJoints';
import { tenonAt, foldKerf } from './roundTenons';
import { toWorld } from './snapPoints';
import { boardBodies } from './bodies';
import { dot, sub } from './vec';
import { tenonJoints } from './tenonJoints';

// fu 1099 (h), spec §6, §7: `wedgeSquareTo` (the default and "square to the grain") and the grain note on the turned kerf.
const named = (doc: SloydDocument, n: string) => worldParts(doc).find((b) => b.name === n)!;
const W = { wedges: 1 as const, wedgeDepth: 1, wedgeKerf: 1 / 16 };
function fit(doc: SloydDocument): SloydDocument {
  const seat = named(doc, 'Seat');
  const p = socketPlan(doc, seat.id, 1, true);
  if (typeof p === 'string') throw new Error(p);
  const legs = new Map((p.legs ?? []).map((l) => [l.id, l.patch]));
  return mapWorld(doc, (w) => w.map((b) => (b.id === seat.id ? { ...b, holes: p.holes } : legs.has(b.id) ? { ...b, ...legs.get(b.id)! } : b)));
}
const setTenon = (doc: SloydDocument, leg: string, patch: Partial<RoundTenon>) =>
  mapWorld(doc, (w) => w.map((b) => (b.name !== leg ? b : { ...b, tenons: b.tenons!.map((t) => (t.end === 'max' ? { ...t, ...patch } : t)) })));
/** A plumb, unrotated stool (no lean: Fit seat plans only leaning legs): 1" tenons through 1" straight through-bores of the seat. */
const squareDoc = (): SloydDocument => {
  const corners: [string, number, number][] = [['Front right', 4.25, 4.25], ['Front left', -4.25, 4.25], ['Back left', -4.25, -4.25], ['Back right', 4.25, -4.25]];
  const legs = corners.map(([name, x, z]) => createBoard({ name, material: 'maple', length: 16, width: 1.5, thickness: 1.5, posture: 'upright', position: [x - 0.75, 0, z - 0.75],
    tenons: [{ id: `t-${name}`, end: 'max', diameter: 1, length: 1.5 }] }));
  const seat0 = createBoard({ id: 'seat', name: 'Seat', material: 'maple', length: 14, width: 14, thickness: 1.5, posture: 'flat', position: [-7, 14.5, -7] });
  const holes = corners.map(([name, x, z], i) => ({ ...boreRow(seat0, 'thickness', 'min', [x, 14.5, z], [0, 1, 0], 1, 'through'), id: `h${i}-${name}` }));
  return migrateDocument({ ...createDocument('Plain'), boards: [...legs, { ...seat0, holes }] });
};
const top = (doc: SloydDocument, leg: string) => tenonAt(named(doc, leg), 'max')!;
const off = (doc: SloydDocument, leg: string) => kerfOffSquare(flatDocument(doc).boards, named(doc, leg), top(doc, leg));

describe('the splayed stool (the 1099 (b) browser record)', () => {
  const doc = setTenon(fit(stoolDocument()), 'Front right', { ...W, wedgeSpread: 'width' });
  it('the plain width spread is 34.3 deg off square across the tenon (the browser\'s 33.5 is the same section\'s turn read in PLAN)', () => {
    expect(Math.abs(off(doc, 'Front right')!.off - 34.3)).toBeLessThan(0.1);
    const b = named(doc, 'Front right');
    const o = toWorld(b, { length: 0, width: 0, thickness: 0 });
    const p = toWorld(b, { length: 0, width: 1, thickness: 0 });
    expect(Math.abs(Math.atan2(p[2] - o[2], p[0] - o[0]) * 180 / Math.PI - 33.5)).toBeLessThan(0.1);
  });
  it('after wedgeSquareTo it is square', () => {
    const sq = wedgeSquareTo(flatDocument(doc).boards, named(doc, 'Front right'), top(doc, 'Front right'))!;
    expect(sq.wedgeAngle).toBeDefined();
    const fixed = setTenon(doc, 'Front right', { wedgeAngle: undefined, ...sq });
    expect(off(fixed, 'Front right')!.off).toBeLessThan(0.05);
    expect(roundWedgeGrainRisks(flatDocument(fixed).boards).size).toBe(0);
  });
  it('linked pair at 180 deg: Front right and Back left are both square after one write', () => {
    const sq = wedgeSquareTo(flatDocument(doc).boards, named(doc, 'Front right'), top(doc, 'Front right'))!;
    const fixed = setTenon(doc, 'Front right', { wedgeAngle: undefined, ...sq });
    expect(off(fixed, 'Back left')!.off).toBeLessThan(0.05);
  });
  it('off by a degree either way reads a degree (modulo 180, never the long way round)', () => {
    const sq = wedgeSquareTo(flatDocument(doc).boards, named(doc, 'Front right'), top(doc, 'Front right'))!;
    for (const d of [-1, 1]) {
      const turned = setTenon(doc, 'Front right', foldKerf('width', sq.wedgeAngle! + d));
      expect(Math.abs(off(turned, 'Front right')!.off - 1)).toBeLessThan(0.06);
    }
  });
  it('the grain note reads the turned kerf: 40 deg off the grain is quiet, 50 either side fires', () => {
    const sq = wedgeSquareTo(flatDocument(doc).boards, named(doc, 'Front right'), top(doc, 'Front right'))!;
    const risks = (d: number) => roundWedgeGrainRisks(flatDocument(setTenon(doc, 'Front right', foldKerf('width', sq.wedgeAngle! + d))).boards).size;
    expect(risks(40)).toBe(0);
    expect(risks(-40)).toBe(0);
    expect(risks(50)).toBeGreaterThan(0);
    expect(risks(-50)).toBeGreaterThan(0);
  });
  it('a leaned leg\'s width and thickness stay orthonormal to its length (the projection\'s assumption)', () => {
    const b: Board = named(doc, 'Front right');
    const d = (k: 'length' | 'width' | 'thickness') => { const o = toWorld(b, { length: 0, width: 0, thickness: 0 }); const p = toWorld(b, { length: 0, width: 0, thickness: 0, [k]: 1 }); return sub(p, o); };
    const [l, w, t] = [d('length'), d('width'), d('thickness')];
    for (const x of [dot(l, w), dot(l, t), dot(w, t)]) expect(Math.abs(x)).toBeLessThan(1e-9);
  });
});

describe('a plain square stool', () => {
  const doc = squareDoc();
  it('is seated through the solid seat', () => expect(wedgeSquareTo(flatDocument(doc).boards, named(doc, 'Front right'), top(doc, 'Front right'))).not.toBeNull());
  it('each leg gets a spread and no angle', () => {
    for (const n of ['Front right', 'Front left', 'Back left', 'Back right']) {
      const r = wedgeSquareTo(flatDocument(doc).boards, named(doc, n), top(doc, n))!;
      expect(r.wedgeAngle).toBeUndefined();
      expect(r.wedgeSpread).toBe('width');
    }
  });
  it('a seat grain turned a quarter gives the thickness', () => {
    // the leg is unrotated: width runs along x, thickness along z; one of the two seat grains makes thickness nearer
    const answers = ['length', 'width'].map((gr) => wedgeSquareTo(flatDocument(mapWorld(doc, (w) => w.map((b) => (b.name === 'Seat' ? { ...b, grain: gr as 'length' | 'width' } : b)))).boards, named(doc, 'Front right'), top(doc, 'Front right'))!);
    expect(answers.map((a) => a.wedgeSpread).sort()).toEqual(['thickness', 'width']);
  });
});

describe('null answers', () => {
  const doc = squareDoc();
  const ask = (d: SloydDocument) => wedgeSquareTo(flatDocument(d).boards, named(d, 'Front right'), top(d, 'Front right'));
  it('a sheet-good seat', () => expect(ask(mapWorld(doc, (w) => w.map((b) => (b.name === 'Seat' ? { ...b, material: 'plywood' } : b))))).toBeNull());
  it('a stopped hole (still seated: the tenon\'s tip stands in it)', () => {
    const blind = mapWorld(doc, (w) => w.map((b) => (b.name === 'Seat' ? { ...b, position: [-7, 15, -7] as [number, number, number], holes: b.holes.map((h) => ({ ...h, depth: 1 })) }
      : { ...b, tenons: b.tenons!.map((t) => ({ ...t, length: 1 })) })));
    const flat = flatDocument(blind);
    const j = tenonJoints(flat).find((x) => flat.boards[x.a]!.name === 'Front right')!;
    expect(flat.boards[j.b]!.holes.find((r) => r.id === j.row)!.depth).toBe(1);
    expect(ask(blind)).toBeNull();
  });
  it('an unseated tenon', () => {
    const away = mapWorld(doc, (w) => w.map((b) => (b.name === 'Front right' ? { ...b, position: [b.position[0] + 3, b.position[1], b.position[2]] as [number, number, number] } : b)));
    expect(ask(away)).toBeNull();
    expect(kerfOffSquare(flatDocument(away).boards, named(away, 'Front right'), top(away, 'Front right'))).toBeNull();
  });
  it('an end-grain receiver (grain along the tenon): null, though seated through', () => {
    // a post standing on end: its grain (its length) runs along the leg, bored through along its length
    const post0 = createBoard({ id: 'R', name: 'Seat', material: 'maple', posture: 'upright', length: 8, width: 4, thickness: 4, position: [-2, 14.5, -2], grain: 'length' });
    const post = { ...post0, holes: [{ ...boreRow(post0, 'length', 'min', [0, 14.5, 0], [0, 1, 0], 1, 'through'), id: 'h' }] };
    const leg = createBoard({ id: 'L', name: 'Front right', material: 'maple', posture: 'upright', length: 16, width: 1.5, thickness: 1.5, position: [-0.75, 0, -0.75],
      tenons: [{ id: 't', end: 'max', diameter: 1, length: 1.5 }] });
    const d = migrateDocument({ ...createDocument('E'), boards: [leg, post] });
    const flat = flatDocument(d);
    expect(tenonJoints(flat).length).toBe(1);
    expect(flat.boards[tenonJoints(flat)[0]!.b]!.holes[0]!.depth).toBe('through');
    expect(ask(d)).toBeNull();
  });
});

describe('the grain note reads the turned kerf (spec §7)', () => {
  const base = squareDoc();
  const seatGrain = (d: SloydDocument) => (named(d, 'Seat').grain === 'length' ? 'x' : 'z');
  // The seat's grain runs along one of x/z; the leg's width runs along x. Turn the kerf off the grain by `deg`.
  const risks = (deg: number) => {
    const d = setTenon(base, 'Front right', { ...W, ...foldKerf(seatGrain(base) === 'x' ? 'width' : 'thickness', deg) });
    return roundWedgeGrainRisks(flatDocument(d).boards).size;
  };
  it('0 deg off the grain: no note', () => expect(risks(0)).toBe(0));
  it('40 deg off: no note (sqrt 1/2 unchanged)', () => expect(risks(40)).toBe(0));
  it('50 deg off: the note fires', () => expect(risks(50)).toBeGreaterThan(0));
  it('-50 deg off: the note fires', () => expect(risks(-50)).toBeGreaterThan(0));
});

describe('the grain note reads the grain PROJECTED across the tenon (round tenons, controller ruling)', () => {
  // A seat whose grain is VERTICAL (its thickness): on the splayed stool the tenon's axis is within 45 deg of it, so the grain
  // across the tenon is only the small splay component g-perp, and an UNPROJECTED g would call a kerf along g-perp "across".
  const vertical = mapWorld(fit(stoolDocument()), (w) => w.map((b) => (b.name === 'Seat' ? { ...b, grain: 'thickness' as const } : b)));
  const doc = setTenon(vertical, 'Front right', { ...W, wedgeSpread: 'width' });
  const sq = () => wedgeSquareTo(flatDocument(doc).boards, named(doc, 'Front right'), top(doc, 'Front right'))!;
  const risks = (d: SloydDocument) => roundWedgeGrainRisks(flatDocument(d).boards).size;
  it('a kerf squared to the projected grain carries no note, though the axis is within 45 deg of the grain', () => {
    const ax = (() => { const b = named(doc, 'Front right'); const o = toWorld(b, { length: 0, width: 0, thickness: 0 }); return sub(toWorld(b, { length: 1, width: 0, thickness: 0 }), o); })();
    const seat = named(doc, 'Seat');
    const g = sub(toWorld(seat, { length: 0, width: 0, thickness: 1 }), toWorld(seat, { length: 0, width: 0, thickness: 0 }));
    expect(Math.abs(dot(ax, g))).toBeGreaterThan(Math.SQRT1_2);
    const fixed = setTenon(doc, 'Front right', { wedgeAngle: undefined, ...sq() });
    expect(off(fixed, 'Front right')!.off).toBeLessThan(0.05);
    expect(risks(fixed)).toBe(0);
  });
  it('a kerf turned 60 deg off the projected grain carries the note (either side)', () => {
    const a = sq().wedgeAngle ?? 0;
    for (const d of [60, -60]) expect(risks(setTenon(doc, 'Front right', foldKerf(sq().wedgeSpread, a + d))), String(d)).toBeGreaterThan(0);
  });
});

describe('the built kerf is square to the grain (wedgeSquareTo composed with boardBodies)', () => {
  const doc = setTenon(fit(stoolDocument()), 'Front right', { ...W, wedgeSpread: 'width' });
  it("the kerf's side-plane normal, in world, is perpendicular to the tenon axis and parallel to the projected grain", () => {
    const sq = wedgeSquareTo(flatDocument(doc).boards, named(doc, 'Front right'), top(doc, 'Front right'))!;
    const fixed = setTenon(doc, 'Front right', { wedgeAngle: undefined, ...sq });
    const b = named(fixed, 'Front right');
    const dir = (p: Board, v: { length: number; width: number; thickness: number }) => sub(toWorld(p, v), toWorld(p, { length: 0, width: 0, thickness: 0 }));
    const unit = (v: number[]) => { const n = Math.hypot(v[0]!, v[1]!, v[2]!); return [v[0]! / n, v[1]! / n, v[2]! / n] as [number, number, number]; };
    // The kerf walls among the bodies' faces: normal across the tenon, plane h = wedgeKerf / 2 from the axis (the tenon's own facets are 0.5 out).
    const h = W.wedgeKerf / 2;
    const walls = boardBodies(b).flatMap((body) => body.faces).filter((f) => {
      const p = f.verts[0]!;
      return Math.abs(f.n[0]) < 1e-9 && Math.abs(Math.abs(f.n[1] * (p[1] - b.width / 2) + f.n[2] * (p[2] - b.thickness / 2)) - h) < 1e-9;
    });
    expect(walls.length).toBeGreaterThan(0);
    const axis = dir(b, { length: 1, width: 0, thickness: 0 });
    const g = dir(named(fixed, 'Seat'), { length: 0, width: 0, thickness: 0, [named(fixed, 'Seat').grain]: 1 });
    const gp = unit(sub(g, axis.map((c) => c * dot(g, axis)) as [number, number, number]));
    for (const f of walls) {
      const n = unit(dir(b, { length: f.n[0], width: f.n[1], thickness: f.n[2] }));
      expect(Math.abs(dot(n, unit(axis)))).toBeLessThan(Math.sin(0.1 * Math.PI / 180));
      expect(Math.abs(dot(n, gp))).toBeGreaterThan(Math.cos(0.1 * Math.PI / 180));
    }
  });
});

describe('a mirrored link user (Front left = Front right mirrored, one Shape)', () => {
  const plain = fit(migrateDocument({ ...createDocument('M'), boards: [...stoolLegs(), stoolSeat()] }));
  const fr = plain.boards.find((b) => b.name === 'Front right') as Board;
  const fl = plain.boards.find((b) => b.name === 'Front left') as Board;
  const { id: _i, name: _n, position: _p, rotation: _r, ...shared } = fr;
  const linked = migrateDocument({ ...plain,
    shapes: [{ id: 'leg', ...shared } as Shape],
    boards: plain.boards.map((b) => (b === fr ? { id: fr.id, name: fr.name, position: fr.position, rotation: fr.rotation, shape: 'leg' }
      : b === fl ? { id: fl.id, name: fl.name, position: fl.position, rotation: fl.rotation, shape: 'leg', mirrored: true } : b)) as Board[] });
  const wedged = setTenon(linked, 'Front right', { ...W, wedgeSpread: 'width' });
  const sq = wedgeSquareTo(flatDocument(wedged).boards, named(wedged, 'Front right'), top(wedged, 'Front right'))!;
  const fixed = setTenon(wedged, 'Front right', { wedgeAngle: undefined, ...sq });
  it('before: both copies are 34.3 deg off; after Square on Front right BOTH are square, the mirror storing the reversed turn', () => {
    expect(Math.abs(off(wedged, 'Front right')!.off - 34.3)).toBeLessThan(0.1);
    expect(Math.abs(off(wedged, 'Front left')!.off - 34.3)).toBeLessThan(0.1);
    expect(off(fixed, 'Front right')!.off).toBeLessThan(0.05);
    expect(off(fixed, 'Front left')!.off).toBeLessThan(0.05);
    expect(top(fixed, 'Front right').wedgeAngle).toBeCloseTo(-34.3, 5);
    expect(top(fixed, 'Front left').wedgeAngle).toBeCloseTo(34.3, 5);
    // ONE shared definition holds the turn once; the mirrored user derives its reversed turn (never a second stored value).
    expect(fixed.shapes).toHaveLength(1);
    expect(fixed.shapes[0]!.tenons![0]!.wedgeAngle).toBeCloseTo(-34.3, 5);
  });
});
