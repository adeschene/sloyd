import { describe, expect, it } from 'vitest';
import type { Board, HoleRow, SloydDocument } from '../document/types';
import { flatDocument } from '../document/document';
import { worldParts } from '../document/tree';
import { mapWorld } from '../document/treeEdit';
import { stoolDocument } from '../document/stoolFixture';
import { isSocketOf, socketPlan, staleSocketOf } from '../document/legSockets';
import { builtTenons, tenonsOf } from '../document/roundTenons';
import { socketPinFarWall } from '../document/socketPins';
import { roundPin, tenonJoints } from '../document/tenonJoints';
import { roundPinPlan, type RoundPinSpec } from '../document/roundPinPlan';
import { useStore } from './store';
import { partsBounds } from '../document/worldBounds';
import { axisFrame } from '../document/geometry';

/**
 * fu 1117 (seat turns spec, `docs/superpowers/specs/2026-12-18-sloyd-seat-turns-design.md`): a seat's turn or move (typed,
 * or a move outside a gesture) re-bores its sockets by the BEFORE pairing (each row and its pin stay with their leg) and
 * re-pins, in the edit's ONE undo entry. Helpers copied from `store.seatFollow.test.ts` (a test file is never imported).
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
/** The leg has a current socket in the seat and no stale one. */
const socketed = (doc: SloydDocument, n: string) => {
  const seat = seatOf(doc), leg = legNamed(doc, n);
  return seat.holes.some((r) => isSocketOf(seat, r, leg)) && staleSocketOf(seat, leg) === null;
};
const seatId = () => seatOf(s().doc).id;

/** Every leg's pin keys on both halves: its tenon's and its socket row's (the row it is seated in now). */
const pinsOf = (doc: SloydDocument, n: string) => {
  const leg = legNamed(doc, n), row = seatOf(doc).holes.find((r) => isSocketOf(seatOf(doc), r, leg));
  return { tenon: pinKeys(builtTenons(leg)[0]!), row: row ? pinKeys(row) : null, rowId: row?.id };
};
const byState = (doc: SloydDocument) => states(doc).map((x) => [x.name, x.state]);
/** The world axis and sign of the face leg `n`'s socket pin enters from (`axisFrame`, the ONE turn table). */
const pinWorldSide = (doc: SloydDocument, n: string) => {
  const seat = seatOf(doc), row = rowOf(doc, legNamed(doc, n));
  const frame = axisFrame(seat);
  const i = frame.findIndex((m) => m.dim === row.pinAcross);
  return [i, (row.pinFrom === 'max' ? 1 : -1) * (frame[i]!.reversed ? -1 : 1)];
};

describe('a seat turn carries its legs (fu 1117, spec test 1)', () => {
  for (const patch of [{ rotation: 90 }, { rotation: 180 }, { rotation: 270 }] as const) {
    it(`${JSON.stringify(patch)}: every leg socketed, the pinned pair pinned, the other two carry no pin, each row stays with its leg; one undo`, () => {
      const d0 = pinnedStool();
      load(d0);
      expect(byState(d0)).toEqual([['Front right', 'pinned'], ['Back left', 'pinned']]);
      const rows0 = new Map(LEGS.map((n) => [n, rowOf(d0, legNamed(d0, n)).id]));
      s().updateBoard(seatId(), patch);
      const after = s().doc;
      expect(seatOf(after)).toMatchObject(patch);
      for (const n of LEGS) {
        expect(socketed(after, n), n).toBe(true);
        expect(pinsOf(after, n).rowId, n).toBe(rows0.get(n));
      }
      expect(byState(after)).toEqual([['Front right', 'pinned'], ['Back left', 'pinned']]);
      // The pin still enters from the face that faces the same way in the room (final review: at 90° the stored seat-frame
      // side is also accepted, pointing the pin a quarter turn away).
      for (const n of ['Front right', 'Back left']) expect(pinWorldSide(after, n), n).toEqual(pinWorldSide(d0, n));
      for (const n of ['Front left', 'Back right']) {
        expect(pinsOf(after, n).tenon, n).toEqual({});
        expect(pinsOf(after, n).row, n).toEqual({});
      }
      expect(s().past).toHaveLength(1);
      s().undo();
      expect(s().doc).toBe(d0);
    });
  }
});

describe('a seat move carries its legs (spec test 2, 3)', () => {
  it('Position X +1/2" and Y +1/2" (typed): all socketed and pinned, no button', () => {
    for (const axis of [0, 1] as const) {
      load(pinnedStool());
      const b = seatOf(s().doc);
      const p = [...b.position] as Board['position'];
      p[axis] += 0.5;
      s().updateBoard(b.id, { position: p });
      for (const n of LEGS) expect(socketed(s().doc, n), `${axis} ${n}`).toBe(true);
      expect(byState(s().doc)).toEqual([['Front right', 'pinned'], ['Back left', 'pinned']]);
      expect(s().past).toHaveLength(1);
    }
  });

  it('moveGroupTo outside a gesture follows; inside a gesture (a gizmo drag) it does not', () => {
    for (const gesture of [false, true]) {
      load(pinnedStool());
      const seat = seatOf(s().doc);
      const bb = partsBounds([seat])!;
      if (gesture) s().beginGesture();
      s().moveGroupTo([seat.id], [bb.min[0] + 0.5, bb.min[1], bb.min[2]], [true, false, false]);
      if (gesture) s().endGesture();
      expect(seatOf(s().doc).position[0]).toBeCloseTo(seat.position[0] + 0.5, 9);
      expect(LEGS.every((n) => socketed(s().doc, n)), `gesture ${gesture}`).toBe(!gesture);
    }
  });
});

describe('what does not follow, and what follows to nothing (spec tests 4–6)', () => {
  it('test 4: the whole stool moved together: every row the same but translated, the pins untouched', () => {
    const d0 = pinnedStool();
    load(d0);
    const ids = world(d0).map((b) => b.id);
    const bb = partsBounds(world(d0))!;
    s().moveGroupTo(ids, [bb.min[0] + 1, bb.min[1], bb.min[2]], [true, false, false]);
    const after = s().doc;
    expect(seatOf(after).holes).toEqual(seatOf(d0).holes); // rows are in the seat's own frame
    for (const n of LEGS) expect(builtTenons(legNamed(after, n))).toEqual(builtTenons(legNamed(d0, n)));
    expect(byState(after)).toEqual(byState(d0));
    expect(s().past).toHaveLength(1);
  });

  it('test 5: a leg moved or turned is not followed (stale, as today)', () => {
    for (const patch of [{ rotation: 90 }, 'move'] as const) {
      const d0 = pinnedStool();
      load(d0);
      const fr = legNamed(d0, 'Front right');
      s().updateBoard(fr.id, patch === 'move' ? { position: [fr.position[0] + 0.5, fr.position[1], fr.position[2]] } : patch);
      expect(socketed(s().doc, 'Front right'), String(patch)).toBe(false);
      expect(seatOf(s().doc)).toBe(seatOf(d0));
    }
  });

  it('test 6: a seat moved 20" off its legs: the edit lands, the sockets stay stale, nothing throws', () => {
    const d0 = pinnedStool();
    load(d0);
    const b = seatOf(d0);
    s().updateBoard(b.id, { position: [b.position[0] + 20, b.position[1], b.position[2]] });
    expect(seatOf(s().doc).position[0]).toBe(b.position[0] + 20);
    expect(LEGS.some((n) => socketed(s().doc, n))).toBe(false);
  });
});

describe('a followed re-bore that faults is dropped, the others kept (followPlan, fu 1117)', () => {
  it('a small hole where Front right\'s socket would land after a 1" move: Front right stays stale, the rest follow', () => {
    // Where the follow puts Front right's row after the move, measured on a copy without the decoy.
    const d0 = pinnedStool();
    load(d0);
    const b = seatOf(d0);
    const moveTo: Board['position'] = [b.position[0] + 1, b.position[1], b.position[2]];
    s().updateBoard(b.id, { position: moveTo });
    const landed = rowOf(s().doc, legNamed(s().doc, 'Front right'));
    const { pinDiameter: _d, pinAt: _a, pinAcross: _c, pinFrom: _f, pinDepth: _p, tiltAlong: _ta, tiltAcross: _tc, ...plain } = landed;
    const decoy: HoleRow = { ...plain, id: 'decoy', diameter: 0.25, depth: 0.25 };
    const withDecoy = mapWorld(d0, (ws) => ws.map((x) => (x.name === 'Seat' ? { ...x, holes: [...x.holes, decoy] } : x)));
    const frRow0 = rowOf(withDecoy, legNamed(withDecoy, 'Front right'));
    load(withDecoy);
    s().updateBoard(b.id, { position: moveTo });
    const after = s().doc;
    expect(seatOf(after).position).toEqual(moveTo);
    expect(seatOf(after).holes.find((r) => r.id === frRow0.id)).toEqual(frRow0); // dropped: kept where it was
    expect(socketed(after, 'Front right')).toBe(false);
    for (const n of ['Front left', 'Back left', 'Back right']) expect(socketed(after, n), n).toBe(true);
  });
});
