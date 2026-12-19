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

import { boardSnapPoints, type BoardSnapPoint, type SnapPoint } from '../document/snapPoints';
import { movesRefusal } from '../document/legSockets';
import { shownMoveNotice } from './store';

// fu 1126 (linked-moves spec): a linked leg's move refused on the Move tool, a group move, Align and spacing.
const SENTENCE = 'Front right shares its fitted ends with Back left (linked): unlink it to move it alone.';
const LEGS = ['Front right', 'Front left', 'Back left', 'Back right'];
const id = (n: string) => legNamed(s().doc, n).id;
const pos = (d: SloydDocument, n: string) => legNamed(d, n).position;
const shifted = (d: SloydDocument, n: string, dx: readonly number[]) => pos(d, n).map((v, i) => v + dx[i]!);
function allUnlinked(): SloydDocument { load(distinctPins()); s().unlinkBoards(LEGS.map((n) => legNamed(s().doc, n).id)); load(s().doc); return s().doc; }
/** Grab Front right's first corner with `selected` selected in the Move tool and commit to that corner shifted by `dx`. */
function moveTool(selected: string[], dx: readonly number[], grab = 'Front right'): string | null {
  useStore.setState({ selectedIds: selected, tool: 'move' });
  const g = boardSnapPoints(legNamed(s().doc, grab)).find((p) => p.kind === 'corner')! as BoardSnapPoint;
  s().grabSnapPoint(g);
  const target: SnapPoint = { kind: 'corner', at: [g.at[0] + dx[0]!, g.at[1] + dx[1]!, g.at[2] + dx[2]!], owner: { type: 'guide', id: 'g' } };
  return s().commitSnapMove(target);
}
/** `moveGroupTo` on Y only by `dy` (its min corner read back from a probe move, then undone; the probe leaves no entry). */
function groupY(ids: string[], dy: number, gesture = false) {
  const p0 = s().doc.boards.find((b) => b.id === ids[0])!.position[1];
  const past = s().past;
  s().moveGroupTo(ids, [0, 0, 0], [false, true, false]);
  const m = p0 - s().doc.boards.find((b) => b.id === ids[0])!.position[1];
  if (s().past !== past) { s().undo(); useStore.setState({ future: [] }); }
  if (gesture) s().beginGesture();
  s().moveGroupTo(ids, [0, m + dy, 0], [false, true, false]);
  if (gesture) s().endGesture();
}
const bottomOf = (names: string[]) => Math.min(...names.map((n) => pos(s().doc, n)[1]));

describe('movesRefusal (D1): the decider', () => {
  it('one linked leg moved on Y: refused, naming its copy', () => {
    const d = distinctPins();
    expect(movesRefusal(d, new Map([[FR_ID(d), shifted(d, 'Front right', [0, -0.25, 0])]]))).toBe(SENTENCE);
  });
  it('the linked pair moved together: not refused (every copy re-fits alike)', () => {
    const d = distinctPins();
    for (const dy of [-0.25, 0.25, -1]) {
      expect(movesRefusal(d, new Map([['Front right', 'Back left'].map((n) => [legNamed(d, n).id, shifted(d, n, [0, dy, 0])] as const)].flat()))).toBeNull();
    }
  });
  it('one copy of each linked pair moved: refused, the first in the map named', () => {
    const d = distinctPins();
    expect(movesRefusal(d, new Map(['Front right', 'Front left'].map((n) => [legNamed(d, n).id, shifted(d, n, [0, -0.25, 0])] as const)))).toBe(SENTENCE);
  });
  it('the pair moved together, but its copy already off its socket: refused (a copy with no fit disagrees)', () => {
    const d0 = distinctPins();
    const d = mapWorld(d0, (w) => w.map((b) => (b.name === 'Back left' ? { ...b, position: shifted(d0, 'Back left', [0.5, 0, 0]) as [number, number, number] } : b)));
    expect(socketed(d, 'Back left')).toBe(false);
    expect(movesRefusal(d, new Map(['Front right', 'Back left'].map((n) => [legNamed(d, n).id, shifted(d, n, [0, -0.25, 0])] as const)))).toBe(SENTENCE);
  });
  it('a leg moved out from under its seat (2" and 8" down): not refused (the follow skips it, linked or not)', () => {
    const d = distinctPins();
    for (const dy of [-2, -8]) expect(movesRefusal(d, new Map([[FR_ID(d), shifted(d, 'Front right', [0, dy, 0])]]))).toBeNull();
  });
  it('the pair moved together, its copy taken out from under the seat: refused (as the follow, a stray copy)', () => {
    const d = distinctPins();
    expect(movesRefusal(d, new Map([
      [legNamed(d, 'Front right').id, shifted(d, 'Front right', [0, -0.25, 0])],
      [legNamed(d, 'Back left').id, shifted(d, 'Back left', [0, -8, 0])],
    ]))).toBe(SENTENCE);
  });
  it('nothing moved, or every leg unlinked: not refused', () => {
    expect(movesRefusal(distinctPins(), new Map())).toBeNull();
    const d = allUnlinked();
    expect(movesRefusal(d, new Map([[FR_ID(d), shifted(d, 'Front right', [0, -0.25, 0])]]))).toBeNull();
  });
});

describe('the Move tool (D3): refused before any mutation, the grab dropped, the notice raised', () => {
  it('one linked leg on Y: refused; nothing written; the notice shown', () => {
    const d0 = distinctPins();
    load(d0);
    expect(moveTool([FR_ID(d0)], [0, -0.25, 0])).toBe(SENTENCE);
    expect(s().doc).toBe(d0);
    expect(s().past.length).toBe(0);
    expect(s().grabbed).toBeNull();
    expect(shownMoveNotice(s())).toBe(SENTENCE);
  });
  it('one linked leg on X: followed (the re-fit keeps the ends), no notice', () => {
    const d0 = distinctPins();
    load(d0);
    expect(moveTool([FR_ID(d0)], [0.25, 0, 0])).toBeNull();
    expect(s().past.length).toBe(1);
    expect(socketed(s().doc, 'Front right')).toBe(true);
    expect(shownMoveNotice(s())).toBeNull();
  });
  it('unlinked, on Y: followed', () => {
    const d0 = unlinkedPins();
    load(d0);
    expect(moveTool([FR_ID(d0)], [0, -0.25, 0])).toBeNull();
    expect(socketed(s().doc, 'Front right')).toBe(true);
    expect(byStateAll(s().doc)).toEqual(byStateAll(d0));
  });
  it('the linked pair together on Y: followed, every leg seated and pinned', () => {
    const d0 = distinctPins();
    load(d0);
    expect(moveTool([FR_ID(d0), legNamed(d0, 'Back left').id], [0, -0.25, 0])).toBeNull();
    expect(s().past.length).toBe(1);
    for (const n of LEGS) expect(socketed(s().doc, n)).toBe(true);
    expect(byStateAll(s().doc)).toEqual(byStateAll(d0));
  });
  it('Front right grouped alone, the instance moved on Y: refused', () => {
    load(distinctPins());
    useStore.setState({ selectedIds: [id('Front right')] });
    s().groupSelected();
    const inst = s().selectedIds[0]!;
    const d1 = s().doc;
    const past = s().past.length;
    expect(moveTool([inst], [0, -0.25, 0])).toBe(`Assembly 1 › ${SENTENCE}`);
    expect(s().doc).toBe(d1);
    expect(s().past.length).toBe(past);
  });
  it('the notice hides on a new grab, a selection change, a tool change, and any edit', () => {
    const check = (act: () => void) => {
      load(distinctPins());
      expect(moveTool([id('Front right')], [0, -0.25, 0])).toBe(SENTENCE);
      expect(shownMoveNotice(s())).toBe(SENTENCE);
      act();
      expect(shownMoveNotice(s())).toBeNull();
    };
    check(() => s().grabSnapPoint(boardSnapPoints(legNamed(s().doc, 'Front right')).find((p) => p.kind === 'corner')! as BoardSnapPoint));
    check(() => useStore.setState({ selectedIds: [id('Back left')] }));
    check(() => s().setTool('select'));
    check(() => s().updateBoard(id('Back right'), { name: 'Back right leg' }));
    check(() => { s().grabSnapPoint(boardSnapPoints(legNamed(s().doc, 'Front right')).find((p) => p.kind === 'corner')! as BoardSnapPoint); s().cancelGrab(); });
    check(() => { s().setTool('select'); s().setTool('move'); });
    check(() => { s().updateBoard(id('Back right'), { name: 'Back right leg' }); s().undo(); s().redo(); s().undo(); });
  });
});

describe('a group move (moveGroupTo), Align and spacing (D3)', () => {
  it('moveGroupTo of one copy of each pair, outside a gesture: refused, nothing written', () => {
    const d0 = distinctPins();
    load(d0);
    groupY([FR_ID(d0), legNamed(d0, 'Front left').id], -0.25);
    expect(s().doc).toBe(d0);
    expect(s().past.length).toBe(0);
  });
  it('the same inside a gesture (a gizmo drag): written, unfollowed, as before', () => {
    const d0 = distinctPins();
    load(d0);
    groupY([FR_ID(d0), legNamed(d0, 'Front left').id], -0.25, true);
    expect(s().past.length).toBe(1);
    expect(socketed(s().doc, 'Front right')).toBe(false);
  });
  it('every leg unlinked: moveGroupTo followed, both seated', () => {
    const d0 = allUnlinked();
    groupY([FR_ID(d0), legNamed(d0, 'Front left').id], -0.25);
    expect(s().past.length).toBe(1);
    expect(socketed(s().doc, 'Front right')).toBe(true);
    expect(socketed(s().doc, 'Front left')).toBe(true);
  });
  it('Align to a value, one copy of each pair: the sentence returned, nothing written', () => {
    const d0 = distinctPins();
    load(d0);
    useStore.setState({ selectedIds: [FR_ID(d0), legNamed(d0, 'Front left').id] });
    expect(s().alignItems(1, 'min', { kind: 'value', at: bottomOf(['Front right', 'Front left']) - 0.25 })).toBe(SENTENCE);
    expect(s().doc).toBe(d0);
    expect(s().past.length).toBe(0);
  });
  it('Align to a value, the linked pair: followed', () => {
    const d0 = distinctPins();
    load(d0);
    useStore.setState({ selectedIds: [FR_ID(d0), legNamed(d0, 'Back left').id] });
    expect(s().alignItems(1, 'min', { kind: 'value', at: bottomOf(['Front right', 'Back left']) - 0.25 })).toBeNull();
    expect(s().past.length).toBe(1);
    for (const n of LEGS) expect(socketed(s().doc, n)).toBe(true);
  });
  it('a gap of 0 on Y lifts Front left off the seat: not refused, written and left stale as unlinked (the follow skips it)', () => {
    const d0 = distinctPins();
    load(d0);
    useStore.setState({ selectedIds: [FR_ID(d0), legNamed(d0, 'Front left').id] });
    expect(s().spaceItems(1, 'gap', 0)).toBeNull();
    expect(s().past.length).toBe(1);
    expect(socketed(s().doc, 'Front left')).toBe(false);
  });
});
