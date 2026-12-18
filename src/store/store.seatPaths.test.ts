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

describe('T4: a linked seat\'s own mirror keeps every pin with its leg', () => {
  it('as T3', () => {
    const d0 = distinctPins(); load(d0);
    const other = addOther(); s().linkBoards([seatId(), other]);
    const linked = s().doc;
    s().mirrorLinkedPart(seatId(), true);
    seatedAndKept(linked, s().doc);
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

describe('T5b: a leg reflected or turned alone is not followed (fu 1120 (c), seatsOnly)', () => {
  for (const op of ['mirror', 'turn'] as const) it(op, () => {
    load(pinnedStool());
    useStore.setState({ selectedIds: [legNamed(s().doc, 'Front right').id] }); s().groupSelected();
    const inst = s().doc.instances[0]!.id; const before = s().doc;
    if (op === 'mirror') { s().mirrorAssembly(inst, true); expect(s().doc).toEqual(setMirrored(before, inst, true)); }
    else { s().turnAssembly(inst, 90); expect(s().doc).toEqual(turnInstance(before, inst, 90)); }
  });
});
