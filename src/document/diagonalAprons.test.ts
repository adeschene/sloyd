import { describe, expect, it } from 'vitest';
import type { Board, SloydDocument } from './types';
import { createBoard, createDocument, migrateDocument } from './document';
import { applyApronPlan, pairNamed } from './apronTenonsFixture';
import { apronFrame, apronOf, apronOverlapNotes, apronPlan, apronRefitPlan, defaultLegDepth, defaultTenonLength, defaultTenonOffset, defaultTop, type ApronOptions, type TenonApronOptions } from './aprons';
import { APRON_LOOSE_ANGLED, APRON_NOT_SQUARE, APRON_ROUND_ANGLED, apronAngleNote, apronOutOfReach, apronAtCorner, apronMortiseFaulted, apronMortiseWords, apronThroughAngled } from './apronText';
import { angleLine } from './angleText';
import { compoundLongCorner } from './angleCuts';
import { checkDesign, jointViolations } from './designCheck';
import { dowelJoints } from './dowelJoints';
import { drawbore, mortiseJointsOf } from './mortiseJoints';
import { drawborePlan } from './drawborePlan';
import { linkByRole } from './roleLinks';
import { mortisesOf, withMortises } from './mortises';
import { boardExtents } from './geometry';
import { fromWorld } from './snapPoints';
import { partAxis } from './legSockets';
import { worldBodyFaces } from './leanContacts';
import { flatDocument, worldParts } from './tree';
import { mapWorld } from './treeEdit';

// Aprons between legs not square to each other (fu 679, diagonal aprons spec). Pieces are built by the real planners.
const NO_LIMITS = { width: null, depth: null, height: null, maxParts: 1000 };
const leg = (name: string, x: number, z: number, s = 1.75, d = s) =>
  createBoard({ name, posture: 'upright', length: 28, width: s, thickness: d, position: [x - s / 2, 0, z - d / 2] });
/** A three-legged piece: A and B along the front, C behind, centred. 20.785" back makes it equilateral (30° sides). */
const tripod = (s = 1.75, depth = 20.785): SloydDocument =>
  migrateDocument({ ...createDocument('Tripod'), boards: [leg('A', -12, 0, s), leg('B', 12, 0, s), leg('C', 0, -depth, s)] });
const of = (doc: SloydDocument, name: string) => worldParts(doc).find((b) => b.name === name)!;
type Kind = 'dowels' | 'tenons' | 'haunched';
/** The panel's own values for a pair: every default through its function. */
function options(doc: SloydDocument, a: string, b: string, kind: Kind, extra: object = {}): ApronOptions | TenonApronOptions {
  const ids = pairNamed(doc, a, b);
  const s = { top: defaultTop(doc, ids), width: 3, thickness: 0.75, ...extra };
  if (kind === 'dowels') return { ...s, dowels: 2, diameter: 3 / 8, legDepth: defaultLegDepth(doc, ids, { ...s, dowels: 2, diameter: 3 / 8 }), apronDepth: 1 };
  const t = { ...s, joint: 'tenons' as const, tenon: 1 / 4, ...(kind === 'haunched' ? { haunched: true } : {}) };
  const offset = defaultTenonOffset(doc, ids, t);
  return { ...t, offset, tenonLength: defaultTenonLength(doc, ids, { ...t, offset }) };
}
function add(doc: SloydDocument, a: string, b: string, kind: Kind, extra: object = {}): SloydDocument {
  const p = apronPlan(doc, pairNamed(doc, a, b), options(doc, a, b, kind, extra));
  if (typeof p === 'string') throw new Error(p);
  return applyApronPlan(doc, p);
}
const all = (doc: SloydDocument, kind: Kind, order = ['AB', 'BC', 'CA']) => order.reduce((d, p) => add(d, p[0]!, p[1]!, kind), doc);
const checks = (doc: SloydDocument) => { const f = flatDocument(doc); return [...checkDesign(f, NO_LIMITS), ...jointViolations(f, [], [])].map((v) => v.message); };
const found = (doc: SloydDocument, name: string) => apronOf(worldParts(doc), of(doc, name), doc.bandTypes, doc);
const moved = (doc: SloydDocument, name: string, dx: number, dz: number) =>
  mapWorld(doc, (w) => w.map((b) => (b.name === name ? { ...b, position: [b.position[0] + dx, b.position[1], b.position[2] + dz] } : b)));
/** Fit again as the store writes it (`undefined` in a patch takes the field off). */
function fit(doc: SloydDocument, name: string): SloydDocument {
  const r = apronRefitPlan(doc, of(doc, name).id);
  if (typeof r === 'string') throw new Error(r);
  return mapWorld(doc, (w) => w.map((b) => {
    const a = r.aprons.find((x) => x.id === b.id);
    const l = r.legs.find((x) => x.id === b.id);
    let next: Board = a ? { ...b, ...a.patch } : b;
    if (l) { next = { ...next, holes: l.holes }; if (l.mortises) next = withMortises(next, l.mortises); }
    return next;
  }));
}
const holesIn = (doc: SloydDocument) => ['A', 'B', 'C'].map((n) => of(doc, n).holes.length + mortisesOf(of(doc, n)).length);
const sides = ['Apron', 'Apron (1)', 'Apron (2)'];

describe('a three-legged piece takes an apron on every side (G1)', () => {
  for (const kind of ['dowels', 'tenons', 'haunched'] as const) {
    for (const s of [1.5, 1.75, 2.5]) {
      for (const order of [['AB', 'BC', 'CA'], ['CA', 'BC', 'AB'], ['BC', 'AB', 'CA']]) {
        it(`${kind}, ${s}" legs, ${order.join(' ')}: every joint seats at the panel's defaults and the checks are clean`, () => {
          const doc = all(tripod(s), kind, order);
          expect(kind === 'dowels' ? dowelJoints(flatDocument(doc)).length : mortiseJointsOf(worldParts(doc)).length).toBe(6);
          for (const n of sides) {
            expect(found(doc, n)?.seated).toBe(true);
            expect(found(doc, n)!.offset).toBeCloseTo(0, 9);
          }
          expect(checks(doc)).toEqual([]);
          // Every number survives the loader, the swing and the ends' slopes among them.
          expect(worldParts(migrateDocument(JSON.parse(JSON.stringify(doc))))).toEqual(worldParts(doc));
        });
      }
    }
  }

  it('the side apron is on-edge, turned to the nearer axis with the angle its swing, its ends on the legs\' faces', () => {
    const doc = add(tripod(), 'B', 'C', 'tenons');
    const a = of(doc, 'Apron');
    expect([a.posture, a.rotation]).toEqual(['on-edge', 90]);
    expect(Math.atan(a.swing!) * 180 / Math.PI).toBeCloseTo(30, 2);
    // Along the line between the legs' axes, centred on it.
    const { p, u } = partAxis(a);
    const d = [0 - 12, -20.785];
    expect(Math.abs(u[0] * d[1]! - u[2] * d[0]!)).toBeLessThan(1e-9);
    expect((p[0] - 12) * d[1]! - p[2] * d[0]!).toBeCloseTo(0, 9);
    expect(a.angleCuts.map((c) => [c.kind, c.face, c.across!.rise.toFixed(4)])).toEqual([['miter', 'length', '0.5773'], ['miter', 'length', '0.5773']]);
  });

  it('a corner may hang past the leg\'s edge, never into the leg (A3)', () => {
    const doc = tripod(1.5);
    const f = apronFrame(of(doc, 'B'), of(doc, 'C'), { top: 28, width: 3, thickness: 0.75, offset: 0 }, doc.units);
    if (typeof f === 'string') throw new Error(f);
    const apron = createBoard({ posture: 'on-edge', rotation: f.rotation, swing: f.swing, length: f.length, width: 3, thickness: 0.75, position: f.position, angleCuts: f.angleCuts });
    const verts = worldBodyFaces(apron).flat().flatMap((x) => x.verts);
    let past = 0;
    for (const n of ['B', 'C']) {
      const l = of(doc, n);
      for (const v of verts) {
        const q = fromWorld(l, [v[0]!, v[1]!, v[2]!]);
        const inside = (['width', 'thickness'] as const).every((k) => q[k] > 1e-9 && q[k] < l[k] - 1e-9);
        expect(inside).toBe(false);
        if (Math.abs(q.thickness - (n === 'B' ? 0 : l.thickness)) < 1e-6 && (q.width < -1e-6 || q.width > l.width + 1e-6)) past += 1;
      }
    }
    expect(past).toBeGreaterThan(0);
  });

  it('says its angle, or that the legs are a hair out', () => {
    const doc = tripod();
    const p = apronPlan(doc, pairNamed(doc, 'B', 'C'), options(doc, 'B', 'C', 'dowels'));
    expect(typeof p === 'string' ? p : p.notes).toEqual([apronAngleNote(Math.atan(12 / 20.785) * 180 / Math.PI)]);
    const near = moved(tripod(), 'B', 0, 0.01);
    const q = apronPlan(near, pairNamed(near, 'A', 'B'), options(near, 'A', 'B', 'dowels'));
    expect(typeof q === 'string' ? q : q.notes).toEqual([apronAngleNote(0)]);
  });

  it('defaults read the real neighbour, 60° away, where one does; the deeper joint would meet it (A6)', () => {
    const doc = add(tripod(), 'A', 'B', 'dowels');
    const o = options(doc, 'B', 'C', 'dowels') as ApronOptions;
    expect(o.legDepth).toBe(9 / 16);
    const with1 = add(doc, 'B', 'C', 'dowels');
    const third = (legDepth: number) => { const p = apronPlan(with1, pairNamed(doc, 'C', 'A'), { ...o, legDepth }); return typeof p === 'string' ? p : p.stagger; };
    expect(third(o.legDepth)).toBe(0);
    expect(third(1)).not.toBe(0);
    // The third leg gone, nothing is assumed: the cap.
    const two = { ...tripod(2.5), boards: tripod(2.5).boards.filter((b) => b.name !== 'A') };
    expect((options(two, 'B', 'C', 'dowels') as ApronOptions).legDepth).toBe(1);
  });

  it('three legs in a row, or in an L, keep the square rule: a neighbour square to the apron', () => {
    const row = migrateDocument({ ...createDocument('Row'), boards: [leg('A', -12, 0), leg('B', 12, 0), leg('C', 36, 0)] });
    const two = { ...row, boards: row.boards.slice(0, 2) };
    for (const kind of ['dowels', 'tenons'] as const) {
      const { ...a } = options(row, 'A', 'B', kind);
      expect(a).toEqual(options(two, 'A', 'B', kind));
    }
  });

  it('defaults read the joints already in the leg when the piece is not three uprights (A6)', () => {
    for (const kind of ['dowels', 'tenons'] as const) {
      const base = tripod(2);
      const doc = { ...base, boards: [...base.boards, leg('D', 60, 0)] };
      const one = add(doc, 'B', 'C', kind);
      const o = options(one, 'C', 'A', kind);
      const o0 = options(doc, 'C', 'A', kind);
      expect('legDepth' in o && 'legDepth' in o0 ? o.legDepth < o0.legDepth : 'tenonLength' in o && 'tenonLength' in o0 && o.tenonLength < o0.tenonLength).toBe(true);
      const done = add(one, 'C', 'A', kind);
      expect(found(done, 'Apron (1)')?.seated).toBe(true);
      expect(checks(done)).toEqual([]);
    }
  });

  it('an end is one saw angle: a plain miter on the bench sheet and in the drawing key', () => {
    const doc = add(tripod(), 'B', 'C', 'dowels');
    const a = of(doc, 'Apron');
    // Its long corner is the one nearer the middle of the leg's face line: read back off the part.
    for (const c of a.angleCuts) {
      expect(angleLine(a, c, doc.units)).toBe(`Miter 30.0° across the thickness at the length ${c.from} end, long point on the thickness ${compoundLongCorner(c, a)!.through} side`);
    }
    expect(a.angleCuts.map((c) => compoundLongCorner(c, a)!.through).sort()).toEqual(['max', 'min']);
  });

  it('two tenons entering one face that would meet say so, never "taken"', () => {
    const long = (d: SloydDocument, a: string, b: string) => ({ ...options(d, a, b, 'tenons'), tenonLength: 1.25 }) as TenonApronOptions;
    const bare = tripod();
    const first = apronPlan(bare, pairNamed(bare, 'B', 'C'), long(bare, 'B', 'C'));
    if (typeof first === 'string') throw new Error(first);
    const doc = applyApronPlan(bare, first);
    const o = long(doc, 'C', 'A');
    expect(apronPlan(doc, pairNamed(doc, 'C', 'A'), o)).toBe(apronMortiseFaulted('C', apronMortiseWords('meets')));
  });

  it('thick aprons that touch behind the back leg are noted', () => {
    const o = { thickness: 1.5 };
    const doc = add(add(tripod(1.5), 'B', 'C', 'dowels', o), 'C', 'A', 'dowels', o);
    expect(apronOverlapNotes(doc, of(doc, 'Apron (1)').id).length).toBe(1);
    const thin = add(add(tripod(1.5), 'B', 'C', 'dowels'), 'C', 'A', 'dowels');
    expect(apronOverlapNotes(thin, of(thin, 'Apron (1)').id)).toEqual([]);
  });

  it('a set-back goes toward the middle of the piece, whichever way round', () => {
    for (const [a, b] of [['B', 'C'], ['C', 'B'], ['A', 'C'], ['C', 'A']] as const) {
      const doc = add(tripod(2.5), a, b, 'tenons', { setBack: 0.125 });
      const plain = add(tripod(2.5), a, b, 'tenons');
      const mid = [0, -20.785 / 3];
      const far = (d: SloydDocument) => { const { p, u } = partAxis(of(d, 'Apron')); return Math.abs((p[0] - mid[0]!) * u[2] - (p[2] - mid[1]!) * u[0]); };
      expect(far(plain) - far(doc)).toBeCloseTo(0.125, 9);
      expect(found(doc, 'Apron')!.seated).toBe(true);
      expect(Math.abs(found(doc, 'Apron')!.offset)).toBeCloseTo(0.125, 9);
      // Its tenon sits toward the outside.
      const t = found(doc, 'Apron')!;
      expect(t.joint === 'tenons' && t.tenonOffset).toBeCloseTo(1 / 8, 9);
    }
  });
});

describe('raked legs', () => {
  for (const kind of ['dowels', 'tenons'] as const) {
    it(`${kind}: a three-legged piece whose legs rake out 5° seats on every side`, () => {
      const base = tripod(2.5);
      const s = Math.tan(5 * Math.PI / 180);
      const lean = (n: string) => (n === 'C' ? { x: 0, z: -s } : { x: n === 'A' ? -s : s, z: s });
      const doc = all(migrateDocument({ ...base, boards: base.boards.map((b) => ({ ...b, lean: { ...lean(b.name), face: 'width', square: true } })) } as SloydDocument), kind, []);
      const at = { top: 26 };
      const done = [['A', 'B'], ['B', 'C'], ['C', 'A']].reduce((d, [a, b]) => add(d, a!, b!, kind, at), doc);
      for (const n of sides) expect(found(done, n)?.seated).toBe(true);
      expect(kind === 'dowels' ? dowelJoints(flatDocument(done)).length : mortiseJointsOf(worldParts(done)).length).toBe(6);
      // The feet are not levelled here, so nothing stands on the floor: everything else is clean.
      expect(checks(done).filter((m) => !m.includes('floor'))).toEqual([]);
    });
  }
});

describe('what it refuses', () => {
  it('legs at 45° meet on the corner', () => {
    const doc = migrateDocument({ ...createDocument('X'), boards: [leg('A', 0, 0), leg('B', 20, -20)] });
    const o = { top: 28, width: 3, thickness: 0.75, dowels: 2, diameter: 3 / 8, legDepth: 0.5, apronDepth: 1 };
    const p = apronPlan(doc, pairNamed(doc, 'A', 'B'), o);
    expect(typeof p).toBe('string');
    const uneven = migrateDocument({ ...createDocument('X'), boards: [leg('A', 0, 0, 1, 3), leg('B', 20, -15, 1, 3)] });
    expect(apronPlan(uneven, pairNamed(uneven, 'A', 'B'), o)).not.toBe(APRON_NOT_SQUARE);
    // The centre line leaves the entry face of a leg broad along the run.
    const broad = migrateDocument({ ...createDocument('X'), boards: [leg('A', 0, 0, 3, 1), leg('B', 20, -15, 3, 1)] });
    expect(apronPlan(broad, pairNamed(broad, 'A', 'B'), o)).toBe(apronAtCorner('A'));
  });
  it('a loose tenon and a through one, naming the angle', () => {
    const doc = tripod(2.5);
    const ids = pairNamed(doc, 'B', 'C');
    const s = { top: 28, width: 3, thickness: 0.75 };
    expect(apronPlan(doc, ids, { ...s, joint: 'loose', domino: null, material: null, ends: null })).toBe(APRON_LOOSE_ANGLED);
    const p = apronPlan(doc, ids, { ...s, joint: 'tenons', tenon: 1 / 4, tenonLength: 1, offset: 0, through: true });
    expect([apronThroughAngled('B'), apronThroughAngled('C')]).toContain(p);
  });
  it('a top above the legs, by height, not by corner', () => {
    const doc = tripod(2.5);
    const ids = pairNamed(doc, 'B', 'C');
    expect(apronPlan(doc, ids, { ...options(doc, 'B', 'C', 'dowels'), top: 28.5 } as ApronOptions)).toBe(apronOutOfReach('B'));
  });
  it('Fit: a through apron or a loose one whose leg moved across the run, naming the angle', () => {
    const two = migrateDocument({ ...createDocument('P'), boards: [leg('A', -12, 0, 2.5), leg('B', 12, 0, 2.5)] });
    const through = moved(add(two, 'A', 'B', 'tenons', { through: true }), 'B', 0, 0.25);
    expect([apronThroughAngled('A'), apronThroughAngled('B')]).toContain(apronRefitPlan(through, of(through, 'Apron').id));
    const p = apronPlan(two, pairNamed(two, 'A', 'B'), { top: 28, width: 3, thickness: 0.75, joint: 'loose', domino: null, material: null, ends: null });
    if (typeof p === 'string') throw new Error(p);
    const loose = moved(applyApronPlan(two, p), 'B', 0, 0.25);
    expect(apronRefitPlan(loose, of(loose, 'Apron').id)).toBe(APRON_LOOSE_ANGLED);
    // One swung by hand is a plain part: the loose recogniser reads only parts square to each other.
    const swung = mapWorld(applyApronPlan(two, p), (w) => w.map((b) => (b.name === 'Apron' ? { ...b, swing: 0.01 } : b)));
    expect(found(swung, 'Apron')).toBeNull();
  });
  it('two legs at one point in plan', () => {
    const doc = migrateDocument({ ...createDocument('X'), boards: [leg('A', 0, 0), leg('B', 0, 0)] });
    expect(apronPlan(doc, pairNamed(doc, 'A', 'B'), { top: 28, width: 3, thickness: 0.75, dowels: 2, diameter: 3 / 8, legDepth: 0.5, apronDepth: 1 })).toBe(APRON_NOT_SQUARE);
  });
});

describe('fitted again (G2)', () => {
  for (const kind of ['dowels', 'tenons', 'haunched'] as const) {
    it(`${kind}: a fitted one's Fit changes nothing`, () => {
      const doc = all(tripod(), kind);
      for (const n of sides) expect(worldParts(fit(doc, n))).toEqual(worldParts(doc));
    });
    it(`${kind}: the back leg moved, each side is fitted in turn and holds its own holes`, () => {
      for (const [dx, dz] of [[1, 0], [0, -0.75], [0.5, 0.5]] as const) {
        const start = all(tripod(2.5), kind);
        const before = holesIn(start);
        let doc = moved(start, 'C', dx, dz);
        expect(found(doc, 'Apron (1)')?.seated).toBe(false);
        for (const n of ['Apron (1)', 'Apron (2)']) doc = fit(doc, n);
        for (const n of sides) expect(found(doc, n)?.seated).toBe(true);
        expect(holesIn(doc)).toEqual(before);
        expect(checks(doc)).toEqual([]);
        expect(Math.abs(found(doc, 'Apron (1)')!.offset)).toBeLessThan(1e-9);
      }
    });
    it(`${kind}: a square one goes to an angle and back, with no swing left behind`, () => {
      const doc = add(migrateDocument({ ...createDocument('P'), boards: [leg('A', -12, 0, 2.5), leg('B', 12, 0, 2.5)] }), 'A', 'B', kind);
      const askew = fit(moved(doc, 'B', 0, -0.5), 'Apron');
      expect(of(askew, 'Apron').swing).toBeCloseTo(0.5 / 24, 9);
      expect(found(askew, 'Apron')!.seated).toBe(true);
      expect(found(askew, 'Apron')!.offset).toBeCloseTo(0, 9);
      const back = fit(moved(askew, 'B', 0, 0.5), 'Apron');
      expect('swing' in of(back, 'Apron')).toBe(false);
      expect(found(back, 'Apron')!.seated).toBe(true);
      expect(of(back, 'Apron').length).toBeCloseTo(of(doc, 'Apron').length, 9);
    });
  }
  it('tenons of two lengths each keep theirs, both shoulders on their legs', () => {
    for (const end of ['min', 'max'] as const) {
      const start = add(tripod(2.5), 'B', 'C', 'tenons');
      const short = mapWorld(start, (w) => w.map((b) => (b.name !== 'Apron' ? b
        : { ...b, rectTenons: b.rectTenons!.map((t) => (t.end === end ? { ...t, length: 0.75 } : t)) })));
      const doc = fit(moved(short, 'C', 0.25, 0), 'Apron');
      expect(of(doc, 'Apron').rectTenons!.map((t) => t.length).sort()).toEqual([0.75, 1.25]);
      expect(found(doc, 'Apron')!.seated).toBe(true);
      expect(checks(doc)).toEqual([]);
    }
  });
  it('a set-back is kept when one leg moves across the run', () => {
    const start = add(tripod(2.5), 'B', 'C', 'tenons', { setBack: 0.125 });
    const was = found(start, 'Apron')!.offset;
    const doc = fit(moved(start, 'C', 0.5, 0), 'Apron');
    expect(found(doc, 'Apron')!.offset).toBeCloseTo(was, 9);
  });
  it('one that runs the other way along its line (a half turn of the piece) is fitted too', () => {
    const start = all(tripod(2.5), 'tenons');
    // The whole piece turned 180° in plan: every part's turn and place, its swing kept.
    const turned = mapWorld(start, (w) => w.map((b) => {
      const e = boardExtents(b);
      return { ...b, rotation: (b.rotation + 180) as Board['rotation'], position: [0 - b.position[0] - e[0], b.position[1], -20 - b.position[2] - e[2]] };
    }));
    for (const n of sides) expect(found(turned, n)?.seated).toBe(true);
    let doc = moved(turned, 'C', 0.5, 0.5);
    for (const n of ['Apron (1)', 'Apron (2)']) doc = fit(doc, n);
    for (const n of sides) expect(found(doc, n)?.seated).toBe(true);
    expect(of(doc, 'Apron (1)').rotation).toBe(270);
    expect(checks(doc)).toEqual([]);
  });
});

describe('a run along Z between legs of unequal depth (a square apron)', () => {
  it('through tenons come out flush with each leg, seated, and Fit changes nothing', () => {
    const doc0 = migrateDocument({ ...createDocument('P'), boards: [leg('A', 0, 0, 1.75, 1.75), leg('B', 0, 20, 1.75, 2.5)] });
    const doc = add(doc0, 'A', 'B', 'tenons', { through: true });
    const a = of(doc, 'Apron');
    expect([a.position[2], a.position[2] + a.length]).toEqual([-0.875, 21.25]);
    expect(found(doc, 'Apron')!.seated).toBe(true);
    expect(worldParts(fit(doc, 'Apron'))).toEqual(worldParts(doc));
  });
});

describe('the ways a table is really built (the review before merging)', () => {
  const linked = (d: SloydDocument) => linkByRole(d, new Map(d.boards.map((b) => [b.id, 'leg'])));
  /** The tripod turned a quarter: its front runs along Z and its sides nearer X. */
  const turned = (s: number) => migrateDocument({ ...createDocument('Turned'), boards: [leg('A', 0, -12, s), leg('B', 0, 12, s), leg('C', -20.785, 0, s)] });
  const all = (start: SloydDocument, kind: Kind, order: readonly string[]) => {
    let doc = start;
    const lengths: number[] = [];
    for (const p of order) {
      const o = options(doc, p[0]!, p[1]!, kind);
      const plan = apronPlan(doc, pairNamed(doc, p[0]!, p[1]!), o);
      if (typeof plan === 'string') throw new Error(`${p}: ${plan}`);
      lengths.push('tenonLength' in o ? o.tenonLength : 'legDepth' in o ? o.legDepth : NaN, plan.apron.length);
      doc = applyApronPlan(doc, plan);
    }
    expect(worldParts(doc).filter((b) => b.name.startsWith('Apron')).map((b) => found(doc, b.name)?.seated)).toEqual([true, true, true]);
    expect(checks(doc)).toEqual([]);
    return lengths;
  };
  const orders = [['AB', 'BC', 'CA'], ['CA', 'BC', 'AB'], ['BC', 'AB', 'CA']];

  it.each(['dowels', 'tenons', 'haunched'] as const)('legs linked as one Shape take all three at the defaults, in any order (%s)', (kind) => {
    for (const s of [2, 2.5]) for (const order of orders) {
      const doc = linked(tripod(s));
      expect(new Set(doc.boards.map((b) => ('shape' in b ? b.shape : b.id))).size).toBe(1);
      all(doc, kind, order);
    }
  });

  it.each(['dowels', 'tenons', 'haunched'] as const)('sides nearer X read as sides nearer Z do (%s)', (kind) => {
    for (const s of [1.75, 2.5]) for (const order of orders) {
      const a = all(tripod(s), kind, order), b = all(turned(s), kind, order);
      a.forEach((n, i) => expect(b[i]).toBeCloseTo(n, 9));
    }
  });

  it('Fit to an angle keeps a drawbore pin, which then reads misaligned, and Fit back to square draws it again', () => {
    let doc = add(migrateDocument({ ...createDocument('P'), boards: [leg('A', -12, 0, 2.5), leg('B', 12, 0, 2.5)] }), 'A', 'B', 'tenons');
    for (const t of of(doc, 'Apron').rectTenons!) {
      const next = drawborePlan(doc, of(doc, 'Apron').id, t.id, { diameter: 0.25, at: 0.5, draw: 1 / 16, from: 'min', offset: 0 });
      if (typeof next === 'string' || next === null) throw new Error(String(next));
      doc = next;
    }
    const states = (d: SloydDocument) => {
      const w = worldParts(d);
      return mortiseJointsOf(w, d.bandTypes).map((j) => {
        const a = w[j.tenonPart]!, b = w[j.mortisePart]!;
        return drawbore(a, a.rectTenons!.find((t) => t.id === j.tenon)!, b, mortisesOf(b).find((m) => m.id === j.mortise)!)?.state;
      });
    };
    expect(states(doc)).toEqual(['drawbored', 'drawbored']);
    const angled = fit(moved(doc, 'B', 0, 0.5), 'Apron');
    expect(states(angled)).toEqual(['misaligned', 'misaligned']);
    expect(states(fit(moved(angled, 'B', 0, -0.5), 'Apron'))).toEqual(['drawbored', 'drawbored']);
  });

  it('a round-edged tenon refuses the angle, without blaming a raked leg', () => {
    const start = add(migrateDocument({ ...createDocument('R'), boards: [leg('A', -12, 0, 2.5), leg('B', 12, 0, 2.5)] }), 'A', 'B', 'tenons');
    const doc = moved(mapWorld(start, (w) => w.map((b) => (b.name === 'Apron'
      ? { ...b, rectTenons: b.rectTenons!.map((t) => ({ ...t, ends: 'round' as const })) }
      : { ...b, mortises: mortisesOf(b).map((m) => ({ ...m, ends: 'round' as const })) }))), 'B', 0, 0.5);
    expect(apronRefitPlan(doc, of(doc, 'Apron').id)).toBe(APRON_ROUND_ANGLED);
  });
});
