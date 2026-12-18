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
import { followSocketPins, roundPinPlan, roundPinView, type RoundPinSpec } from '../document/roundPinPlan';
import { useStore } from './store';
import { axisFrame } from '../document/geometry';

/**
 * fu 1120 (a) (stale-turn pins spec, `docs/superpowers/specs/2026-12-18-sloyd-stale-turn-pins-design.md`): Bore leg sockets
 * again on a seat whose sockets went stale by a TURN keeps every pin with its LEG (D1): the pin re-planned from the tenon
 * line, a stray row half cleared, Q1 (b)'s seated `half` pair mended. Helpers copied from `store.seatTurns.test.ts`.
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

const STOOL3: SloydDocument = JSON.parse("{\"version\":76,\"name\":\"fu 1118 check: rebore pins\",\"units\":{\"display\":\"imperial-fractional\",\"precision\":16},\"stock\":{\"kerf\":0.125,\"glueWidth\":0.125,\"glueLength\":1},\"guides\":[],\"views\":[],\"dimensions\":[],\"boards\":[{\"id\":\"id_mxs09w5e_3\",\"name\":\"Leg 1\",\"position\":[-0.8380823937806765,-0.7968553673393401,2.8593940984649415],\"rotation\":0,\"length\":18.75,\"width\":1.5,\"thickness\":1.5,\"posture\":\"upright\",\"grain\":\"length\",\"material\":\"oak\",\"cuts\":[],\"angleCuts\":[{\"id\":\"id_mxs09w5e_4\",\"kind\":\"miter\",\"face\":\"length\",\"from\":\"min\",\"along\":\"thickness\",\"alongFrom\":\"min\",\"points\":[[0,0.42915918017141186],[1.5,0.053052805705185335]]},{\"id\":\"id_mxs09w5f_5\",\"kind\":\"miter\",\"face\":\"length\",\"from\":\"max\",\"along\":\"thickness\",\"alongFrom\":\"min\",\"points\":[[0,0.021379898220864266],[1.5,0.39748627268709075]]}],\"holes\":[],\"curves\":[],\"profiles\":[],\"bands\":[],\"cornerRule\":\"long\",\"hardware\":[],\"lean\":{\"x\":0.19438030913771848,\"z\":0.15838444032453627,\"face\":\"thickness\"},\"tenons\":[{\"id\":\"id_mxs0ahkv_i\",\"end\":\"max\",\"diameter\":1,\"length\":2,\"pinDiameter\":0.3125,\"pinAt\":0.75,\"pinAcross\":\"width\",\"pinTurn\":-38.32113544811831,\"pinTilt\":8.83727852170492}]},{\"id\":\"id_mxs09w5f_7\",\"name\":\"Leg 2\",\"position\":[-3.849376140876367,-0.6066595836868345,-2.542136642966605],\"rotation\":0,\"length\":18.5625,\"width\":1.5,\"thickness\":1.5,\"posture\":\"upright\",\"grain\":\"length\",\"material\":\"oak\",\"cuts\":[],\"angleCuts\":[{\"id\":\"id_mxs09w5f_8\",\"kind\":\"miter\",\"face\":\"length\",\"from\":\"min\",\"along\":\"width\",\"alongFrom\":\"min\",\"points\":[[0,0.005158860798617198],[1.5,0.33746481847146964]]},{\"id\":\"id_mxs09w5f_9\",\"kind\":\"miter\",\"face\":\"length\",\"from\":\"max\",\"along\":\"width\",\"alongFrom\":\"min\",\"points\":[[0,0.37698409225977564],[1.5,0.04467813458692323]]}],\"holes\":[],\"curves\":[],\"profiles\":[],\"bands\":[],\"cornerRule\":\"long\",\"hardware\":[],\"lean\":{\"x\":-0.19438030913771848,\"z\":-0.10627828083501109,\"face\":\"width\"},\"tenons\":[{\"id\":\"id_mxs0ahkv_j\",\"end\":\"max\",\"diameter\":1,\"length\":1.96875,\"pinDiameter\":0.25,\"pinAt\":0.703125,\"pinAcross\":\"width\",\"pinTurn\":-29.249291793907812,\"pinTilt\":10.939888804287605}]},{\"id\":\"id_mxs09w5f_b\",\"name\":\"Leg 3\",\"position\":[2.3493761408763647,-0.6066595836868345,-2.542136642966606],\"rotation\":0,\"length\":18.5625,\"width\":1.5,\"thickness\":1.5,\"posture\":\"upright\",\"grain\":\"length\",\"material\":\"oak\",\"cuts\":[],\"angleCuts\":[{\"id\":\"id_mxs09w5f_c\",\"kind\":\"miter\",\"face\":\"length\",\"from\":\"min\",\"along\":\"width\",\"alongFrom\":\"min\",\"points\":[[0,0.33746481847146964],[1.5,0.005158860798617198]]},{\"id\":\"id_mxs09w5f_d\",\"kind\":\"miter\",\"face\":\"length\",\"from\":\"max\",\"along\":\"width\",\"alongFrom\":\"min\",\"points\":[[0,0.04467813458692323],[1.5,0.37698409225977564]]}],\"holes\":[],\"curves\":[],\"profiles\":[],\"bands\":[],\"cornerRule\":\"long\",\"hardware\":[],\"lean\":{\"x\":0.19438030913771848,\"z\":-0.10627828083501116,\"face\":\"width\"},\"tenons\":[{\"id\":\"id_mxs0ahkv_k\",\"end\":\"max\",\"diameter\":1,\"length\":1.96875,\"pinDiameter\":0.25,\"pinAt\":0.703125,\"pinAcross\":\"width\",\"pinTurn\":29.249291793907844,\"pinTilt\":-10.939888804287552}]},{\"id\":\"id_mxs09w5g_e\",\"name\":\"Seat\",\"position\":[-8,16,-8],\"rotation\":0,\"length\":16,\"width\":17,\"thickness\":1.75,\"posture\":\"flat\",\"grain\":\"length\",\"material\":\"oak\",\"cuts\":[],\"angleCuts\":[],\"holes\":[{\"face\":\"thickness\",\"from\":\"max\",\"diameter\":1,\"depth\":\"through\",\"along\":\"length\",\"alongFrom\":\"min\",\"station\":7.951404922715571,\"count\":1,\"pitch\":0,\"acrossFrom\":\"max\",\"inset\":4.358430952586167,\"tiltAlong\":0.19438030913771837,\"tiltAcross\":-0.15838444032453652,\"id\":\"id_mxs0ahkw_l\",\"pinDiameter\":0.3125,\"pinAt\":1.25,\"pinAcross\":\"width\",\"pinFrom\":\"max\",\"pinDepth\":5.0625},{\"face\":\"thickness\",\"from\":\"max\",\"diameter\":1,\"depth\":\"through\",\"along\":\"length\",\"alongFrom\":\"min\",\"station\":4.860612535367643,\"count\":1,\"pitch\":0,\"acrossFrom\":\"min\",\"inset\":6.185986991461268,\"tiltAlong\":-0.19438030913771892,\"tiltAcross\":-0.10627828083501135,\"id\":\"id_mxs0ahkw_m\",\"pinDiameter\":0.25,\"pinAt\":1.265625,\"pinAcross\":\"length\",\"pinFrom\":\"min\",\"pinDepth\":5.5},{\"face\":\"thickness\",\"from\":\"max\",\"diameter\":1,\"depth\":\"through\",\"along\":\"length\",\"alongFrom\":\"max\",\"station\":4.860612535367645,\"count\":1,\"pitch\":0,\"acrossFrom\":\"min\",\"inset\":6.1859869914612675,\"tiltAlong\":-0.19438030913771892,\"tiltAcross\":-0.10627828083501135,\"id\":\"id_mxs0ahkw_n\",\"pinDiameter\":0.25,\"pinAt\":1.265625,\"pinAcross\":\"length\",\"pinFrom\":\"max\",\"pinDepth\":5.5}],\"curves\":[],\"profiles\":[],\"bands\":[],\"cornerRule\":\"long\",\"hardware\":[]}],\"instances\":[],\"definitions\":[],\"shapes\":[],\"materials\":[],\"bandTypes\":[{\"name\":\"Iron-on veneer\",\"thickness\":0,\"lengthAllowance\":0.5,\"id\":\"band-iron-on\",\"kind\":\"tape\",\"tapeWidth\":0.875,\"pricePerFoot\":0.35}],\"hardwareTypes\":[],\"hardware\":[]}");

/** The seat turned WITHOUT the follow: rotation written raw (a save from before fu 1117). */
const stale = (d0: SloydDocument, rot: number) => mapWorld(d0, (ws) => ws.map((b) => (b.name === 'Seat' ? { ...b, rotation: rot as Board['rotation'] } : b)));
/** The tenon's pin as stored, angles compared to 1e-9 (the writer recomputes them, fu 1118 test 1). */
const expectSameTenonPin = (after: SloydDocument, d0: SloydDocument, n: string) => {
  const { pinTurn: u1, pinTilt: l1, ...x1 } = pinKeys(builtTenons(legNamed(after, n))[0]!) as Record<string, number>;
  const { pinTurn: u0, pinTilt: l0, ...x0 } = pinKeys(builtTenons(legNamed(d0, n))[0]!) as Record<string, number>;
  expect(x1, n).toEqual(x0);
  expect(u1 ?? 0, n).toBeCloseTo(u0 ?? 0, 9);
  expect(l1 ?? 0, n).toBeCloseTo(l0 ?? 0, 9);
};
const press = () => expect(s().boreLegSockets(seatId(), 1, true)).toBeNull();
/** All four legs pinned: the diagonal closure, then Front left's. */
function allPinned(): SloydDocument {
  const d = pinnedStool();
  return ok(roundPinPlan(d, legNamed(d, 'Front left').id, tenonId(d, 'Front left'), { ...FR, depth: depthFor(d, FR) }));
}
/** The stool bored and tenoned, its legs UNLINKED, Front right alone pinned. */
function lonePin(): SloydDocument {
  load(bore(stoolDocument()));
  s().unlinkBoards(world(s().doc).filter((b) => LEGS.includes(b.name)).map((b) => b.id));
  const d = s().doc;
  return ok(roundPinPlan(d, legNamed(d, 'Front right').id, tenonId(d, 'Front right'), { ...FR, depth: depthFor(d, FR) }));
}
const noPin = (doc: SloydDocument, n: string) => {
  expect(pinKeys(builtTenons(legNamed(doc, n))[0]!), n).toEqual({});
  expect(pinsOf(doc, n).row, n).toEqual({});
};

describe('T1: the diagonal closure, a stale quarter turn, Bore leg sockets again', () => {
  for (const rot of [90, 270]) {
    it(`${rot}°: Front right and Back left pinned as before on their legs, Front left and Back right carry no pin; one undo`, () => {
      const d0 = pinnedStool();
      const st = stale(d0, rot);
      load(st);
      press();
      const after = s().doc;
      expect(byState(after)).toEqual([['Front right', 'pinned'], ['Back left', 'pinned']]);
      for (const n of ['Front right', 'Back left']) {
        expectSameTenonPin(after, d0, n);
        expect(pinWorldSide(after, n), n).toEqual(pinWorldSide(d0, n));
      }
      for (const n of ['Front left', 'Back right']) noPin(after, n);
      expect(s().past).toHaveLength(1);
      s().undo();
      expect(s().doc).toBe(st);
    });
  }
});

describe('T2: all four legs pinned, a stale quarter turn: every pin stays where its leg has it', () => {
  for (const rot of [90, 270]) {
    it(`${rot}°: all pinned, every tenon's pin unchanged, each entering from the same world side`, () => {
      const d0 = allPinned();
      load(stale(d0, rot));
      press();
      const after = s().doc;
      expect(byState(after)).toEqual(LEGS.map((n) => [n, 'pinned']));
      for (const n of LEGS) {
        expectSameTenonPin(after, d0, n);
        expect(pinWorldSide(after, n), n).toEqual(pinWorldSide(d0, n));
      }
    });
  }
});

describe('T3: the three-legged stool, a stale turn: no old row pairs, the new rows take the pins; the press names the old rows (fu 1121)', () => {
  for (const rot of [90, 180, 270]) {
    it(`${rot}°: every leg pinned on a new row, stopped, its tenon's pin unchanged; the old rows untouched (non-goal)`, () => {
      load(STOOL3);
      press();
      const d0 = s().doc;
      const LEGS3 = ['Leg 1', 'Leg 2', 'Leg 3'];
      const old = seatOf(d0).holes;
      load(stale(d0, rot));
      // fu 1121: the old rows stay (non-goal: the button deletes none), and its note now counts them.
      expect(s().boreLegSockets(seatId(), 1, true)).toEqual({ note: '3 old sockets serve no leg: see their notes in Holes.' });
      const after = s().doc;
      expect(byState(after)).toEqual(LEGS3.map((n) => [n, 'pinned']));
      for (const n of LEGS3) {
        expectSameTenonPin(after, d0, n);
        expect(pinWorldSide(after, n), n).toEqual(pinWorldSide(d0, n));
        const row = rowOf(after, legNamed(after, n));
        expect(old.some((r) => r.id === row.id), n).toBe(false);
        expect(row.pinDepth, n).toBeDefined(); // the pool was stopped (D5)
      }
      for (const r of old) expect(seatOf(after).holes.find((x) => x.id === r.id)).toEqual(r);
    });
  }
});

describe('T5: the old route in the UI (the seat grouped alone, the assembly turned 90°) no longer goes stale (fu 1120 (b)); the button after it changes nothing', () => {
  // fu 1120 (b) closed this route: the assembly's turn now carries the legs (the seat follow), so no leg is left stale and
  // pressing the button afterwards keeps every pin with its leg (as T1's outcome, reached in one step).
  it('as T1', () => {
    const d0 = pinnedStool();
    load(d0);
    useStore.setState({ selectedIds: [seatId()] });
    s().groupSelected();
    const inst = s().doc.instances[0]!;
    s().turnAssembly(inst.id, 90);
    expect(LEGS.every((n) => socketed(s().doc, n))).toBe(true);
    // Nothing is left for the button: staleLegPins' own path is covered from raw stale documents (T1, T6).
    const followed = s().doc;
    press();
    expect(s().doc).toEqual(followed);
    const after = s().doc;
    expect(byState(after)).toEqual([['Front right', 'pinned'], ['Back left', 'pinned']]);
    for (const n of ['Front right', 'Back left']) {
      expectSameTenonPin(after, d0, n);
      expect(pinWorldSide(after, n), n).toEqual(pinWorldSide(d0, n));
    }
    for (const n of ['Front left', 'Back right']) noPin(after, n);
  });
});

describe('T6: Q1 (b), a stale half turn with one leg pinned: every leg still seated', () => {
  it('180°: before the button the signature (two halves); after it Front right pinned on its leg, Back left no pin', () => {
    const d0 = lonePin();
    const st = stale(d0, 180);
    load(st);
    expect(LEGS.every((n) => socketed(st, n))).toBe(true);
    expect(byState(st)).toEqual([['Front right', 'half'], ['Back left', 'half']]);
    press();
    const after = s().doc;
    expect(byState(after)).toEqual([['Front right', 'pinned']]);
    expectSameTenonPin(after, d0, 'Front right');
    expect(pinWorldSide(after, 'Front right')).toEqual(pinWorldSide(d0, 'Front right'));
    noPin(after, 'Back left');
    expect(s().past).toHaveLength(1);
  });

  it('a lone half without the signature (Front right\'s row pin stripped, nothing turned) is left alone: the button changes nothing', () => {
    const d0 = lonePin();
    const fr = rowOf(d0, legNamed(d0, 'Front right'));
    const { pinDiameter: _d, pinAt: _a, pinAcross: _c, pinFrom: _f, pinDepth: _p, pegMaterial: _w, ...bare } = fr;
    const lone = mapWorld(d0, (ws) => ws.map((b) => (b.name === 'Seat' ? { ...b, holes: b.holes.map((r) => (r.id === fr.id ? bare : r)) } : b)));
    load(lone);
    expect(byState(lone)).toEqual([['Front right', 'half']]);
    press();
    expect(s().doc).toBe(lone);
  });
});

describe('T7: nothing pinned', () => {
  it('a stale quarter turn of an unpinned stool: the button\'s document is exactly the re-bore\'s (fu 1118\'s follow on socketDoc\'s)', () => {
    const st = stale(bore(stoolDocument()), 90);
    load(st);
    press();
    expect(s().doc).toEqual(followSocketPins(st, bore(st)));
    expect(s().past).toHaveLength(1);
  });
});

describe('scope (final review, Important 1): the pass touches only the pressed seat', () => {
  it('two stools: Q1 (b)\'s stool B beside an unpinned, bored stool A; pressing Bore on Seat A changes nothing; on Seat B mends B', () => {
    let d = lonePin();
    d = stale(d, 180);
    const a = bore(stoolDocument());
    const extra = world(a).map(({ shape: _s, ...b }) => ({ ...b, id: `${b.id}_A`, name: `${b.name} A`, position: [b.position[0] + 200, b.position[1], b.position[2]] as Board['position'] }));
    d = { ...d, boards: [...d.boards, ...extra] };
    load(d);
    const seatA = world(d).find((b) => b.name === 'Seat A')!;
    expect(s().boreLegSockets(seatA.id, 1, true)).toBeNull();
    expect(s().doc).toBe(d);
    expect(s().past).toHaveLength(0);
    press();
    expect(byState(s().doc)).toEqual([['Front right', 'pinned']]);
    expect(world(s().doc).find((b) => b.name === 'Seat A')).toEqual(seatA);
  });
});

describe('D4: a stale row still on its leg\'s line keeps its own side (fu 1118\'s case, a pin entered from the FAR edge)', () => {
  it('the three-legged stool\'s Leg 1 pinned (stopped) from the far face, the seat thickened under a gesture, Bore again: still the far face', () => {
    load(STOOL3);
    press();
    let d = s().doc;
    const leg1 = legNamed(d, 'Leg 1'), t1 = tenonId(d, 'Leg 1');
    const v = roundPinView(d, leg1.id, t1)!;
    const near = v.stored!;
    const farSide = v.sides.find((x) => x.across === near.across && x.from !== near.from)!;
    d = ok(roundPinPlan(d, leg1.id, t1, { ...near, from: farSide.from, depth: farSide.stoppedLength }));
    expect(byState(d)).toEqual([['Leg 1', 'pinned'], ['Leg 2', 'pinned'], ['Leg 3', 'pinned']]);
    const want = rowOf(d, legNamed(d, 'Leg 1')).pinFrom;
    expect(want).toBe(farSide.from);
    load(d);
    s().beginGesture();
    s().updateBoard(seatId(), { thickness: seatOf(d).thickness + 0.25 });
    s().endGesture();
    expect(socketed(s().doc, 'Leg 1')).toBe(false);
    press();
    const after = s().doc;
    expect(byState(after)).toEqual([['Leg 1', 'pinned'], ['Leg 2', 'pinned'], ['Leg 3', 'pinned']]);
    expect(rowOf(after, legNamed(after, 'Leg 1')).pinFrom).toBe(want);
    expect(pinWorldSide(after, 'Leg 1')).toEqual(pinWorldSide(d, 'Leg 1'));
    expectSameTenonPin(after, d, 'Leg 1');
  });
});
