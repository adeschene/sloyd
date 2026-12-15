import { describe, expect, it } from 'vitest';
import type { Board, Shape, SloydDocument } from './types';
import type { Vec3 } from './frames';
import { createDocument, migrateDocument } from './document';
import { stoolLegs, stoolSeat } from './stoolFixture';
import { flatDocument } from './document';
import { worldParts } from './tree';
import { mapWorld } from './treeEdit';
import { stoolDocument } from './stoolFixture';
import { boredDiameter, boredTaper, isSocketOf, legsUnder, partAxis, socketPlan } from './legSockets';
import { boreEnds } from './legSockets';
import { builtTenons, shoulderAt } from './roundTenons';
import { holeFaults } from './holeFaults';
import { seatedIn, tenonJoints } from './tenonJoints';
import { toWorld } from './snapPoints';
import { levelPlan } from './levelEnds';
import { slopeOf } from './lean';
import { IMPERIAL } from '../units/length';
import { checkDesign } from './designCheck';
import type { DesignLimits } from './designCheck';

const NO_LIMITS: DesignLimits = { width: null, depth: null, height: null, maxParts: 100 };
import { staleSocketOf } from './legSockets';

// fu 449, tapered sockets spec §7: Bore leg sockets on a taper. The stool (four raked legs under a 1-1/2" seat).
const world = (doc: SloydDocument) => worldParts(doc);
const seatOf = (doc: SloydDocument) => world(doc).find((b) => b.name === 'Seat')!;
const legsOf = (doc: SloydDocument) => legsUnder(world(doc), seatOf(doc));
/** The plan applied as the store applies it. */
function bore(doc: SloydDocument, d: number, tenonLegs: boolean, taper?: number): SloydDocument {
  const seat = seatOf(doc);
  const p = socketPlan(doc, seat.id, d, tenonLegs, undefined, taper);
  if (typeof p === 'string') throw new Error(p);
  const legs = new Map((p.legs ?? []).map((l) => [l.id, l.patch]));
  return mapWorld(doc, (w) => w.map((b) => (b.id === seat.id ? { ...b, holes: p.holes } : legs.has(b.id) ? { ...b, ...legs.get(b.id)! } : b)));
}
const k = Math.tan((6 * Math.PI) / 360);

describe('Bore leg sockets at 1", 6° (spec §7)', () => {
  const doc0 = stoolDocument();
  const doc = bore(doc0, 1, true, 6);
  const seat = seatOf(doc);
  const legs = legsOf(doc);

  it('four sockets, each reamed 6° at 1" and entering the UNDERSIDE, its bit up the leg\'s axis, fault-free', () => {
    expect(legs).toHaveLength(4);
    expect(seat.holes).toHaveLength(4);
    for (const leg of legs) {
      const row = seat.holes.find((r) => isSocketOf(seat, r, leg))!;
      expect(row, leg.name).toBeDefined();
      expect(row.taper).toBe(6);
      expect(row.diameter).toBe(1);
      expect(row.depth).toBe('through');
      expect(row.from).toBe('min');
      const [m, f] = boreEnds(seat, row);
      expect(m[1]).toBeCloseTo(seat.position[1], 9);
      expect(f[1]).toBeGreaterThan(m[1]);
      const u = partAxis(leg).u;
      const along = [f[0] - m[0], f[1] - m[1], f[2] - m[2]];
      const n = Math.hypot(...along);
      expect(along[0]! / n).toBeCloseTo(u[0], 9); expect(along[1]! / n).toBeCloseTo(u[1], 9); expect(along[2]! / n).toBeCloseTo(u[2], 9);
      expect(holeFaults(seat, row)).toEqual([]);
    }
    expect(boredDiameter(seat, legs)).toBe(1);
    expect(boredTaper(seat, legs)).toBe(6);
  });

  it('each leg\'s top tenon is reamed 6°, its shoulder a 1/64" size on the socket\'s cone, and it SEATS', () => {
    for (const leg of legs) {
      const t = builtTenons(leg)[0]!;
      expect(t.taper, leg.name).toBe(6);
      expect(Math.abs(t.diameter * 64 - Math.round(t.diameter * 64))).toBeLessThan(1e-9);
      // The shoulder's distance below the underside, along the axis: the tenon's diameter there is within 1/128" of 1".
      const s = toWorld(leg, { length: shoulderAt(leg, t), width: leg.width / 2, thickness: leg.thickness / 2 });
      const a = (seat.position[1] - s[1]) / partAxis(leg).u[1];
      expect(a).toBeGreaterThan(0);
      expect(Math.abs(t.diameter - 2 * a * k - 1)).toBeLessThanOrEqual(1 / 128 + 1e-12);
      expect(seat.holes.some((r) => seatedIn(leg, t, seat, r)), leg.name).toBe(true);
    }
    expect(tenonJoints(flatDocument(doc))).toHaveLength(4);
  });

  it('bored again at the same taper: nothing to do', () => {
    const p = socketPlan(doc, seat.id, 1, true, undefined, 6);
    expect(typeof p === 'object' && p.holes).toBe(seat.holes);
    expect(typeof p === 'object' && (p.legs ?? [])).toEqual([]);
  });

  it('bored again straight: every socket re-bored from the top, ids kept; the tenons straight and seated', () => {
    const straight = bore(doc, 1, true);
    const s2 = seatOf(straight);
    expect(s2.holes.map((r) => r.id)).toEqual(seat.holes.map((r) => r.id));
    for (const r of s2.holes) { expect(r.taper).toBeUndefined(); expect(r.from).toBe('max'); }
    for (const leg of legsOf(straight)) expect(builtTenons(leg)[0]!.taper).toBeUndefined();
    expect(tenonJoints(flatDocument(straight))).toHaveLength(4);
    expect(boredTaper(s2, legsOf(straight))).toBeUndefined();
  });

  it('at 12.8°: re-bored in place, seated', () => {
    const steep = bore(doc, 1, true, 12.8);
    for (const r of seatOf(steep).holes) expect(r.taper).toBe(12.8);
    expect(tenonJoints(flatDocument(steep))).toHaveLength(4);
    expect(checkDesign(flatDocument(steep), NO_LIMITS)).toEqual([]);
  });

  it('the design check is clean on the reamed stool', () => expect(checkDesign(flatDocument(doc), NO_LIMITS)).toEqual([]));

  it('in metric the shoulder is a 0.5 mm size, and the joint seats and checks clean', () => {
    const m0: SloydDocument = { ...doc0, units: { ...doc0.units, display: 'metric-mm' } };
    const m = bore(m0, 25 / 25.4, true, 6);
    for (const leg of legsOf(m)) {
      const mm = builtTenons(leg)[0]!.diameter * 25.4;
      expect(Math.abs(mm * 2 - Math.round(mm * 2)), leg.name).toBeLessThan(1e-9);
      // Not merely a 1/64" size: 0.5 mm and 1/64" grids rarely agree.
      expect(Math.abs(builtTenons(leg)[0]!.diameter * 64 - Math.round(builtTenons(leg)[0]!.diameter * 64)), leg.name).toBeGreaterThan(1e-6);
    }
    expect(tenonJoints(flatDocument(m))).toHaveLength(4);
    expect(checkDesign(flatDocument(m), NO_LIMITS)).toEqual([]);
  });

  it('without a taper the rows are exactly today\'s', () => {
    const a = seatOf(bore(doc0, 1, true)).holes;
    const b = seatOf(bore(doc0, 1, true, undefined)).holes;
    expect(b.map(({ id: _i, ...r }) => r)).toEqual(a.map(({ id: _i, ...r }) => r));
  });

  it('sockets only (no tenons): the rows are reamed, no leg touched', () => {
    const only = bore(doc0, 1, false, 6);
    for (const r of seatOf(only).holes) expect(r.taper).toBe(6);
    for (const leg of legsOf(only)) expect(leg.tenons ?? []).toEqual([]);
  });
});

describe('a stale reamed socket is found and replaced in place (spec §7)', () => {
  it('a lean edit: the socket no longer follows; Bore again re-bores it from the underside, the id kept', () => {
    const doc = bore(stoolDocument(), 1, false, 6);
    const fr = legsOf(doc).find((b) => b.name === 'Front right')!;
    const old = seatOf(doc).holes.find((r) => isSocketOf(seatOf(doc), r, fr))!;
    // A new rake on Front right, re-levelled (the straight stale test's edit).
    const relevel = (b: Board): Board => { const p = levelPlan(b, IMPERIAL); if (typeof p === 'string') throw new Error(p); return { ...b, length: p.length, position: p.position, angleCuts: p.angleCuts }; };
    const leaned = mapWorld(doc, (w) => w.map((b) => (b.id === fr.id ? relevel({ ...b, lean: { ...b.lean!, z: slopeOf(10) } }) : b)));
    expect(staleSocketOf(seatOf(leaned), legsOf(leaned).find((b) => b.id === fr.id)!)?.id).toBe(old.id);
    const legNow = legsOf(leaned).find((b) => b.id === fr.id)!;
    expect(legNow).toBeDefined(); // still under the seat
    expect(isSocketOf(seatOf(leaned), seatOf(leaned).holes.find((r) => r.id === old.id)!, legNow)).toBe(false);
    const again = bore(leaned, 1, false, 6);
    const row = seatOf(again).holes.find((r) => r.id === old.id)!;
    expect(row.taper).toBe(6);
    expect(row.from).toBe('min');
    expect(isSocketOf(seatOf(again), row, legsOf(again).find((b) => b.id === fr.id)!)).toBe(true);
    expect(seatOf(again).holes).toHaveLength(4);
  });
});

describe('the taper\'s readers (spec §7)', () => {
  it('boredTaper: blank when the sockets disagree', () => {
    const doc = bore(stoolDocument(), 1, false, 6);
    const seat = seatOf(doc);
    const mixed = { ...seat, holes: seat.holes.map((r, i) => (i === 0 ? { ...r, taper: 8 } : r)) };
    expect(boredTaper(mixed, legsOf(doc))).toBeUndefined();
    expect(boredDiameter(mixed, legsOf(doc))).toBe(1);
  });
  it('a fitted leg whose tenon was retyped to another angle is fitted again (the taper is part of "changes nothing")', () => {
    const doc = bore(stoolDocument(), 1, true, 6);
    const retyped = mapWorld(doc, (w) => w.map((b) => (b.tenons ? { ...b, tenons: b.tenons.map((t) => ({ ...t, taper: 6.5 })) } : b)));
    const p = socketPlan(retyped, seatOf(retyped).id, 1, true, undefined, 6);
    expect(typeof p === 'object' && (p.legs ?? []).length).toBeGreaterThan(0);
  });
  it('a Shape mate under ANOTHER seat is fitted from that seat\'s socket, never from the shoulder\'s diameter', () => {
    // Two stools whose Front rights share one Shape (the straight test's fixture); seat 2 not yet bored.
    const legs1 = migrateDocument({ ...createDocument('L'), boards: stoolLegs() }).boards as Board[];
    const legs2 = legs1.map((b) => ({ ...b, id: `${b.id}-2`, position: [b.position[0] + 30, b.position[1], b.position[2]] as Vec3 }));
    const { id: _i, name: _n, position: _p, rotation: _r, ...shared } = legs1[0]!;
    const user = (b: Board) => ({ id: b.id, name: b.name, position: b.position, rotation: b.rotation, shape: 'leg' });
    const doc0 = migrateDocument({ ...createDocument('Two stools'), shapes: [{ id: 'leg', ...shared } as Shape],
      boards: [user(legs1[0]!), ...legs1.slice(1), user(legs2[0]!), ...legs2.slice(1), stoolSeat(), { ...stoolSeat(), name: 'Seat 2', position: [23, 16, -7] }] as Board[] });
    const doc1 = bore(doc0, 1, true, 6);
    expect(doc1.shapes[0]!.tenons?.[0]?.taper).toBe(6);
    // Seat 2 reamed at 7/8" first: the mate's fit (from ITS socket) is another shoulder, so the Shape's two users disagree.
    const seat2 = world(doc0).find((b) => b.name === 'Seat 2')!;
    const p2 = socketPlan(doc0, seat2.id, 0.875, false, undefined, 6);
    if (typeof p2 === 'string') throw new Error(p2);
    const doc2 = mapWorld(doc0, (w) => w.map((b) => (b.id === seat2.id ? { ...b, holes: p2.holes } : b)));
    expect(socketPlan(doc2, seatOf(doc2).id, 1, true, undefined, 6)).toMatch(/^Its copies stand over different legs \(.*Front right.*\) — make them match/);
  });
});
