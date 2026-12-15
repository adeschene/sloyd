import { beforeEach, describe, expect, it } from 'vitest';
import { useStore } from './store';
import { worldParts } from '../document/document';
import type { Board, SloydDocument } from '../document/document';
import { stoolDocument, squareStoolDocument } from '../document/stoolFixture';
import { levelledOnFloor } from '../document/levelEnds';
import { fittedTop, isSocketOf, staleSocketOf } from '../document/legSockets';
import { levelFaces } from '../document/leanContacts';
import { leanMap } from '../document/lean';
import { seatedIn } from '../document/tenonJoints';

/**
 * The leg follow (fu 436 + 448, `docs/superpowers/specs/2026-12-09-sloyd-leg-follow-design.md`): a lean or section edit on a
 * levelled, socketed leg re-levels it at its old top height and re-bores its socket into the same row, in the edit's ONE undo
 * entry; a length edit, Clear, a gesture and a never-levelled leg do not follow; a follow that would refuse is skipped.
 * Expectations are the fixture's own numbers (the seat's underside at y 16) and the BEFORE state, never the code's output.
 */
const s = () => useStore.getState();
const setup = (doc: SloydDocument) => {
  useStore.setState({ doc, selectedIds: [], openPath: null, hiddenIds: [], past: [], future: [], tool: 'select', grabbed: null, tapeAnchor: null, tapeHover: null, tapeAxis: null, explode: 0, gesturing: false, gestureSnapshotTaken: false });
};
const world = () => worldParts(s().doc);
const part = (name: string) => world().find((b) => b.name === name)!;
const LEGS = ['Front right', 'Front left', 'Back left', 'Back right'];
const topY = (b: Board) => Math.max(...levelFaces(b).filter((f) => f.up).map((f) => f.y));
const holeIds = () => part('Seat').holes.map((r) => r.id);
/** Every leg has its socket in the seat (`isSocketOf`), and no stale one is pointing elsewhere. */
const socketed = (name: string) => {
  const seat = part('Seat');
  const leg = part(name);
  return seat.holes.some((r) => isSocketOf(seat, r, leg)) && staleSocketOf(seat, leg) === null;
};

/** The stool with its four sockets bored (1"), every leg levelled on the floor (the fixture levels them). */
function bored(doc: SloydDocument): void {
  setup(doc);
  expect(s().boreLegSockets(part('Seat').id, 1)).toBeNull();
  for (const n of LEGS) { expect(levelledOnFloor(part(n)), n).toBe(true); expect(socketed(n), n).toBe(true); }
  expect(holeIds()).toHaveLength(4);
  useStore.setState({ past: [], future: [] });
}

describe('the leg follow on a lean edit', () => {
  beforeEach(() => bored(stoolDocument()));

  it('a Splay edit leaves the edited leg and its linked twin levelled at the seat and socketed, in ONE undo entry', () => {
    const ids = holeIds();
    const before = s().doc;
    expect(s().setLean([part('Front right').id], { splay: 15 })).toBeNull();
    expect(s().past).toHaveLength(1);
    for (const n of ['Front right', 'Back left']) { // Back left shares Front right's Shape
      expect(levelledOnFloor(part(n)), n).toBe(true);
      expect(topY(part(n)), n).toBeCloseTo(16, 9);
      expect(socketed(n), n).toBe(true);
    }
    for (const n of LEGS) expect(socketed(n), n).toBe(true); // the others are untouched and still socketed
    expect(holeIds()).toEqual(ids); // the follow re-bores in place: same ids, same count, never a new row
    s().undo();
    expect(s().doc).toBe(before);
  });

  it('cycling the splay does not creep: the axis meets the seat and the floor where it did, the top stays at 16', () => {
    // Where the axis crosses height y (x, z), read off the lean map; the fixture's own seat underside is y 16.
    const cross = (b: Board, y: number) => {
      const m = leanMap(b)!;
      const u = m.applyDir([0, 1, 0]);
      const t = (y - m.pivot[1]) / u[1];
      return [m.pivot[0] + t * u[0], m.pivot[2] + t * u[2]];
    };
    const fr0 = part('Front right');
    const at16 = cross(fr0, 16);
    const at0 = cross(fr0, 0);
    for (let i = 0; i < 6; i++) {
      s().setLean([part('Front right').id], { splay: 20 });
      s().setLean([part('Front right').id], { splay: 12 });
      const fr = part('Front right');
      expect(topY(fr)).toBeCloseTo(16, 9);
      cross(fr, 16).forEach((v, k) => expect(v).toBeCloseTo(at16[k]!, 9));
      cross(fr, 0).forEach((v, k) => expect(v).toBeCloseTo(at0[k]!, 9));
      expect(levelledOnFloor(fr)).toBe(true);
      // The round-up slack may move between the ends (spec ruling): never more than one grid step of length.
      expect(Math.abs(fr.length - fr0.length)).toBeLessThanOrEqual(1 / 16 + 1e-9);
    }
  });

  it('Clear lean does not follow: the cuts and the socket are left as they were', () => {
    const holes = part('Seat').holes;
    s().setLean([part('Front right').id], null);
    expect(part('Seat').holes).toEqual(holes);
    expect(part('Front right').lean).toBeUndefined();
  });
});

describe('the leg follow on a section edit', () => {
  beforeEach(() => bored(stoolDocument()));

  it('a width edit re-levels and re-bores', () => {
    expect(s().updateBoards([part('Front right').id], { width: 1.75 })).toBeUndefined();
    expect(s().past).toHaveLength(1);
    expect(part('Front right').width).toBe(1.75);
    expect(levelledOnFloor(part('Front right'))).toBe(true);
    expect(topY(part('Front right'))).toBeCloseTo(16, 9);
    expect(socketed('Front right')).toBe(true);
  });

  it('a section edit that changes nothing writes nothing (inv 4): the same width, or the same section re-picked', () => {
    const before = s().doc;
    s().updateBoards([part('Front right').id], { width: part('Front right').width });
    expect(s().past).toHaveLength(0);
    expect(s().doc).toBe(before);
    s().updateBoards([part('Front right').id], { width: 1.5, thickness: 1.5 });
    expect(s().past).toHaveLength(0);
    expect(s().doc).toBe(before);
    // The same section with another field: the edit lands, the follow touches nothing (the leg's length, cuts and the
    // seat's rows exactly as they were).
    const fr = part('Front right');
    const holes = part('Seat').holes;
    s().updateBoards([fr.id], { width: 1.5, material: 'oak' });
    expect(s().past).toHaveLength(1);
    expect(part('Front right').material).toBe('oak');
    expect(part('Front right').length).toBe(fr.length);
    expect(part('Front right').position).toEqual(fr.position);
    expect(part('Front right').angleCuts).toEqual(fr.angleCuts);
    expect(part('Seat').holes).toEqual(holes);
  });

  it('a length edit does not follow (a re-level would put the old length back): the leg reads stale, as today', () => {
    s().updateBoards([part('Front right').id], { length: 18 });
    expect(part('Front right').length).toBe(18);
    expect(levelledOnFloor(part('Front right'))).toBe(false);
  });

  it('inside a gesture (a gizmo drag) a section edit does not follow', () => {
    s().beginGesture();
    s().updateBoards([part('Front right').id], { width: 1.75 });
    s().endGesture();
    expect(levelledOnFloor(part('Front right'))).toBe(false);
  });

  it('a follow that would refuse is skipped, never the edit: a 1" socket in a 7/8" leg keeps its row, the leg is levelled', () => {
    const row = part('Seat').holes.find((r) => isSocketOf(part('Seat'), r, part('Front right')))!;
    expect(s().updateBoards([part('Front right').id], { width: 0.875 })).toBeUndefined();
    expect(part('Front right').width).toBe(0.875);
    expect(levelledOnFloor(part('Front right'))).toBe(true);
    expect(part('Seat').holes.find((r) => r.id === row.id)).toEqual(row); // too wide to re-bore: the old row, unchanged
    expect(holeIds()).toHaveLength(4);
  });
});

describe('the leg follow touches only what was levelled or socketed before', () => {
  it('a leg already stale before the edit is left stale (the user has not re-levelled it)', () => {
    bored(stoolDocument());
    s().updateBoards([part('Front right').id], { length: 18 }); // stale now
    s().setLean([part('Front right').id], { splay: 15 });
    expect(levelledOnFloor(part('Front right'))).toBe(false);
  });

  it('a leg never socketed gains no socket from a lean edit', () => {
    setup(stoolDocument());
    s().setLean([part('Front right').id], { splay: 15 });
    expect(part('Seat').holes).toHaveLength(0);
    expect(levelledOnFloor(part('Front right'))).toBe(true); // levelled before (the fixture), so it is re-levelled
  });

  it('a seat with one leg unsocketed: the follow re-bores the others, and the unsocketed leg gains nothing', () => {
    bored(stoolDocument());
    const seat = part('Seat');
    const bl = seat.holes.find((r) => isSocketOf(seat, r, part('Back right')))!;
    s().removeHoleRow(seat.id, bl.id);
    const ids = holeIds();
    expect(ids).toHaveLength(3);
    s().setLean([part('Front left').id], { splay: 15 }); // Front left shares a Shape with Back right
    expect(holeIds()).toEqual(ids);
    expect(socketed('Front left')).toBe(true);
    expect(part('Seat').holes.some((r) => isSocketOf(part('Seat'), r, part('Back right')))).toBe(false);
  });

  it('a fitted top tenon is re-fitted with its socket; a hand-typed one is left exactly as typed', () => {
    setup(stoolDocument());
    expect(s().boreLegSockets(part('Seat').id, 1, true)).toBeNull(); // fitted tenons
    useStore.setState({ past: [], future: [] });
    const fitted = part('Front right').tenons![0]!;
    s().setLean([part('Front right').id], { rake: 10 }, { keepSign: true });
    expect(part('Front right').tenons![0]!.length).not.toBe(fitted.length); // re-fitted for the new rake
    expect(s().boreLegSockets(part('Seat').id, 1, true)).toBeNull();
    expect(s().past).toHaveLength(1); // the button finds nothing to change: the follow did what it would
    // Hand-typed: the tenon 1/8" shorter than its fit; a lean edit leaves that length alone.
    const fl = part('Front left');
    const t = fl.tenons![0]!;
    const { id: _id, ...fields } = t;
    expect(s().updateTenon(fl.id, t.id, { ...fields, length: t.length - 0.125 })).toBeNull();
    const typed = part('Front left').tenons![0]!.length;
    expect(typed).toBe(t.length - 0.125);
    s().setLean([part('Front left').id], { rake: 10 }, { keepSign: true });
    expect(part('Front left').tenons![0]!.length).toBe(typed);
  });

  it('square-set legs follow too', () => {
    bored(squareStoolDocument());
    const ids = holeIds();
    s().setLean([part('Front right').id], { rake: 10 });
    expect(levelledOnFloor(part('Front right'))).toBe(true);
    expect(topY(part('Front right'))).toBeCloseTo(16, 9);
    expect(socketed('Front right')).toBe(true);
    expect(holeIds()).toEqual(ids);
  });
});

describe('the leg follow keeps the taper (fu 449, tapered sockets spec §7)', () => {
  it('a Splay edit on a reamed, tenoned stool re-bores the socket reamed from the underside and re-fits the tenon to it', () => {
    setup(stoolDocument());
    expect(s().boreLegSockets(part('Seat').id, 1, true, 6)).toBeNull();
    const ids = holeIds();
    expect(part('Seat').holes.every((r) => r.taper === 6)).toBe(true);
    expect(s().setLean([part('Front right').id], { splay: 15 })).toBeNull();
    expect(holeIds()).toEqual(ids);
    for (const n of ['Front right', 'Back left']) {
      expect(socketed(n), n).toBe(true);
      const seat = part('Seat');
      const row = seat.holes.find((r) => isSocketOf(seat, r, part(n)))!;
      expect(row.taper, n).toBe(6);
      expect(row.from, n).toBe('min');
      expect(part(n).tenons?.find((t) => t.end === 'max')?.taper, n).toBe(6);
      expect(seat.holes.some((r) => seatedIn(part(n), part(n).tenons!.find((t) => t.end === 'max')!, seat, r)), n).toBe(true);
      // Re-fitted, not merely carried along: exactly what Tenon the legs would fit now.
      expect(fittedTop(seat, part(n), 1, s().doc.units, 6), n).toBe(true);
    }
  });

  it('one taper per seat: sockets reamed at two angles are not followed (the edit stands, the rows are kept)', () => {
    setup(stoolDocument());
    expect(s().boreLegSockets(part('Seat').id, 1, false, 6)).toBeNull();
    const seat0 = part('Seat');
    const bl = seat0.holes.find((r) => isSocketOf(seat0, r, part('Back left')))!;
    const mixed = { ...s().doc, boards: s().doc.boards.map((b) => (b.id === seat0.id ? { ...b, holes: (b as Board).holes.map((r) => (r.id === bl.id ? { ...r, taper: 8 } : r)) } : b)) };
    setup(mixed as SloydDocument);
    const rows = part('Seat').holes;
    expect(s().setLean([part('Front right').id], { splay: 15 })).toBeNull();
    expect(part('Seat').holes).toEqual(rows);
  });
});
