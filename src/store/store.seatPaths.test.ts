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
import { axisFrame } from '../document/geometry';
import { turnInstance, setMirrored } from '../document/treeOps';
import { translateItems } from '../document/treeEdit';
import { partsBounds } from '../document/worldBounds';
import { leanMap } from '../document/lean';
import { fittedTop } from '../document/legSockets';
import { isCovered } from '../document/tree';

/**
 * fu 1120 (b) (seat paths spec, `docs/superpowers/specs/2026-12-18-sloyd-seat-paths-design.md`): every edit that moves, turns
 * or reflects a seat while its legs stay put carries them (`followLegs`) in its one undo entry: an assembly's turn or mirror, a
 * linked part's mirror, a Move of a grouped seat, Align and spacing. Helpers copied from `store.seatTurns.test.ts` (never imported).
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
/** Every seated pinned joint in the document, every stool's, as [tenon part, state], sorted. */
const byStateAll = (doc: SloydDocument) => {
  const w = world(doc);
  return tenonJoints(flatDocument(doc)).flatMap((j) => {
    const a = w[j.a]!, b = w[j.b]!;
    const t = tenonsOf(a).find((x) => x.id === j.tenon)!, r = b.holes.find((x) => x.id === j.row)!;
    return t.pinDiameter !== undefined || r.pinDiameter !== undefined ? [[a.name, roundPin(a, t, b, r)?.state ?? null]] : [];
  }).sort((p, q) => String(p[0]).localeCompare(String(q[0])));
};
/** The world axis and sign of the face leg `n`'s socket pin enters from (`axisFrame`, the ONE turn table). */
const pinWorldSide = (doc: SloydDocument, n: string) => {
  const seat = seatOf(doc), row = rowOf(doc, legNamed(doc, n));
  const frame = axisFrame(seat);
  const i = frame.findIndex((m) => m.dim === row.pinAcross);
  return [i, (row.pinFrom === 'max' ? 1 : -1) * (frame[i]!.reversed ? -1 : 1)];
};


const pinView = (doc: SloydDocument) => LEGS.map((n) => {
  const p = pinsOf(doc, n);
  return [n, p.row?.pinAt ?? null, p.row?.pinAcross !== undefined ? pinWorldSide(doc, n) : null];
});
/** Front left + Back right pinned too, by a second pin (at 0.6), so a leg holding its mirror neighbour's pin reads wrong. */
function distinctPins(): SloydDocument {
  const d = pinnedStool();
  const sp = { ...FR, at: 0.6 };
  return ok(roundPinPlan(d, legNamed(d, 'Front left').id, tenonId(d, 'Front left'), { ...sp, depth: depthFor(d, sp) }));
}
const seatedAndKept = (d0: SloydDocument, after: SloydDocument) => {
  for (const n of LEGS) expect(socketed(after, n), n).toBe(true);
  expect(byState(after)).toEqual(byState(d0));
  expect(pinView(after)).toEqual(pinView(d0));
};
/** The seat grouped alone; the instance's path. */
const groupSeat = () => { useStore.setState({ selectedIds: [seatId()] }); s().groupSelected(); return s().doc.instances[0]!.id; };
const groupAll = () => { useStore.setState({ selectedIds: world(s().doc).map((b) => b.id) }); s().groupSelected(); return s().doc.instances[0]!.id; };
/** A plain board added beside the stool; its id. */
const addOther = () => { s().addBoard(); return world(s().doc).find((b) => !LEGS.includes(b.name) && b.name !== 'Seat')!.id; };

describe('T1: an assembly turn of the seat grouped alone carries the legs', () => {
  for (const rot of [90, 270] as const) it(rot + '°', () => {
    const d0 = pinnedStool(); load(d0);
    const inst = groupSeat(); const n = s().past.length;
    s().turnAssembly(inst, rot);
    seatedAndKept(d0, s().doc);
    expect(s().past.length).toBe(n + 1);
  });
});

describe('T2: the whole stool grouped moves rigidly: the edit equals the plain op', () => {
  it('turn 90°', () => {
    load(pinnedStool()); const inst = groupAll(); const before = s().doc;
    s().turnAssembly(inst, 90);
    expect(s().doc).toEqual(turnInstance(before, inst, 90));
  });
  it('mirror', () => {
    load(pinnedStool()); const inst = groupAll(); const before = s().doc;
    s().mirrorAssembly(inst, true);
    expect(s().doc).toEqual(setMirrored(before, inst, true));
  });
});

describe('T3: an assembly mirror of the seat grouped alone keeps every pin with its leg', () => {
  it('one pinned pair', () => {
    const d0 = pinnedStool(); load(d0); const inst = groupSeat(); const n = s().past.length;
    s().mirrorAssembly(inst, true);
    seatedAndKept(d0, s().doc);
    expect(s().past.length).toBe(n + 1);
  });
  it('two distinct pins, all four legs pinned', () => {
    const d0 = distinctPins(); load(d0);
    expect(byState(d0).map((x) => x[1])).toEqual(['pinned', 'pinned', 'pinned', 'pinned']);
    const inst = groupSeat();
    s().mirrorAssembly(inst, true);
    seatedAndKept(d0, s().doc);
  });
});

describe('T4: a linked seat\'s own mirror', () => {
  /** Two stools, the second a duplicate 30" over, their seats linked (one Shape). */
  const twoStools = (d0: SloydDocument) => {
    load(d0);
    const all = world(s().doc).map((b) => b.id);
    s().duplicateBoards(all);
    const dup = [...s().selectedIds];
    const box = partsBounds(world(s().doc).filter((b) => dup.includes(b.id)))!;
    s().moveGroupTo(dup, [box.min[0] + 30, box.min[1], box.min[2]], [true, false, false]);
    const seats = world(s().doc).filter((b) => b.name.startsWith('Seat')).map((b) => b.id);
    s().linkBoards(seats);
    return seats as [string, string];
  };
  const statesOf = (doc: SloydDocument) => byStateAll(doc);
  // Not followed (the store's comment): the Shape's one row set cannot serve a mirrored user and an unmirrored one.
  it('both stools over their legs: the plain mirror, the partner untouched', () => {
    const [a] = twoStools(distinctPins()); const linked = s().doc;
    s().mirrorLinkedPart(a, true);
    const after = statesOf(s().doc);
    expect(after.filter(([n]) => String(n).endsWith('(1)'))).toEqual(statesOf(linked).filter(([n]) => String(n).endsWith('(1)')));
    expect(after.filter(([n]) => !String(n).endsWith('(1)')).map((x) => x[1])).toEqual(['misaligned', 'misaligned', 'misaligned', 'misaligned']);
  });
  it('a partner over no legs: the re-bore is refused and nothing is half-written (the plain mirror)', () => {
    const d0 = distinctPins(); load(d0);
    const other = addOther(); s().linkBoards([seatId(), other]);
    const before = s().doc;
    s().mirrorLinkedPart(seatId(), true);
    const rows = (doc: SloydDocument) => seatOf(doc).holes.map((r) => [r.id, r.pinAcross ?? null, r.pinFrom ?? null]);
    expect(rows(s().doc)).toEqual(rows(before));
  });
});

describe('T5: mirrored and back again', () => {
  it('as before the first mirror', () => {
    const d0 = distinctPins(); load(d0); const inst = groupSeat();
    s().mirrorAssembly(inst, true);
    s().mirrorAssembly(inst, false);
    seatedAndKept(d0, s().doc);
  });
});

// A turn leaves a leg's WORLD lean as it was (measured), so only the mirror guards `seatsOnly`; the turn is kept as a no-op check.
describe('T5b: a leg reflected or turned alone is not followed (fu 1120 (c), seatsOnly)', () => {
  for (const op of ['mirror', 'turn'] as const) it(op, () => {
    load(pinnedStool());
    useStore.setState({ selectedIds: [legNamed(s().doc, 'Front right').id] }); s().groupSelected();
    const inst = s().doc.instances[0]!.id; const before = s().doc;
    if (op === 'mirror') { s().mirrorAssembly(inst, true); expect(s().doc).toEqual(setMirrored(before, inst, true)); }
    else { s().turnAssembly(inst, 90); expect(s().doc).toEqual(turnInstance(before, inst, 90)); }
  });
});

/** Every plain board added beside the stool, in order. */
const others = () => world(s().doc).filter((b) => !LEGS.includes(b.name) && b.name !== 'Seat');
/** The seat's world box (its min and max corners). */
const seatBox = () => partsBounds([seatOf(s().doc)])!;
/** Place an added board (not a seat: its typed move follows nothing) by its world min x, below the stool. */
const placeAt = (id: string, minX: number) => s().updateBoards([id], { position: [minX, 0, 30] } as Partial<Board>);
const sizeX = (id: string) => { const b = partsBounds([world(s().doc).find((w) => w.id === id)!])!; return b.max[0] - b.min[0]; };

describe('T6: a Move of the seat grouped alone (the instance selected) carries the legs', () => {
  it('moveGroupTo +1" x', () => {
    const d0 = pinnedStool(); load(d0); const inst = groupSeat(); const n = s().past.length;
    const b = seatBox();
    s().moveGroupTo([inst], [b.min[0] + 1, b.min[1], b.min[2]], [true, false, false]);
    expect(seatBox().min[0]).toBeCloseTo(b.min[0] + 1, 9);
    seatedAndKept(d0, s().doc);
    expect(s().past.length).toBe(n + 1);
  });
});

describe('T8: Align carries the legs (a plain seat, and the seat grouped alone)', () => {
  for (const grouped of [false, true]) it(grouped ? 'grouped' : 'plain', () => {
    const d0 = pinnedStool(); load(d0); const other = addOther();
    placeAt(other, seatBox().min[0] + 0.25);
    const item = grouped ? groupSeat() : seatId(); const n = s().past.length;
    useStore.setState({ selectedIds: [other, item] });
    const x0 = seatBox().min[0];
    expect(s().alignItems(0, 'min')).toBeNull();
    expect(seatBox().min[0]).toBeCloseTo(x0 + 0.25, 9);
    seatedAndKept(d0, s().doc);
    expect(s().past.length).toBe(n + 1);
  });
});

describe('T9: distribute and space carry the legs', () => {
  it('distribute: the seat between two boards, its equal-gap place 1/4" over', () => {
    const d0 = pinnedStool(); load(d0); s().addBoard(); s().addBoard(); const [a, b] = others().map((o) => o.id) as [string, string];
    const box = seatBox();
    placeAt(a, box.min[0] - 1 - sizeX(a)); placeAt(b, box.max[0] + 1.5);
    useStore.setState({ selectedIds: [a, seatId(), b] });
    expect(s().distributeItems(0)).toBeNull();
    expect(seatBox().min[0]).toBeCloseTo(box.min[0] + 0.25, 9);
    seatedAndKept(d0, s().doc);
  });
  it('space: a 3/4" gap where there was 1"', () => {
    const d0 = pinnedStool(); load(d0); const a = addOther();
    const box = seatBox(); placeAt(a, box.min[0] - 1 - sizeX(a));
    useStore.setState({ selectedIds: [a, seatId()] });
    expect(s().spaceItems(0, 'gap', 0.75)).toBeNull();
    expect(seatBox().min[0]).toBeCloseTo(box.min[0] - 0.25, 9);
    seatedAndKept(d0, s().doc);
  });
});

describe('T10: Align of the whole stool (every part moves, by different deltas)', () => {
  it('one undo entry, no throw; every leg seated and pinned at its new place', () => {
    load(pinnedStool()); const ids = world(s().doc).map((b) => b.id); const n = s().past.length;
    useStore.setState({ selectedIds: ids }); const before = s().doc;
    s().alignItems(0, 'min');
    expect(s().past.length).toBe(n + 1);
    // Every part's own min x set to the first's: the legs move under the seat, so its sockets no longer follow them.
    const after = s().doc;
    // The legs moved too: the seat follow re-bores each row at its leg's new place (as a typed move of the seat would), and
    // every pin stays with its leg. A leg it could not seat would be left (skipped, never refused).
    for (const x of LEGS) expect(socketed(after, x), x).toBe(true);
    expect(byState(after)).toEqual(byState(before));
    expect(after).not.toBe(before);
  });
});

describe('T11: a gesture runs no follow (a gizmo drag of the grouped seat)', () => {
  it('moveGroupTo inside a gesture leaves the legs unseated, as for a plain seat', () => {
    load(pinnedStool()); const inst = groupSeat(); const b = seatBox();
    s().beginGesture();
    s().moveGroupTo([inst], [b.min[0] + 1, b.min[1], b.min[2]], [true, false, false]);
    s().endGesture();
    for (const n of LEGS) expect(socketed(s().doc, n), n).toBe(false);
  });
});

describe('T12: the plain fold is untouched when no seat moves (a free board aligned)', () => {
  it('equals translateItems', () => {
    load(pinnedStool()); s().addBoard(); s().addBoard(); const [a, b] = others().map((o) => o.id) as [string, string];
    placeAt(a, 40); placeAt(b, 41.5);
    useStore.setState({ selectedIds: [a, b] }); const before = s().doc;
    const d = (world(before).find((w) => w.id === a)!.position[0]) - (world(before).find((w) => w.id === b)!.position[0]);
    s().alignItems(0, 'min');
    expect(s().doc).toEqual(translateItems(before, [b], [d, 0, 0]));
  });
});

describe('T13: a refused re-bore writes no pin side (final review): the copy that did not move keeps its pins', () => {
  it('the seat grouped alone, the legs and it duplicated 30" over, the first copy turned 90°', () => {
    load(pinnedStool()); const i1 = groupSeat();
    const legIds = LEGS.map((n) => legNamed(s().doc, n).id);
    s().duplicateBoards([...legIds, i1]);
    const copies = [...s().selectedIds];
    const covered = world(s().doc).filter((b) => isCovered(b.id, new Set(copies)));
    const box = partsBounds(covered)!;
    s().moveGroupTo(copies, [box.min[0] + 30, box.min[1], box.min[2]], [true, false, false]);
    const i2 = copies.find((id) => s().doc.instances.some((x) => x.id === id))!;
    const copyStates = (doc: SloydDocument) => {
      const w = world(doc);
      return tenonJoints(flatDocument(doc)).filter((j) => w[j.b]!.id.startsWith(i2 + '/')).map((j) => {
        const a = w[j.a]!, b = w[j.b]!;
        const t = tenonsOf(a).find((x) => x.id === j.tenon)!, r = b.holes.find((x) => x.id === j.row)!;
        return roundPin(a, t, b, r)?.state ?? null;
      }).filter((x) => x !== null);
    };
    const before = copyStates(s().doc);
    expect(before).toEqual(['pinned', 'pinned']);
    s().turnAssembly(i1, 90);
    expect(copyStates(s().doc)).toEqual(before);
  });
});

describe('T14: a seat moved exactly along its one leg\'s axis re-fits the fitted tenon (final review)', () => {
  it('the follow runs although the row stays coaxial', () => {
    const d = stoolDocument(); load(d);
    s().deleteBoards(['Front left', 'Back left', 'Back right'].map((n) => legNamed(s().doc, n).id));
    const bored = bore(s().doc); load(bored);
    const leg0 = legNamed(bored, 'Front right'), seat0 = seatOf(bored), row0 = rowOf(bored, leg0);
    expect(fittedTop(seat0, leg0, row0.diameter, bored.units, row0.taper)).toBe(true);
    const u = leanMap(leg0)!.applyDir([0, 1, 0]); const k = 0.5 / Math.hypot(u[0], u[1], u[2]);
    const p = seat0.position.map((v, i) => v + k * u[i]!) as [number, number, number];
    s().updateBoards([seat0.id], { position: p } as Partial<Board>);
    const after = s().doc, leg1 = legNamed(after, 'Front right'), seat1 = seatOf(after), row1 = rowOf(after, leg1);
    expect(fittedTop(seat1, leg1, row1.diameter, after.units, row1.taper)).toBe(true);
    expect(leg1.length).toBeGreaterThan(leg0.length);
  });
});
