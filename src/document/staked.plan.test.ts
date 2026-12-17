import { describe, expect, it } from 'vitest';
import type { Board, HoleRow, SloydDocument } from './types';
import { createBoard, createDocument, migrateDocument, flatDocument } from './document';
import { worldParts } from './tree';
import { mapWorld } from './treeEdit';
import { stoolDocument } from './stoolFixture';
import { isSocketOf, legsUnder, socketPlan } from './legSockets';
import { builtTenons, roundPinHole, tenonsOf } from './roundTenons';
import { socketPinFarWall, socketPinHole } from './socketPins';
import { roundPin, tenonJoints } from './tenonJoints';
import { roundPinPlan, roundPinView, type RoundPinSpec } from './roundPinPlan';
import { chooseFace, leanMap, slopeOf } from './lean';
import { levelPlan } from './levelEnds';
import { levelFaces } from './leanContacts';
import { toWorld } from './snapPoints';
import { socketPinFaultText } from './holeText';
import { ROUND_PIN_OBLIQUE_DRAW, ROUND_PIN_SQUARE, roundPinRefused } from './tenonText';
import { IMPERIAL } from '../units/length';

// fu 1106 (staked pins spec K1, K6; plan Task 5): the writer pins a staked joint in one step.
const world = (doc: SloydDocument) => worldParts(doc);
const seatOf = (doc: SloydDocument) => world(doc).find((b) => b.name === 'Seat')!;
function bore(doc: SloydDocument, taper?: number): SloydDocument {
  const seat = seatOf(doc);
  const p = socketPlan(doc, seat.id, 1, true, undefined, taper);
  if (typeof p === 'string') throw new Error(p);
  const legs = new Map((p.legs ?? []).map((l) => [l.id, l.patch]));
  return mapWorld(doc, (ws) => ws.map((b) => (b.id === seat.id ? { ...b, holes: p.holes } : legs.has(b.id) ? { ...b, ...legs.get(b.id)! } : b)));
}
const legNamed = (doc: SloydDocument, n: string) => world(doc).find((b) => b.name === n)!;
const rowOf = (doc: SloydDocument, leg: Board): HoleRow => seatOf(doc).holes.find((r) => isSocketOf(seatOf(doc), r, leg))!;
/** Every seated joint of `doc` whose halves both store a pin, read by the recogniser. */
const states = (doc: SloydDocument) => {
  const w = world(doc);
  return tenonJoints(flatDocument(doc)).flatMap((j) => {
    const a = w[j.a]!, b = w[j.b]!;
    const t = tenonsOf(a).find((x) => x.id === j.tenon)!, r = b.holes.find((x) => x.id === j.row)!;
    return t.pinDiameter !== undefined || r.pinDiameter !== undefined ? [{ name: a.name, p: roundPin(a, t, b, r) }] : [];
  });
};
/** The spec's depth: the target's far wall + a diameter + 1/16", on the 1/16 grid. */
const depthFor = (doc: SloydDocument, leg: Board, s: Omit<RoundPinSpec, 'depth'>) => {
  const seat = seatOf(doc);
  const row = { ...rowOf(doc, leg), pinDiameter: s.diameter, pinAt: s.at, pinAcross: s.across, pinFrom: s.from };
  return Math.ceil((socketPinFarWall(seat, row)! + s.diameter + 1 / 16) * 16) / 16;
};
const BASE = { diameter: 0.25, at: 0.75, draw: 0 } as const;
const tenonId = (doc: SloydDocument, n: string) => builtTenons(legNamed(doc, n))[0]!.id;
// Front right sits at world (+5, +5): the seat's width (world z) max edge is its near one.
const FR: Omit<RoundPinSpec, 'depth'> = { ...BASE, across: 'width', from: 'max' };

describe('the stool (two linked pairs, K6)', () => {
  const doc = bore(stoolDocument());
  const fr = legNamed(doc, 'Front right');
  const spec: RoundPinSpec = { ...FR, depth: depthFor(doc, fr, FR) };
  const next = roundPinPlan(doc, fr.id, tenonId(doc, 'Front right'), spec);

  it('pins: Front right and its linked twin read pinned; the tenon stores an oblique bore', () => {
    if (typeof next === 'string' || next === null) throw new Error(String(next));
    const s = states(next);
    expect(s.map((x) => x.name).sort()).toEqual(['Back left', 'Front right']);
    for (const x of s) expect(x.p, x.name).toEqual({ state: 'pinned' });
    const t = builtTenons(legNamed(next, 'Front right'))[0]!;
    expect(t.pinTurn !== undefined || t.pinTilt !== undefined).toBe(true);
  });

  it('the stored direction matches the world: the leg\'s pin runs along the seat\'s width', () => {
    if (typeof next === 'string' || next === null) throw new Error(String(next));
    const leg = legNamed(next, 'Front right');
    const t = builtTenons(leg)[0]!;
    const h = roundPinHole(leg, t)!;
    const hl = Math.hypot(h.bit[0], h.bit[1], h.bit[2]);
    const p = h.bit.map((x) => x / hl) as [number, number, number];
    const o = toWorld(leg, { length: 0, width: 0, thickness: 0 });
    const q = toWorld(leg, { length: p[0], width: p[1], thickness: p[2] });
    const d = [q[0] - o[0], q[1] - o[1], q[2] - o[2]];
    expect(Math.abs(d[0]!)).toBeLessThan(1e-9);
    expect(Math.abs(d[1]!)).toBeLessThan(1e-9);
    expect(Math.abs(Math.abs(d[2]!) - 1)).toBeLessThan(1e-9);
  });

  it('every row stores its own stopped depth (a symmetric seat: the same number)', () => {
    if (typeof next === 'string' || next === null) throw new Error(String(next));
    const pinned = seatOf(next).holes.filter((r) => r.pinDiameter !== undefined);
    expect(pinned).toHaveLength(2);
    for (const r of pinned) expect(r.pinDepth).toBeCloseTo(spec.depth!, 12);
  });

  it('a draw on an oblique joint refuses', () => {
    expect(roundPinPlan(doc, fr.id, tenonId(doc, 'Front right'), { ...spec, draw: 1 / 32 }))
      .toBe(roundPinRefused('Front right', ROUND_PIN_OBLIQUE_DRAW));
  });

  it('a stop short of the far wall refuses with the stop\'s words; nothing is written', () => {
    const far = socketPinFarWall(seatOf(doc), { ...rowOf(doc, fr), pinDiameter: 0.25, pinAt: 0.75, pinAcross: 'width', pinFrom: 'max' })!;
    expect(roundPinPlan(doc, fr.id, tenonId(doc, 'Front right'), { ...spec, depth: far }))
      .toBe(roundPinRefused('Seat', socketPinFaultText('stops-short')));
  });

  it('right through (no depth) meets the other sockets on that line: refused', () => {
    const r = roundPinPlan(doc, fr.id, tenonId(doc, 'Front right'), { ...FR });
    expect(typeof r).toBe('string');
  });
});

describe('depth per row on an asymmetric seat (K6)', () => {
  // The seat moved 1/2" toward +z: Front right's socket is nearer its edge than Back left's is to its own.
  const doc0 = stoolDocument();
  const moved = mapWorld(doc0, (ws) => ws.map((b) => (b.name === 'Seat' ? { ...b, position: [b.position[0], b.position[1], b.position[2] + 0.5] as [number, number, number] } : b)));
  const doc = bore(moved);
  const fr = legNamed(doc, 'Front right'), bl = legNamed(doc, 'Back left');
  const spec: RoundPinSpec = { ...FR, depth: depthFor(doc, fr, FR) };
  const next = roundPinPlan(doc, fr.id, tenonId(doc, 'Front right'), spec);

  it('each row: its own far wall + the target\'s bearing, snapped up to 1/16', () => {
    if (typeof next === 'string' || next === null) throw new Error(String(next));
    const seat = seatOf(next);
    const rf = rowOf(next, legNamed(next, 'Front right')), rb = rowOf(next, legNamed(next, 'Back left'));
    expect(rf.pinDepth).toBe(spec.depth);
    const bearing = spec.depth! - socketPinFarWall(seat, rf)!;
    const want = Math.ceil((socketPinFarWall(seat, rb)! + bearing) * 16 - 1e-9) / 16;
    expect(rb.pinDepth).toBe(want);
    expect(Math.abs(rb.pinDepth! - rf.pinDepth!)).toBeGreaterThan(0.25);
    for (const x of states(next)) expect(x.p, x.name).toEqual({ state: 'pinned' });
    expect(bl.id).toBeDefined();
  });
});

describe('a reamed staked joint (K6)', () => {
  it('pins with draw 0', () => {
    const doc = bore(stoolDocument(), 6);
    const fr = legNamed(doc, 'Front right');
    const next = roundPinPlan(doc, fr.id, tenonId(doc, 'Front right'), { ...FR, depth: depthFor(doc, fr, FR) });
    if (typeof next === 'string' || next === null) throw new Error(String(next));
    for (const x of states(next)) expect(x.p, x.name).toEqual({ state: 'pinned' });
  });
});

describe('three SEPARATE legs at 120° (the user\'s ruling)', () => {
  // Three upright 1-1/2" legs leaning 12° outward at 90°, 210° and 330° in plan, levelled, under a 16 × 16 seat.
  const s = slopeOf(12);
  const legs = [90, 210, 330].map((deg, i) => {
    const a = (deg * Math.PI) / 180;
    const x = s * Math.cos(a), z = s * Math.sin(a);
    const cx = 4 * Math.cos(a), cz = 4 * Math.sin(a);
    return level(createBoard({ id: `leg${i}`, name: `Leg ${i + 1}`, length: 16, width: 1.5, thickness: 1.5, posture: 'upright',
      position: [cx - 0.75, 0, cz - 0.75], lean: { x, z, face: chooseFace(createBoard({ posture: 'upright' }), x, z) } }));
  });
  const top = levelFaces(legs[0]!).find((f) => f.up)!.y;
  const doc0 = migrateDocument({ ...createDocument('Three'), boards: [...legs,
    createBoard({ id: 'seat', name: 'Seat', length: 16, width: 16, thickness: 1.5, posture: 'flat', position: [-8, top, -8] })] });
  const doc = bore(doc0);

  it('each leg pins from its nearer seat edge, and every joint reads pinned', () => {
    let d = doc;
    for (const leg of legsUnder(world(doc), seatOf(doc))) {
      const c = socketPinHole(seatOf(d), { ...rowOf(d, leg), pinDiameter: 0.25, pinAt: 0.75, pinAcross: 'width', pinFrom: 'min' })!;
      const pc = toWorld(seatOf(d), { length: c.centre[0], width: c.centre[1], thickness: c.centre[2] });
      // Bored along the seat dimension (length = world x, width = world z) the socket sits nearer an edge of.
      const along = Math.abs(pc[0]) > Math.abs(pc[2]) ? 'length' : 'width';
      const sideOf = (dim: 'length' | 'width') => ((dim === 'length' ? pc[0] : pc[2]) > 0 ? 'max' : 'min');
      const sp: Omit<RoundPinSpec, 'depth'> = { ...BASE, across: along, from: sideOf(along) };
      const next = roundPinPlan(d, leg.id, builtTenons(legNamed(d, leg.name))[0]!.id, { ...sp, depth: depthFor(d, legNamed(d, leg.name), sp) });
      if (typeof next === 'string' || next === null) throw new Error(`${leg.name}: ${String(next)}`);
      d = next;
    }
    const s3 = states(d);
    expect(s3).toHaveLength(3);
    for (const x of s3) expect(x.p, x.name).toEqual({ state: 'pinned' });
  });
});

describe('K1: a pin within 45° of the socket\'s axis', () => {
  it('a 45° leg pinned along its lean refuses with the words', () => {
    const T45 = slopeOf(45);
    const leg = level(createBoard({ id: 'leg', name: 'Leg', length: 16, width: 1.5, thickness: 1.5, posture: 'upright', position: [-0.75, 0, -0.75],
      lean: { x: T45, z: 0, face: chooseFace(createBoard({ posture: 'upright' }), T45, 0) } }));
    const p = leanMap(leg)!.pivot;
    const top = levelFaces(leg).find((f) => f.up)!.y;
    const doc = bore(migrateDocument({ ...createDocument('Splay'), boards: [leg,
      createBoard({ id: 'seat', name: 'Seat', length: 40, width: 40, thickness: 1.5, posture: 'flat', position: [p[0] - 20, top, p[2] - 20] })] }));
    const l = legNamed(doc, 'Leg');
    const r = roundPinPlan(doc, l.id, builtTenons(l)[0]!.id, { ...BASE, at: 1, across: 'length', from: 'min' });
    expect(r).toBe(roundPinRefused('Leg', ROUND_PIN_SQUARE));
  });
});

function level(b: Board): Board {
  const p = levelPlan(b, IMPERIAL);
  if (typeof p === 'string') throw new Error(p);
  return { ...b, length: p.length, position: p.position, angleCuts: p.angleCuts };
}

// fu 1116 (a): a typed OFF-GRID depth on a symmetric seat. Every row whose far wall is the target's stores the target's number
// exactly (before: the target kept 1/64" over the grid and its twin was snapped up to the next 1/16", so the two differed).
describe('fu 1116 (a): an off-grid typed depth on a symmetric seat', () => {
  const doc = bore(stoolDocument());
  const fr = legNamed(doc, 'Front right');
  const spec: RoundPinSpec = { ...FR, depth: depthFor(doc, fr, FR) + 1 / 64 };
  const next = roundPinPlan(doc, fr.id, tenonId(doc, 'Front right'), spec);

  it('both rows store the typed depth, byte for byte', () => {
    if (typeof next === 'string' || next === null) throw new Error(String(next));
    const pinned = seatOf(next).holes.filter((r) => r.pinDiameter !== undefined);
    expect(pinned).toHaveLength(2);
    for (const r of pinned) expect(r.pinDepth).toBe(spec.depth);
    for (const x of states(next)) expect(x.p, x.name).toEqual({ state: 'pinned' });
  });
});

// fu 1116 (b): the panel's `Pin runs → Stopped` and a side change take `stoppedLength` from the view's sides. Those stops must be
// the STORED pin's (its diameter and place), not the default pin's, or a widened pin is refused `stops-short`.
describe('fu 1116 (b): the sides\' stops follow the stored pin', () => {
  const doc = bore(stoolDocument());
  const fr = legNamed(doc, 'Front right');
  const wide = { ...FR, diameter: 5 / 16, at: 1 };
  const pinned = roundPinPlan(doc, fr.id, tenonId(doc, 'Front right'), { ...wide, depth: depthFor(doc, fr, wide) });

  it('the stored side\'s stop is the stored pin\'s, and stopping there pins', () => {
    if (typeof pinned === 'string' || pinned === null) throw new Error(String(pinned));
    // The panel's "Right through", then "Stopped": the through pin first (refused on the stool, so read the stops off the stopped one).
    const view = roundPinView(pinned, fr.id, tenonId(pinned, 'Front right'))!;
    const side = view.sides.find((s) => s.across === FR.across && s.from === FR.from)!;
    // The stored row's own far wall (its `pinAt` from its own mouth) + the stored 5/16" + 1/16", up to the 1/16 grid.
    const row = rowOf(pinned, legNamed(pinned, 'Front right'));
    expect(row.pinDiameter).toBe(5 / 16);
    expect(side.stoppedLength).toBe(Math.ceil((socketPinFarWall(seatOf(pinned), row)! + 5 / 16 + 1 / 16) * 16 - 1e-9) / 16);
    const again = roundPinPlan(pinned, fr.id, tenonId(pinned, 'Front right'), { ...view.stored!, depth: side.stoppedLength });
    expect(typeof again === 'string' ? again : 'ok').toBe('ok');
  });
});
