import { describe, expect, it } from 'vitest';
import type { Board, HoleRow, RoundTenon, SloydDocument } from '../document/types';
import { createBoard, flatDocument } from '../document/document';
import { worldParts } from '../document/tree';
import { mapWorld } from '../document/treeEdit';
import { stoolDocument } from '../document/stoolFixture';
import { fittedTop, isSocketOf, socketPlan, staleSocketOf } from '../document/legSockets';
import { builtTenons, tenonsOf } from '../document/roundTenons';
import { socketPinFarWall } from '../document/socketPins';
import { roundPin, tenonJoints } from '../document/tenonJoints';
import { roundPinPlan, roundPinView, type RoundPinSpec } from '../document/roundPinPlan';
import { useStore } from './store';

/**
 * fu 1119 (seat follow spec, `docs/superpowers/specs/2026-12-18-sloyd-seat-follow-design.md`): a seat's width, thickness or
 * length edit re-bores the sockets it carried (the legs stay) and re-pins their pins, in the edit's ONE undo entry.
 * Helpers copied from `src/document/reborePins.test.ts` (fu 1118; a test file is never imported).
 */
const LEGS = ['Front right', 'Front left', 'Back left', 'Back right'];
const world = (doc: SloydDocument) => worldParts(doc);
const seatOf = (doc: SloydDocument) => world(doc).find((b) => b.name === 'Seat')!;
const legNamed = (doc: SloydDocument, n: string) => world(doc).find((b) => b.name === n)!;
const rowOf = (doc: SloydDocument, leg: Board): HoleRow => seatOf(doc).holes.find((r) => isSocketOf(seatOf(doc), r, leg))!;
const tenonId = (doc: SloydDocument, n: string) => builtTenons(legNamed(doc, n))[0]!.id;
const ok = <D,>(p: D | string | null): D => { if (p === null || typeof p === 'string') throw new Error(String(p)); return p; };
/** Bore leg sockets (tenoning the legs) at `diameter`, as a raw document step. */
function bore(doc: SloydDocument, diameter = 1, tenon = true): SloydDocument {
  const seat = seatOf(doc);
  const p = ok(socketPlan(doc, seat.id, diameter, tenon));
  const legs = new Map((p.legs ?? []).map((l) => [l.id, l.patch]));
  return mapWorld(doc, (ws) => ws.map((b) => (b.id === seat.id ? { ...b, holes: p.holes } : legs.has(b.id) ? { ...b, ...legs.get(b.id)! } : b)));
}
/** Every SEATED joint whose halves store a pin: its tenon part's name and its state. */
const states = (doc: SloydDocument) => {
  const w = world(doc);
  return tenonJoints(flatDocument(doc)).flatMap((j) => {
    const a = w[j.a]!, b = w[j.b]!;
    const t = tenonsOf(a).find((x) => x.id === j.tenon)!, r = b.holes.find((x) => x.id === j.row)!;
    return t.pinDiameter !== undefined || r.pinDiameter !== undefined ? [{ name: a.name, state: roundPin(a, t, b, r)?.state }] : [];
  });
};
const FR: Omit<RoundPinSpec, 'depth'> = { diameter: 0.25, at: 0.75, draw: 0, across: 'width', from: 'max' };
const depthFor = (doc: SloydDocument, s: Omit<RoundPinSpec, 'depth'>, pad = 1 / 16) => {
  const row = { ...rowOf(doc, legNamed(doc, 'Front right')), pinDiameter: s.diameter, pinAt: s.at, pinAcross: s.across, pinFrom: s.from };
  return Math.ceil((socketPinFarWall(seatOf(doc), row)! + s.diameter + pad) * 16) / 16;
};
/** The stool, its sockets bored with fitted tenons, Front right's closure (Front right + Back left) pinned, stopped. */
function pinnedStool(): SloydDocument {
  const d = bore(stoolDocument());
  return ok(roundPinPlan(d, legNamed(d, 'Front right').id, tenonId(d, 'Front right'), { ...FR, depth: depthFor(d, FR) }));
}
const s = () => useStore.getState();
const load = (doc: SloydDocument) => useStore.setState({ doc, selectedIds: [], openPath: null, hiddenIds: [], past: [], future: [], tool: 'select', grabbed: null, tapeAnchor: null, tapeHover: null, tapeAxis: null, explode: 0, gesturing: false, gestureSnapshotTaken: false });
const pinKeys = (x: object) => Object.fromEntries(Object.entries(x).filter(([k]) => k.startsWith('pin')));
const tenonPin = (doc: SloydDocument, n: string) => pinKeys(builtTenons(legNamed(doc, n))[0]!);
/** The leg has a current socket in the seat and no stale one. */
const socketed = (doc: SloydDocument, n: string) => {
  const seat = seatOf(doc), leg = legNamed(doc, n);
  return seat.holes.some((r) => isSocketOf(seat, r, leg)) && staleSocketOf(seat, leg) === null;
};
const seatId = () => seatOf(s().doc).id;

describe('a seat edit carries its legs (fu 1119)', () => {
  it('test 1: thickness 1-1/2" → 1-3/4": every leg socketed, both pinned, the tenons\' pin keys kept, one undo', () => {
    const d0 = pinnedStool();
    load(d0);
    expect(states(d0).map((x) => x.state)).toEqual(['pinned', 'pinned']);
    const keys0 = new Map(['Front right', 'Back left'].map((n) => [n, tenonPin(d0, n)]));
    expect(s().updateBoard(seatId(), { thickness: 1.75 })).toBeUndefined();
    const after = s().doc;
    expect(seatOf(after).thickness).toBe(1.75);
    for (const n of LEGS) expect(socketed(after, n), n).toBe(true);
    expect(states(after).map((x) => x.state)).toEqual(['pinned', 'pinned']);
    for (const [n, k0] of keys0) {
      const k1 = tenonPin(after, n);
      expect(Object.keys(k1).sort()).toEqual(Object.keys(k0).sort());
      for (const key of Object.keys(k0)) {
        if (typeof k0[key] === 'number') expect(k1[key] as number).toBeCloseTo(k0[key] as number, 9);
        else expect(k1[key]).toBe(k0[key]);
      }
    }
    expect(s().past).toHaveLength(1);
    s().undo();
    expect(s().doc).toBe(d0);
  });

  it('test 2: width 14" → 15": every leg socketed, both pinned, Front right at the side\'s stop', () => {
    const d0 = pinnedStool();
    load(d0);
    const typed = seatOf(d0).holes.find((r) => isSocketOf(seatOf(d0), r, legNamed(d0, 'Front right')))!.pinDepth;
    s().updateBoard(seatId(), { width: 15 });
    const after = s().doc;
    for (const n of LEGS) expect(socketed(after, n), n).toBe(true);
    expect(states(after).map((x) => x.state)).toEqual(['pinned', 'pinned']);
    const depth = rowOf(after, legNamed(after, 'Front right')).pinDepth;
    expect(depth).not.toBe(typed);
    const view = roundPinView(after, legNamed(after, 'Front right').id, tenonId(after, 'Front right'))!;
    expect(depth).toBe(view.sides.find((x) => x.across === 'width' && x.from === 'max')!.stoppedLength);
  });

  it('test 2: length 14" → 15": every leg socketed, both pinned', () => {
    load(pinnedStool());
    s().updateBoard(seatId(), { length: 15 });
    const after = s().doc;
    expect(seatOf(after).length).toBe(15);
    for (const n of LEGS) expect(socketed(after, n), n).toBe(true);
    expect(states(after).map((x) => x.state)).toEqual(['pinned', 'pinned']);
    expect(s().past).toHaveLength(1);
  });

  it('test 3: a fitted through tenon is re-fitted when the seat thickens', () => {
    const d0 = bore(stoolDocument());
    load(d0);
    const len0 = new Map(LEGS.map((n) => [n, builtTenons(legNamed(d0, n))[0]!.length]));
    s().updateBoard(seatId(), { thickness: 1.75 });
    const after = s().doc;
    const seat = seatOf(after);
    for (const n of LEGS) {
      const leg = legNamed(after, n);
      expect(socketed(after, n), n).toBe(true);
      expect(fittedTop(seat, leg, 1, after.units), n).toBe(true);
      expect(builtTenons(leg)[0]!.length, n).toBeGreaterThan(len0.get(n)!);
    }
  });

  it('test 3: a typed tenon, and every tenon of its mixed group, keeps its length; the sockets are still re-bored', () => {
    const d0 = bore(stoolDocument());
    load(d0);
    const fl = legNamed(d0, 'Front left');
    const t = builtTenons(fl)[0]!;
    const { id: _id, ...fields } = t;
    expect(s().updateTenon(fl.id, t.id, { ...fields, length: t.length - 0.125 })).toBeNull();
    const d1 = s().doc;
    const len1 = new Map(LEGS.map((n) => [n, builtTenons(legNamed(d1, n))[0]!.length]));
    expect(len1.get('Front left')).toBe(t.length - 0.125);
    s().updateBoard(seatId(), { thickness: 1.75 });
    const after = s().doc;
    for (const n of LEGS) {
      expect(builtTenons(legNamed(after, n))[0]!.length, n).toBe(len1.get(n));
      expect(socketed(after, n), n).toBe(true);
    }
  });

  it('test 4: a seat with two socket diameters is not followed: the edit lands, every row as it was', () => {
    const d = bore(stoolDocument());
    const fr = rowOf(d, legNamed(d, 'Front right')).id;
    const mixed = mapWorld(d, (ws) => ws.map((b) => (b.name === 'Seat'
      ? { ...b, holes: b.holes.map((r) => (r.id === fr ? { ...r, diameter: 0.875 } : r)) } : b)));
    load(mixed);
    s().updateBoard(seatId(), { thickness: 1.75 });
    expect(seatOf(s().doc).thickness).toBe(1.75);
    expect(seatOf(s().doc).holes).toEqual(seatOf(mixed).holes);
  });

  it('test 4: inside a gesture a seat edit does not follow', () => {
    load(pinnedStool());
    s().beginGesture();
    s().updateBoard(seatId(), { thickness: 1.75 });
    s().endGesture();
    expect(LEGS.some((n) => !socketed(s().doc, n))).toBe(true);
  });

  it('test 5: inv 4: a re-typed equal thickness pushes nothing; an unsocketed seat\'s legs are untouched', () => {
    const d0 = pinnedStool();
    load(d0);
    s().updateBoard(seatId(), { thickness: 1.5 });
    expect(s().past).toHaveLength(0);
    expect(s().doc).toBe(d0);
    const bare = stoolDocument();
    load(bare);
    s().updateBoard(seatId(), { thickness: 1.75 });
    expect(seatOf(s().doc).holes).toEqual([]);
    for (const n of LEGS) expect(legNamed(s().doc, n)).toEqual(legNamed(bare, n));
  });

  it('test 6: the seat and a leg edited together: four sockets, one row each, one undo', () => {
    const d0 = bore(stoolDocument());
    load(d0);
    s().updateBoards([seatId(), legNamed(d0, 'Front right').id], { thickness: 1.75 });
    const after = s().doc;
    expect(seatOf(after).thickness).toBe(1.75);
    expect(legNamed(after, 'Front right').thickness).toBe(1.75);
    for (const n of LEGS) expect(socketed(after, n), n).toBe(true);
    expect(seatOf(after).holes).toHaveLength(4);
    expect(s().past).toHaveLength(1);
  });

  it('test 7: a leg stale before the seat edit stays stale; the others are re-bored', () => {
    // Front right moved 1/2" off its socket (a raw step: no follow), so its socket is stale before the seat edit.
    const d1 = mapWorld(bore(stoolDocument()), (ws) => ws.map((b) => (b.name === 'Front right'
      ? { ...b, position: [b.position[0] + 0.5, b.position[1], b.position[2]] as Board['position'] } : b)));
    load(d1);
    expect(socketed(d1, 'Front right')).toBe(false);
    const stale = staleSocketOf(seatOf(d1), legNamed(d1, 'Front right'))!;
    expect(stale).not.toBeNull();
    s().updateBoard(seatId(), { thickness: 1.75 });
    const after = s().doc;
    for (const n of ['Front left', 'Back left', 'Back right']) expect(socketed(after, n), n).toBe(true);
    expect(seatOf(after).holes.find((r) => r.id === stale.id)).toEqual(stale);
  });

  it('test 8 (final review): a drawbored joint elsewhere that the same edit misaligns keeps its pin and draw', () => {
    // The roundPinPlan.test.ts pair (a post's end socket, a rung's tenon), far from the stool, drawbored 1/16".
    const ROW: HoleRow = { id: 's', face: 'length', from: 'max', diameter: 1, depth: 1.5, along: 'width', alongFrom: 'min', station: 1,
      count: 1, pitch: 0, acrossFrom: 'min', inset: 1 };
    const T: RoundTenon = { id: 't', end: 'min', diameter: 1, length: 1.25 };
    const stool = bore(stoolDocument());
    const withPair: SloydDocument = { ...stool, boards: [...stool.boards,
      createBoard({ id: 'post', name: 'Post', length: 20, width: 2, thickness: 2, position: [0, 0, 40], holes: [ROW] }),
      createBoard({ id: 'rung', name: 'Rung', length: 10, width: 2, thickness: 2, position: [18.75, 0, 40], tenons: [T] })] };
    const d0 = ok(roundPinPlan(withPair, 'rung', 't', { diameter: 0.25, at: 0.5, draw: 1 / 16, across: 'width', from: 'max', depth: 1.75 }));
    const drawState = (doc: SloydDocument) => states(doc).find((x) => x.name === 'Rung')?.state;
    expect(drawState(d0)).toBe('drawbored');
    const rungPin = (doc: SloydDocument) => pinKeys(world(doc).find((b) => b.id === 'rung')!.tenons![0]!);
    const postPin = (doc: SloydDocument) => pinKeys(world(doc).find((b) => b.id === 'post')!.holes[0]!);
    // The post alone: the edit misaligns the drawbore and nothing re-pins it (the behaviour before fu 1119).
    load(d0);
    s().updateBoards(['post'], { width: 2.25 });
    expect(drawState(s().doc)).toBe('misaligned');
    // The seat and the post together: the seat's follow must not re-pin the post's joint (draw 0, kept on the "leg").
    load(d0);
    s().updateBoards([seatId(), 'post'], { width: 2.25 });
    expect(drawState(s().doc)).toBe('misaligned');
    expect(rungPin(s().doc)).toEqual(rungPin(d0));
    expect(postPin(s().doc)).toEqual(postPin(d0));
  });

  it('a leaning leg\'s own length edit still does not follow (the gate now admits length)', () => {
    const d0 = pinnedStool();
    load(d0);
    const seat0 = seatOf(d0);
    s().updateBoards([legNamed(d0, 'Front right').id], { length: 15 });
    expect(seatOf(s().doc)).toBe(seat0);
    expect(builtTenons(legNamed(s().doc, 'Front right'))).toEqual(builtTenons(legNamed(d0, 'Front right')));
  });
});
