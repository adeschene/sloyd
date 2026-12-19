import { describe, expect, it } from 'vitest';
import type { Board, HoleRow, SloydDocument } from '../document/types';
import { flatDocument } from '../document/document';
import { worldParts } from '../document/tree';
import { mapWorld } from '../document/treeEdit';
import { stoolDocument } from '../document/stoolFixture';
import { isSocketOf, partAxis, socketPlan, staleSocketOf } from '../document/legSockets';
import { builtTenons, tenonsOf } from '../document/roundTenons';
import { socketPinFarWall } from '../document/socketPins';
import { roundPin, tenonJoints } from '../document/tenonJoints';
import { roundPinPlan, type RoundPinSpec } from '../document/roundPinPlan';
import { useStore } from './store';
import { partsBounds } from '../document/worldBounds';
import { axisFrame } from '../document/geometry';
import { pivotKeptPosition, worldSlopes } from '../document/lean';
import { turnRefusal } from '../document/document';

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
/** The world axis and sign of the face leg `n`'s socket pin enters from (`axisFrame`, the ONE turn table). */
const pinWorldSide = (doc: SloydDocument, n: string) => {
  const seat = seatOf(doc), row = rowOf(doc, legNamed(doc, n));
  const frame = axisFrame(seat);
  const i = frame.findIndex((m) => m.dim === row.pinAcross);
  return [i, (row.pinFrom === 'max' ? 1 : -1) * (frame[i]!.reversed ? -1 : 1)];
};


const byStateAll = (doc: SloydDocument) => {
  const w = world(doc);
  return tenonJoints(flatDocument(doc)).flatMap((j) => {
    const a = w[j.a]!, b = w[j.b]!;
    const t = tenonsOf(a).find((x) => x.id === j.tenon)!, r = b.holes.find((x) => x.id === j.row)!;
    return t.pinDiameter !== undefined || r.pinDiameter !== undefined ? [[a.name, roundPin(a, t, b, r)?.state ?? null]] : [];
  }).sort((p, q) => String(p[0]).localeCompare(String(q[0])));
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

const views = (d: SloydDocument) => JSON.stringify(pinView(d));
function unlinkedPins(): SloydDocument { load(distinctPins()); s().unlinkBoards([legNamed(s().doc, 'Front right').id]); load(s().doc); return s().doc; }
const near = (a: readonly number[], b: readonly number[]) => a.length === b.length && a.every((v, i) => Math.abs(v - b[i]!) <= 1e-9);
const axisOf = (d: SloydDocument, n: string) => { const a = partAxis(legNamed(d, n)); return [...a.p, ...a.u]; };

const FR_ID = (d: SloydDocument) => legNamed(d, 'Front right').id;
const pinKeysOf = (d: SloydDocument, n: string) => JSON.stringify(pinsOf(d, n));
/** Every leg seated in one current socket, every pinned joint still pinned, every pin where it was (place and world side). */
function carried(d0: SloydDocument, d1: SloydDocument) {
  expect(LEGS.map((n) => [n, socketed(d1, n)])).toEqual(LEGS.map((n) => [n, true]));
  expect(byStateAll(d1)).toEqual(byStateAll(d0));
  expect(views(d1)).toBe(views(d0));
  expect(seatOf(d1).holes.length).toBe(seatOf(d0).holes.length);
}

describe('fu 1120 (c) T2: a linked leaning part\'s Turn is refused (Q1 (b))', () => {
  it('the stool\'s Front right: the sentence, nothing written, no undo entry', () => {
    const d0 = pinnedStool();
    load(d0);
    expect(s().updateBoard(FR_ID(d0), { rotation: 90 })).toBe('Front right shares its lean with Back left (linked): unlink it to turn it alone.');
    expect(s().doc).toBe(d0);
    expect(s().past.length).toBe(0);
  });
  it('turnRefusal: the same turn, a part that does not lean, and a Shape left with one user are not refused', () => {
    const d0 = pinnedStool();
    expect(turnRefusal(d0, [FR_ID(d0)], 0)).toBeNull();
    const flat = JSON.parse(JSON.stringify(d0), (k, v) => (k === 'lean' ? undefined : v)) as SloydDocument;
    expect(turnRefusal(flat, [FR_ID(flat)], 90)).toBeNull();
    const d1 = unlinkedPins(); // Back left's Shape dissolved with its last copy
    expect(turnRefusal(d1, [legNamed(d1, 'Back left').id], 90)).toBeNull();
    // A Shape whose only user is Front right (raw: Back left removed; the loader would dissolve it): nothing else to swing.
    const bl = legNamed(d0, 'Back left').id;
    const lone = { ...d0, boards: d0.boards.filter((b) => b.id !== bl) };
    expect(worldParts(lone).filter((b) => b.shape === legNamed(d0, 'Front right').shape).length).toBe(1);
    expect(turnRefusal(lone, [FR_ID(lone)], 90)).toBeNull();
    expect(turnRefusal(d0, [FR_ID(d0)], 90)).not.toBeNull();
  });
});

describe('fu 1120 (c) T3: an unlinked leaning leg\'s Turn keeps its world splay and its joint', () => {
  for (const r of [90, 180, 270] as const) {
    it(`Front right turned ${r}°: the same axis and lean in the room, seated, every pin where it was, one undo entry`, () => {
      const d0 = unlinkedPins();
      const fr0 = legNamed(d0, 'Front right');
      expect(s().updateBoard(fr0.id, { rotation: r })).toBeUndefined();
      const d1 = s().doc;
      const fr1 = legNamed(d1, 'Front right');
      expect(fr1.rotation).toBe(r);
      expect(near(worldSlopes(fr1), worldSlopes(fr0))).toBe(true);
      expect(near(axisOf(d1, 'Front right'), axisOf(d0, 'Front right'))).toBe(true);
      carried(d0, d1);
      // The seat holds the pin (D3): its row's pin keys are untouched; every other leg's both halves too.
      expect(JSON.stringify(pinsOf(d1, 'Front right').row)).toBe(JSON.stringify(pinsOf(d0, 'Front right').row));
      for (const n of LEGS.slice(1)) expect(pinKeysOf(d1, n)).toBe(pinKeysOf(d0, n));
      expect(s().past.length).toBe(1);
      s().undo();
      expect(s().doc).toBe(d0);
    });
  }
  // A rectangular section spun a quarter turn is re-levelled at the same top height, so its pivot slides along the SAME axis line.
  it('a 1-1/2" × 3" leaning part keeps its axis line through the store\'s turn (its min corner moves)', () => {
    load(stoolDocument());
    s().unlinkBoards([FR_ID(s().doc)]);
    s().updateBoard(FR_ID(s().doc), { width: 3 });
    const d0 = s().doc, b0 = legNamed(d0, 'Front right');
    expect(b0.width).toBe(3);
    for (const r of [90, 180, 270] as const) {
      load(d0);
      s().updateBoard(b0.id, { rotation: r });
      const b1 = legNamed(s().doc, 'Front right');
      const [p0, p1] = [axisOf(d0, 'Front right'), axisOf(s().doc, 'Front right')];
      const u = p0.slice(3), dp = [0, 1, 2].map((i) => p1[i]! - p0[i]!);
      expect(near(p1.slice(3), u)).toBe(true);
      expect(near([dp[1]! * u[2]! - dp[2]! * u[1]!, dp[2]! * u[0]! - dp[0]! * u[2]!, dp[0]! * u[1]! - dp[1]! * u[0]!], [0, 0, 0])).toBe(true);
      if (r === 180) expect(near(p1, p0)).toBe(true);
      expect(near(worldSlopes(b1), worldSlopes(b0))).toBe(true);
      if (r !== 180) expect(near(b1.position, b0.position)).toBe(false);
    }
  });
  it('a leaning leg in a mirrored assembly, and its mirrored copy: every copy keeps its world lean and axis', () => {
    const d = unlinkedPins();
    s().selectBoard(FR_ID(d));
    s().groupSelected();
    const g = s().selectedIds[0]!;
    s().mirrorAssembly(g, true);
    s().copyMirrored(g);
    const d0 = s().doc;
    const frs0 = worldParts(d0).filter((b) => b.name === 'Front right');
    expect(frs0.length).toBe(2);
    const a0 = frs0.map((b) => { const a = partAxis(b); return [...a.p, ...a.u]; });
    for (const r of [90, 180, 270] as const) {
      load(d0);
      expect(s().updateBoard(frs0[0]!.id, { rotation: ((frs0[0]!.rotation + r) % 360) as 0 | 90 | 180 | 270 })).toBeUndefined();
      expect(s().doc).not.toBe(d0);
      const frs1 = worldParts(s().doc).filter((b) => b.name === 'Front right');
      expect(frs1[0]!.rotation).not.toBe(frs0[0]!.rotation);
      frs1.forEach((b, i) => {
        expect(near(worldSlopes(b), worldSlopes(frs0[i]!))).toBe(true);
        const a = partAxis(b);
        expect(near([...a.p, ...a.u], a0[i]!)).toBe(true);
      });
    }
  });
});

describe('fu 1120 (c) T4: a leg\'s own move and mirror carry its joint, in the same edit', () => {
  const nudge = (d: SloydDocument, dx: [number, number, number]) => legNamed(d, 'Front right').position.map((v, i) => v + dx[i]!) as [number, number, number];
  const paths: Record<string, (d: SloydDocument) => void> = {
    'typed X': (d) => s().updateBoard(FR_ID(d), { position: nudge(d, [0.25, 0, 0]) }),
    'typed Z': (d) => s().updateBoard(FR_ID(d), { position: nudge(d, [0, 0, -0.25]) }),
    'moveGroupTo': (d) => { const b = partsBounds([legNamed(d, 'Front right')])!; s().moveGroupTo([FR_ID(d)], [b.min[0] + 0.25, b.min[1], b.min[2]]); },
    // Align needs two items: Front right and Back right (one X range), both moved.
    'Align to a value': (d) => { s().selectBoard(FR_ID(d)); s().toggleSelected(legNamed(d, 'Back right').id); const b = partsBounds([legNamed(d, 'Front right')])!; s().alignItems(0, 'min', { kind: 'value', at: b.min[0] - 0.25 }); },
  };
  for (const [stool, make] of [['linked', distinctPins], ['unlinked', unlinkedPins]] as const) {
    for (const [name, act] of Object.entries(paths)) {
      it(`${stool}, ${name}: seated and pinned with no button, every pin where it was, one undo entry`, () => {
        const d0 = make();
        load(d0);
        act(d0);
        const d1 = s().doc;
        expect(d1).not.toBe(d0);
        expect(legNamed(d1, 'Front right').position).not.toEqual(legNamed(d0, 'Front right').position);
        carried(d0, d1);
        expect(s().past.length).toBe(1);
      });
    }
  }
  // A height move changes a fitted tenon's length: on a linked leg that tenon is on the Shape, shared with a copy that did not move.
  // Measured: the shared tenon's re-fit would differ between the copies, so the group is refused and Front right stays stale (as
  // before fu 1120 (c); the button then says fu 1123's words). Never Back left's tenon moved.
  it('linked, typed Y −1/4": Back left untouched (its tenons, pins and socket); Front right left stale', () => {
    const d0 = distinctPins();
    load(d0);
    s().updateBoard(FR_ID(d0), { position: nudge(d0, [0, -0.25, 0]) });
    const d1 = s().doc;
    expect(d1).not.toBe(d0);
    expect(JSON.stringify(builtTenons(legNamed(d1, 'Back left')))).toBe(JSON.stringify(builtTenons(legNamed(d0, 'Back left'))));
    expect(pinKeysOf(d1, 'Back left')).toBe(pinKeysOf(d0, 'Back left'));
    expect(JSON.stringify(pinView(d1)[2])).toBe(JSON.stringify(pinView(d0)[2]));
    expect(socketed(d1, 'Back left')).toBe(true);
    expect(socketed(d1, 'Front right')).toBe(false);
  });
  it('unlinked, typed Y −1/4": followed and pinned, the leg\'s tenon pin keys unchanged, one undo entry', () => {
    const d0 = unlinkedPins();
    s().updateBoard(FR_ID(d0), { position: nudge(d0, [0, -0.25, 0]) });
    const d1 = s().doc;
    expect(socketed(d1, 'Front right')).toBe(true);
    expect(byStateAll(d1)).toEqual(byStateAll(d0));
    expect(pinsOf(d1, 'Front right').tenon).toEqual(pinsOf(d0, 'Front right').tenon);
    expect(s().past.length).toBe(1);
  });
  it('a gizmo drag (a gesture) is not followed: stale, as before', () => {
    const d0 = distinctPins();
    load(d0);
    s().beginGesture();
    s().updateBoard(FR_ID(d0), { position: nudge(d0, [0.25, 0, 0]) });
    s().endGesture();
    expect(socketed(s().doc, 'Front right')).toBe(false);
    expect(seatOf(s().doc).holes).toBe(seatOf(d0).holes);
  });
  it('moved off the seat: only the move is written', () => {
    const d0 = distinctPins();
    load(d0);
    s().updateBoard(FR_ID(d0), { position: nudge(d0, [-20, 0, 0]) });
    const d1 = s().doc;
    expect(seatOf(d1).holes).toEqual(seatOf(d0).holes);
    for (const n of LEGS) expect(JSON.stringify(builtTenons(legNamed(d1, n)))).toBe(JSON.stringify(builtTenons(legNamed(d0, n))));
  });
  // fu 1120 (c) residue: an assembly's turn now carries its legs, but a lone leg's turn takes its top off the seat (its splay turns
  // with it), so its re-bore refuses and only the turn is written (store.assemblyLegs.test.ts T5).
  it('an assembly\'s turn of a leg grouped alone: its top leaves the seat, so nothing follows: stale, the seat untouched', () => {
    const d = distinctPins();
    load(d);
    s().selectBoard(FR_ID(d));
    s().groupSelected();
    const g = s().selectedIds[0]!;
    const d0 = s().doc;
    s().turnAssembly(g, 90);
    expect(s().doc).not.toBe(d0);
    expect(socketed(s().doc, 'Front right')).toBe(false);
    expect(seatOf(s().doc).holes).toEqual(seatOf(d0).holes);
  });
  it('the whole stool moved rigidly: nothing re-bored', () => {
    const d0 = distinctPins();
    load(d0);
    const all = world(d0).map((b) => b.id);
    const b = partsBounds(world(d0))!;
    s().moveGroupTo(all, [b.min[0] + 1, b.min[1], b.min[2]]);
    expect(seatOf(s().doc).holes).toEqual(seatOf(d0).holes);
    for (const n of LEGS) expect(JSON.stringify(builtTenons(legNamed(s().doc, n)))).toBe(JSON.stringify(builtTenons(legNamed(d0, n))));
  });
  it('a linked leg\'s own mirror: seated and pinned with no button, the pin sides unchanged', () => {
    const d0 = distinctPins();
    load(d0);
    s().mirrorLinkedPart(FR_ID(d0), true);
    const d1 = s().doc;
    expect(LEGS.map((n) => [n, socketed(d1, n)])).toEqual(LEGS.map((n) => [n, true]));
    expect(byStateAll(d1)).toEqual(byStateAll(d0));
    expect(LEGS.map((n) => pinWorldSide(d1, n))).toEqual(LEGS.map((n) => pinWorldSide(d0, n)));
    expect(s().past.length).toBe(1);
  });
});

describe('fu 1120 (c) T5: no re-pin moves the pin of a joint that was pinned going in (D4)', () => {
  /** The measured state: the linked Front right turned the OLD way (its lean turned with it), unfollowed. */
  const turnedOld = (r: 90 | 180 | 270) => {
    const d = distinctPins();
    const id = FR_ID(d);
    return mapWorld(d, (ws) => ws.map((b) => (b.id === id ? { ...b, rotation: r, position: pivotKeptPosition(b, { rotation: r }) } : b)));
  };
  for (const r of [180, 270] as const) {
    it(`a linked Front right turned ${r}° the old way, then Bore leg sockets: Back left's pin is untouched`, () => {
      const d0 = turnedOld(r);
      load(d0);
      s().boreLegSockets(seatId(), 1, true);
      const d1 = s().doc;
      expect(pinKeysOf(d1, 'Back left')).toBe(pinKeysOf(d0, 'Back left'));
      expect(JSON.stringify(pinView(d1)[2])).toBe(JSON.stringify(pinView(d0)[2]));
      expect(byStateAll(d1).find((x) => x[0] === 'Back left')![1]).toBe('pinned');
    });
  }
});
