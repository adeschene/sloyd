import { describe, expect, it } from 'vitest';
import type { Board, HoleRow, SloydDocument } from '../document/types';
import { flatDocument, heightRefusal } from '../document/document';
import { worldParts } from '../document/tree';
import { mapWorld } from '../document/treeEdit';
import { stoolDocument } from '../document/stoolFixture';
import { isSocketOf, socketPlan, staleSocketOf } from '../document/legSockets';
import { builtTenons, tenonsOf } from '../document/roundTenons';
import { socketPinFarWall } from '../document/socketPins';
import { roundPin, tenonJoints } from '../document/tenonJoints';
import { roundPinPlan, type RoundPinSpec } from '../document/roundPinPlan';
import { useStore } from './store';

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
/** The leg has a current socket in the seat and no stale one. */
const socketed = (doc: SloydDocument, n: string) => {
  const seat = seatOf(doc), leg = legNamed(doc, n);
  return seat.holes.some((r) => isSocketOf(seat, r, leg)) && staleSocketOf(seat, leg) === null;
};



const byStateAll = (doc: SloydDocument) => {
  const w = world(doc);
  return tenonJoints(flatDocument(doc)).flatMap((j) => {
    const a = w[j.a]!, b = w[j.b]!;
    const t = tenonsOf(a).find((x) => x.id === j.tenon)!, r = b.holes.find((x) => x.id === j.row)!;
    return t.pinDiameter !== undefined || r.pinDiameter !== undefined ? [[a.name, roundPin(a, t, b, r)?.state ?? null]] : [];
  }).sort((p, q) => String(p[0]).localeCompare(String(q[0])));
};
/** Front left + Back right pinned too, by a second pin (at 0.6), so a leg holding its mirror neighbour's pin reads wrong. */
function distinctPins(): SloydDocument {
  const d = pinnedStool();
  const sp = { ...FR, at: 0.6 };
  return ok(roundPinPlan(d, legNamed(d, 'Front left').id, tenonId(d, 'Front left'), { ...sp, depth: depthFor(d, sp) }));
}

function unlinkedPins(): SloydDocument { load(distinctPins()); s().unlinkBoards([legNamed(s().doc, 'Front right').id]); load(s().doc); return s().doc; }



// fu 1125 (linked-height spec): a linked leg's typed height move is refused (D1–D3).
const FR_ID = (d: SloydDocument) => legNamed(d, 'Front right').id;
const moved = (d: SloydDocument, dx: [number, number, number], n = 'Front right') => legNamed(d, n).position.map((v, i) => v + dx[i]!) as [number, number, number];
const SENTENCE = 'Front right shares its fitted ends with Back left (linked): unlink it to move it alone.';
/** Move the world parts `ids` on Y only by `dy` through `moveGroupTo` (its min corner read back from a probe move, then undone). */
const groupY = (ids: string[], dy: number) => {
  const p0 = s().doc.boards.find((b) => b.id === ids[0])!.position[1];
  s().moveGroupTo(ids, [0, 0, 0], [false, true, false]);
  const minY = p0 - s().doc.boards.find((b) => b.id === ids[0])!.position[1];
  s().undo();
  s().moveGroupTo(ids, [0, minY + dy, 0], [false, true, false]);
};

describe('heightRefusal (D1): the decider', () => {
  for (const dy of [-0.25, 0.25]) {
    it(`linked Front right, Y ${dy}: refused, naming Back left`, () => {
      const d = distinctPins();
      expect(heightRefusal(d, [FR_ID(d)], moved(d, [0, dy, 0]))).toBe(SENTENCE);
    });
  }
  it('linked, typed X or Z: the re-fit keeps the length, not refused', () => {
    const d = distinctPins();
    expect(heightRefusal(d, [FR_ID(d)], moved(d, [0.25, 0, 0]))).toBeNull();
    expect(heightRefusal(d, [FR_ID(d)], moved(d, [0, 0, -0.25]))).toBeNull();
  });
  it('no position, or the same one: not refused', () => {
    const d = distinctPins();
    expect(heightRefusal(d, [FR_ID(d)], undefined)).toBeNull();
    expect(heightRefusal(d, [FR_ID(d)], moved(d, [0, 0, 0]))).toBeNull();
  });
  it('unlinked Front right, Y: not refused (the follow re-fits it alone)', () => {
    const d = unlinkedPins();
    expect(heightRefusal(d, [FR_ID(d)], moved(d, [0, -0.25, 0]))).toBeNull();
  });
  it('a hand-typed top tenon (not fitted): not refused', () => {
    const d0 = distinctPins();
    const d = mapWorld(d0, (w) => w.map((b) => (b.name === 'Front right' || b.name === 'Back left'
      ? { ...b, tenons: tenonsOf(b).map((t) => (t.end === 'max' ? { ...t, length: t.length - 0.125 } : t)) } : b)));
    expect(tenonsOf(legNamed(d, 'Back left'))[0]!.length).not.toBe(tenonsOf(legNamed(d0, 'Back left'))[0]!.length);
    expect(heightRefusal(d, [FR_ID(d)], moved(d, [0, -0.25, 0]))).toBeNull();
  });
  it('a linked leg under no seat: not refused', () => {
    const d0 = distinctPins();
    const d = mapWorld(d0, (w) => w.map((b) => (b.name === 'Front right' ? { ...b, position: moved(d0, [30, 0, 0]) } : b)));
    expect(socketed(d, 'Front right')).toBe(false);
    expect(heightRefusal(d, [FR_ID(d)], moved(d, [0, -0.25, 0]))).toBeNull();
  });
});

describe('the store (D3): updateBoard refuses before any mutation', () => {
  for (const dy of [-0.25, 0.25]) {
    it(`linked, typed Y ${dy}: the sentence returned, the document the same object, no undo entry`, () => {
      const d0 = distinctPins();
      load(d0);
      const r = s().updateBoard(FR_ID(d0), { position: moved(d0, [0, dy, 0]) });
      expect(r).toBe(SENTENCE);
      expect(s().doc).toBe(d0);
      expect(s().past.length).toBe(0);
    });
  }
  it('inside a gesture (a gizmo drag): not refused, the move written unfollowed, as before (final review F1)', () => {
    const d0 = distinctPins();
    load(d0);
    s().beginGesture();
    expect(s().updateBoard(FR_ID(d0), { position: moved(d0, [0, -0.25, 0]) })).toBeUndefined();
    s().endGesture();
    expect(legNamed(s().doc, 'Front right').position).toEqual(moved(d0, [0, -0.25, 0]));
    expect(s().past.length).toBe(1);
  });
  it('unlinked, typed Y: followed, every leg seated and pinned, one undo entry', () => {
    const d0 = unlinkedPins();
    load(d0);
    expect(s().updateBoard(FR_ID(d0), { position: moved(d0, [0, -0.25, 0]) })).toBeUndefined();
    expect(socketed(s().doc, 'Front right')).toBe(true);
    expect(byStateAll(s().doc)).toEqual(byStateAll(d0));
    expect(s().past.length).toBe(1);
  });
  it('the linked pair moved together on Y (moveGroupTo, not the decider\'s path): followed and pinned', () => {
    const d0 = distinctPins();
    load(d0);
    groupY(['Front right', 'Back left'].map((n) => legNamed(d0, n).id), -0.25);
    const d1 = s().doc;
    // Re-seated along its axis and its ends re-levelled, the same on both copies (the shared cuts moved).
    expect(JSON.stringify(legNamed(d1, 'Front right').angleCuts)).not.toBe(JSON.stringify(legNamed(d0, 'Front right').angleCuts));
    expect(legNamed(d1, 'Front right').length).toBe(legNamed(d0, 'Front right').length);
    for (const n of ['Front right', 'Front left', 'Back left', 'Back right']) expect(socketed(d1, n)).toBe(true);
    expect(byStateAll(d1)).toEqual(byStateAll(d0));
    expect(s().past.length).toBe(1);
  });
});
