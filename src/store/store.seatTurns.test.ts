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

  // Reversed by fu 1120 (c) (leg turns spec D2, Q1 (b)); its own tests: store.legTurns.test.ts. A linked leaning leg's Turn is
  // refused, nothing written; its move carries its socket in the same edit.
  it('test 5 (fu 1120 (c)): a linked leg\'s Turn is refused; its move is followed', () => {
    const d0 = pinnedStool();
    load(d0);
    const fr = legNamed(d0, 'Front right');
    expect(s().updateBoard(fr.id, { rotation: 90 })).toBe('Front right shares its lean with Back left (linked): unlink it to turn it alone.');
    expect(s().doc).toBe(d0);
    s().updateBoard(fr.id, { position: [fr.position[0] + 0.5, fr.position[1], fr.position[2]] });
    expect(socketed(s().doc, 'Front right')).toBe(true);
    expect(seatOf(s().doc)).not.toBe(seatOf(d0));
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

describe('a three-legged stool, its linked legs one pin closure: two turns in a row (browser check row 5)', () => {
  // fu 1118's browser-check stool (`reborePins.test.ts`, its Seat widened, Leg 1 stale), sockets bored again; Legs 2 and 3 share
  // one pin closure, so a turned seat's re-pin must remap BOTH rows' sides before planning either ("the pin in two places").
  const STOOL3: SloydDocument = JSON.parse("{\"version\":76,\"name\":\"fu 1118 check: rebore pins\",\"units\":{\"display\":\"imperial-fractional\",\"precision\":16},\"stock\":{\"kerf\":0.125,\"glueWidth\":0.125,\"glueLength\":1},\"guides\":[],\"views\":[],\"dimensions\":[],\"boards\":[{\"id\":\"id_mxs09w5e_3\",\"name\":\"Leg 1\",\"position\":[-0.8380823937806765,-0.7968553673393401,2.8593940984649415],\"rotation\":0,\"length\":18.75,\"width\":1.5,\"thickness\":1.5,\"posture\":\"upright\",\"grain\":\"length\",\"material\":\"oak\",\"cuts\":[],\"angleCuts\":[{\"id\":\"id_mxs09w5e_4\",\"kind\":\"miter\",\"face\":\"length\",\"from\":\"min\",\"along\":\"thickness\",\"alongFrom\":\"min\",\"points\":[[0,0.42915918017141186],[1.5,0.053052805705185335]]},{\"id\":\"id_mxs09w5f_5\",\"kind\":\"miter\",\"face\":\"length\",\"from\":\"max\",\"along\":\"thickness\",\"alongFrom\":\"min\",\"points\":[[0,0.021379898220864266],[1.5,0.39748627268709075]]}],\"holes\":[],\"curves\":[],\"profiles\":[],\"bands\":[],\"cornerRule\":\"long\",\"hardware\":[],\"lean\":{\"x\":0.19438030913771848,\"z\":0.15838444032453627,\"face\":\"thickness\"},\"tenons\":[{\"id\":\"id_mxs0ahkv_i\",\"end\":\"max\",\"diameter\":1,\"length\":2,\"pinDiameter\":0.3125,\"pinAt\":0.75,\"pinAcross\":\"width\",\"pinTurn\":-38.32113544811831,\"pinTilt\":8.83727852170492}]},{\"id\":\"id_mxs09w5f_7\",\"name\":\"Leg 2\",\"position\":[-3.849376140876367,-0.6066595836868345,-2.542136642966605],\"rotation\":0,\"length\":18.5625,\"width\":1.5,\"thickness\":1.5,\"posture\":\"upright\",\"grain\":\"length\",\"material\":\"oak\",\"cuts\":[],\"angleCuts\":[{\"id\":\"id_mxs09w5f_8\",\"kind\":\"miter\",\"face\":\"length\",\"from\":\"min\",\"along\":\"width\",\"alongFrom\":\"min\",\"points\":[[0,0.005158860798617198],[1.5,0.33746481847146964]]},{\"id\":\"id_mxs09w5f_9\",\"kind\":\"miter\",\"face\":\"length\",\"from\":\"max\",\"along\":\"width\",\"alongFrom\":\"min\",\"points\":[[0,0.37698409225977564],[1.5,0.04467813458692323]]}],\"holes\":[],\"curves\":[],\"profiles\":[],\"bands\":[],\"cornerRule\":\"long\",\"hardware\":[],\"lean\":{\"x\":-0.19438030913771848,\"z\":-0.10627828083501109,\"face\":\"width\"},\"tenons\":[{\"id\":\"id_mxs0ahkv_j\",\"end\":\"max\",\"diameter\":1,\"length\":1.96875,\"pinDiameter\":0.25,\"pinAt\":0.703125,\"pinAcross\":\"width\",\"pinTurn\":-29.249291793907812,\"pinTilt\":10.939888804287605}]},{\"id\":\"id_mxs09w5f_b\",\"name\":\"Leg 3\",\"position\":[2.3493761408763647,-0.6066595836868345,-2.542136642966606],\"rotation\":0,\"length\":18.5625,\"width\":1.5,\"thickness\":1.5,\"posture\":\"upright\",\"grain\":\"length\",\"material\":\"oak\",\"cuts\":[],\"angleCuts\":[{\"id\":\"id_mxs09w5f_c\",\"kind\":\"miter\",\"face\":\"length\",\"from\":\"min\",\"along\":\"width\",\"alongFrom\":\"min\",\"points\":[[0,0.33746481847146964],[1.5,0.005158860798617198]]},{\"id\":\"id_mxs09w5f_d\",\"kind\":\"miter\",\"face\":\"length\",\"from\":\"max\",\"along\":\"width\",\"alongFrom\":\"min\",\"points\":[[0,0.04467813458692323],[1.5,0.37698409225977564]]}],\"holes\":[],\"curves\":[],\"profiles\":[],\"bands\":[],\"cornerRule\":\"long\",\"hardware\":[],\"lean\":{\"x\":0.19438030913771848,\"z\":-0.10627828083501116,\"face\":\"width\"},\"tenons\":[{\"id\":\"id_mxs0ahkv_k\",\"end\":\"max\",\"diameter\":1,\"length\":1.96875,\"pinDiameter\":0.25,\"pinAt\":0.703125,\"pinAcross\":\"width\",\"pinTurn\":29.249291793907844,\"pinTilt\":-10.939888804287552}]},{\"id\":\"id_mxs09w5g_e\",\"name\":\"Seat\",\"position\":[-8,16,-8],\"rotation\":0,\"length\":16,\"width\":17,\"thickness\":1.75,\"posture\":\"flat\",\"grain\":\"length\",\"material\":\"oak\",\"cuts\":[],\"angleCuts\":[],\"holes\":[{\"face\":\"thickness\",\"from\":\"max\",\"diameter\":1,\"depth\":\"through\",\"along\":\"length\",\"alongFrom\":\"min\",\"station\":7.951404922715571,\"count\":1,\"pitch\":0,\"acrossFrom\":\"max\",\"inset\":4.358430952586167,\"tiltAlong\":0.19438030913771837,\"tiltAcross\":-0.15838444032453652,\"id\":\"id_mxs0ahkw_l\",\"pinDiameter\":0.3125,\"pinAt\":1.25,\"pinAcross\":\"width\",\"pinFrom\":\"max\",\"pinDepth\":5.0625},{\"face\":\"thickness\",\"from\":\"max\",\"diameter\":1,\"depth\":\"through\",\"along\":\"length\",\"alongFrom\":\"min\",\"station\":4.860612535367643,\"count\":1,\"pitch\":0,\"acrossFrom\":\"min\",\"inset\":6.185986991461268,\"tiltAlong\":-0.19438030913771892,\"tiltAcross\":-0.10627828083501135,\"id\":\"id_mxs0ahkw_m\",\"pinDiameter\":0.25,\"pinAt\":1.265625,\"pinAcross\":\"length\",\"pinFrom\":\"min\",\"pinDepth\":5.5},{\"face\":\"thickness\",\"from\":\"max\",\"diameter\":1,\"depth\":\"through\",\"along\":\"length\",\"alongFrom\":\"max\",\"station\":4.860612535367645,\"count\":1,\"pitch\":0,\"acrossFrom\":\"min\",\"inset\":6.1859869914612675,\"tiltAlong\":-0.19438030913771892,\"tiltAcross\":-0.10627828083501135,\"id\":\"id_mxs0ahkw_n\",\"pinDiameter\":0.25,\"pinAt\":1.265625,\"pinAcross\":\"length\",\"pinFrom\":\"max\",\"pinDepth\":5.5}],\"curves\":[],\"profiles\":[],\"bands\":[],\"cornerRule\":\"long\",\"hardware\":[]}],\"instances\":[],\"definitions\":[],\"shapes\":[],\"materials\":[],\"bandTypes\":[{\"name\":\"Iron-on veneer\",\"thickness\":0,\"lengthAllowance\":0.5,\"id\":\"band-iron-on\",\"kind\":\"tape\",\"tapeWidth\":0.875,\"pricePerFoot\":0.35}],\"hardwareTypes\":[],\"hardware\":[]}");
  const states3 = (doc: SloydDocument) => states(doc).map((x) => [x.name, x.state]);
  const side3 = (doc: SloydDocument, n: string) => {
    const seat = seatOf(doc), row = seat.holes.find((r) => isSocketOf(seat, r, legNamed(doc, n)))!;
    const frame = axisFrame(seat), i = frame.findIndex((m) => m.dim === row.pinAcross);
    return [i, (row.pinFrom === 'max' ? 1 : -1) * (frame[i]!.reversed ? -1 : 1)];
  };
  for (const [r1, r2] of [[270, 90], [90, 270], [90, 180], [180, 0]] as const) {
    it(`Turn ${r1}° then ${r2}°: every leg pinned, each pin entering from the same world side`, () => {
      load(STOOL3);
      expect(s().boreLegSockets(seatId(), 1, true)).toBeNull();
      const d0 = s().doc;
      const LEGS3 = ['Leg 1', 'Leg 2', 'Leg 3'];
      expect(states3(d0)).toEqual(LEGS3.map((n) => [n, 'pinned']));
      for (const r of [r1, r2]) {
        s().updateBoard(seatId(), { rotation: r });
        expect(states3(s().doc), `${r}`).toEqual(LEGS3.map((n) => [n, 'pinned']));
        for (const n of LEGS3) expect(side3(s().doc, n), `${r} ${n}`).toEqual(side3(d0, n));
      }
    });
  }
});

describe('a typed seat move does what Bore leg sockets again would (T9a\'s stool, fu 1117)', () => {
  it('the seat LOWERED 1/2" under fitted legs: the follow shortens every leg exactly as the button does after a drag', () => {
    const bored = bore(stoolDocument());
    const seat0 = seatOf(bored);
    const to: Board['position'] = [seat0.position[0], seat0.position[1] - 0.5, seat0.position[2]];
    load(bored);
    s().beginGesture();
    s().updateBoard(seat0.id, { position: to });
    s().endGesture();
    expect(s().boreLegSockets(seat0.id, 1, true)).toBeNull();
    const byButton = s().doc;
    load(bored);
    s().updateBoard(seat0.id, { position: to });
    const byFollow = s().doc;
    expect(s().past).toHaveLength(1);
    for (const n of LEGS) {
      expect(legNamed(byFollow, n).length, n).toBeLessThan(legNamed(bored, n).length);
      expect(legNamed(byFollow, n), n).toEqual(legNamed(byButton, n));
    }
    expect(seatOf(byFollow).holes).toEqual(seatOf(byButton).holes);
  });
});
