import { beforeEach, describe, expect, it } from 'vitest';
import type { Board, HoleRow, SloydDocument } from './types';
import { flatDocument } from './document';
import { worldParts } from './tree';
import { mapWorld } from './treeEdit';
import { stoolDocument } from './stoolFixture';
import { isSocketOf, socketPlan } from './legSockets';
import { builtTenons, tenonsOf } from './roundTenons';
import { socketPinFarWall } from './socketPins';
import { roundPin, tenonJoints } from './tenonJoints';
import { followSocketPins, roundPinPlan, roundPinView, type RoundPinSpec } from './roundPinPlan';
import { useStore } from '../store/store';

// fu 1118 (re-bore pins spec): Bore leg sockets again re-pins every pinned joint its re-bore touched, the pin kept on the leg.
const world = (doc: SloydDocument) => worldParts(doc);
const seatOf = (doc: SloydDocument) => world(doc).find((b) => b.name === 'Seat')!;
const legNamed = (doc: SloydDocument, n: string) => world(doc).find((b) => b.name === n)!;
const rowOf = (doc: SloydDocument, leg: Board): HoleRow => seatOf(doc).holes.find((r) => isSocketOf(seatOf(doc), r, leg))!;
const tenonId = (doc: SloydDocument, n: string) => builtTenons(legNamed(doc, n))[0]!.id;
const ok = <D,>(p: D | string | null): D => { if (p === null || typeof p === 'string') throw new Error(String(p)); return p; };
/** Bore leg sockets (tenoning the legs) at `diameter`, as a raw document step (no store, no pins re-pinned). */
function bore(doc: SloydDocument, diameter = 1): SloydDocument {
  const seat = seatOf(doc);
  const p = ok(socketPlan(doc, seat.id, diameter, true));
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
/** The stool, its sockets bored and Front right's closure (Front right + Back left) pinned, stopped. */
function pinnedStool(): SloydDocument {
  const d = bore(stoolDocument());
  return ok(roundPinPlan(d, legNamed(d, 'Front right').id, tenonId(d, 'Front right'), { ...FR, depth: depthFor(d, FR) }));
}
const s = () => useStore.getState();
const load = (doc: SloydDocument) => useStore.setState({ doc, selectedIds: [], openPath: null, hiddenIds: [], past: [], future: [], tool: 'select', grabbed: null, tapeAnchor: null, tapeHover: null, tapeAxis: null, explode: 0, gesturing: false, gestureSnapshotTaken: false });
const pinKeys = (x: object) => Object.fromEntries(Object.entries(x).filter(([k]) => k.startsWith('pin')));
const tenonPin = (doc: SloydDocument, n: string) => pinKeys(builtTenons(legNamed(doc, n))[0]!);
const rowPin = (doc: SloydDocument, n: string) => pinKeys(seatOf(doc).holes.find((r) => r.id === rowIdOf(n))!);
let rowIds = new Map<string, string>();
const rowIdOf = (n: string) => rowIds.get(n)!;

describe('a seat thickness edit, then Bore leg sockets again (spec test 1)', () => {
  beforeEach(() => {
    const d = pinnedStool();
    rowIds = new Map(['Front right', 'Back left'].map((n) => [n, rowOf(d, legNamed(d, n)).id]));
    load(d);
  });

  it('the closure reads pinned with no re-pick, the tenons\' pin keys unchanged, one undo returns the post-edit document', () => {
    const d0 = s().doc;
    expect(states(d0).map((x) => x.state)).toEqual(['pinned', 'pinned']);
    const fr0 = tenonPin(d0, 'Front right'), bl0 = tenonPin(d0, 'Back left');
    // fu 1119: a typed seat edit now carries its legs; a gizmo drag (a gesture) does not, so it still leaves the sockets stale.
    s().beginGesture();
    expect(s().updateBoard(seatOf(d0).id, { thickness: 1.75 })).toBeUndefined();
    s().endGesture();
    const edited = s().doc;
    expect(states(edited)).toEqual([]); // every leg unseated: the sockets are stale
    expect(s().boreLegSockets(seatOf(edited).id, 1, true)).toBeNull();
    const after = s().doc;
    expect(states(after).map((x) => x.state)).toEqual(['pinned', 'pinned']);
    // The pin's place on the leg exactly; its angles recomputed by the writer, so to 1e-9 (float noise in the 14th digit).
    for (const [n, k0] of [['Front right', fr0], ['Back left', bl0]] as const) {
      const k1 = tenonPin(after, n);
      expect(Object.keys(k1).sort()).toEqual(Object.keys(k0).sort());
      for (const key of Object.keys(k0)) {
        if (typeof k0[key] === 'number') expect(k1[key] as number).toBeCloseTo(k0[key] as number, 9);
        else expect(k1[key]).toBe(k0[key]);
      }
    }
    s().undo();
    expect(s().doc).toBe(edited);
  });
});

describe('a seat width edit moves the pinned edge away: the side\'s stop (spec test 2, P4)', () => {
  beforeEach(() => {
    const d = pinnedStool();
    rowIds = new Map(['Front right', 'Back left'].map((n) => [n, rowOf(d, legNamed(d, n)).id]));
    load(d);
  });

  it('width 14" → 15", then Bore again: Front right pinned at the stop for the stored pin, not the typed depth', () => {
    const d0 = s().doc;
    const typed = rowPin(d0, 'Front right').pinDepth;
    s().beginGesture(); // fu 1119: a gesture, so the seat edit leaves the sockets stale for the button
    s().updateBoard(seatOf(d0).id, { width: 15 });
    s().endGesture();
    expect(s().boreLegSockets(seatOf(s().doc).id, 1, true)).toBeNull();
    const after = s().doc;
    expect(states(after).map((x) => x.state)).toEqual(['pinned', 'pinned']);
    const depth = rowPin(after, 'Front right').pinDepth;
    expect(depth).not.toBe(typed);
    const view = roundPinView(after, legNamed(after, 'Front right').id, tenonId(after, 'Front right'))!;
    expect(depth).toBe(view.sides.find((x) => x.across === 'width' && x.from === 'max')!.stoppedLength);
  });
});

describe('what the button did not break is left alone (spec test 3, D2)', () => {
  it('a joint seated and misaligned before the button keeps its keys through a re-bore at a new diameter', () => {
    const d = pinnedStool();
    const ids = new Set(['Front right', 'Back left'].map((n) => rowOf(d, legNamed(d, n)).id));
    const skewed = mapWorld(d, (ws) => ws.map((b) => (b.name === 'Seat'
      ? { ...b, holes: b.holes.map((r) => (ids.has(r.id) ? { ...r, pinAt: r.pinAt! + 1 / 8 } : r)) } : b)));
    expect(states(skewed).map((x) => x.state)).toEqual(['misaligned', 'misaligned']);
    load(skewed);
    expect(s().boreLegSockets(seatOf(skewed).id, 7 / 8, true)).toBeNull();
    const after = s().doc;
    expect(after).not.toBe(skewed);
    for (const n of ['Front right', 'Back left']) {
      expect(tenonPin(after, n)).toEqual(tenonPin(skewed, n));
      expect(pinKeys(seatOf(after).holes.find((r) => ids.has(r.id) && isSocketOf(seatOf(after), r, legNamed(after, n)))!))
        .toEqual(pinKeys(seatOf(skewed).holes.find((r) => ids.has(r.id) && isSocketOf(seatOf(skewed), r, legNamed(skewed, n)))!));
    }
    expect(states(after).map((x) => x.state)).toEqual(['misaligned', 'misaligned']);
  });

  it('a pinned joint whose row the re-bore did not touch keeps its keys byte for byte', () => {
    const d = pinnedStool();
    rowIds = new Map(['Front right', 'Back left'].map((n) => [n, rowOf(d, legNamed(d, n)).id]));
    load(d);
    s().beginGesture(); // fu 1119: a gesture, so the seat edit leaves the sockets stale for the button
    s().updateBoard(seatOf(d).id, { width: 15 }); // moves the max edge: Front right's and Front left's sockets go stale
    s().endGesture();
    const edited = s().doc;
    expect(states(edited).map((x) => x.name)).toEqual(['Back left']);
    const bl = seatOf(edited).holes.find((r) => r.id === rowIdOf('Back left'))!;
    expect(s().boreLegSockets(seatOf(edited).id, 1, true)).toBeNull();
    const after = s().doc;
    expect(seatOf(after).holes.find((r) => r.id === rowIdOf('Back left'))).toBe(bl);
    expect(tenonPin(after, 'Back left')).toEqual(tenonPin(edited, 'Back left'));
  });
});

describe('P5 (A): a re-pin refused on both depths is skipped, the re-bore written (spec test 4)', () => {
  it('a seat thinned under the pin: the sockets re-bored, the pin keys untouched, misaligned', () => {
    const d = pinnedStool();
    const thin = mapWorld(d, (ws) => ws.map((b) => (b.name === 'Seat' ? { ...b, thickness: 0.875 } : b)));
    const rebored = bore(thin);
    const fr = legNamed(rebored, 'Front right').id, t = tenonId(rebored, 'Front right');
    // The refusal first (so the test cannot pass for the wrong reason): the stored depth and the side's stop alike.
    const view = roundPinView(rebored, fr, t)!;
    const tp = builtTenons(legNamed(rebored, 'Front right'))[0]!;
    expect(tp.pinAt).toBeDefined();
    const side = view.sides.find((x) => x.across === 'width' && x.from === 'max');
    for (const depth of [view.stored!.depth, side?.stoppedLength]) {
      // The pin as the follow takes it: kept on the leg, `FR.at` from the seat's underside (the face the tenon enters, unmoved).
      expect(typeof roundPinPlan(rebored, fr, t, { ...view.stored!, at: FR.at, draw: 0, depth })).toBe('string');
    }
    const out = followSocketPins(thin, rebored);
    expect(out).toBe(rebored);
    expect(states(out).map((x) => x.state)).toEqual(['misaligned', 'misaligned']);
  });
});

describe('no pins anywhere (spec test 5, inv 4)', () => {
  it('the result is the re-bore\'s own document', () => {
    const d = bore(stoolDocument());
    const thick = mapWorld(d, (ws) => ws.map((b) => (b.name === 'Seat' ? { ...b, thickness: 1.75 } : b)));
    const rebored = bore(thick);
    expect(rebored).not.toBe(thick);
    expect(followSocketPins(thick, rebored)).toBe(rebored);
  });
});

describe('the browser check\'s stool: the pin already on the leg, only its stop short (P4 through a no-op)', () => {
  // The dev project of the fu 1118 browser check (row 4), its Seat widened 16" → 17" (Leg 1's socket stale). Leg 1's pin already
  // sits on the leg's place, so the stored pin is the writer's NO-OP (the same document), though its 5-1/16" stop is now short.
  const STALE: SloydDocument = JSON.parse("{\"version\":76,\"name\":\"fu 1118 check: rebore pins\",\"units\":{\"display\":\"imperial-fractional\",\"precision\":16},\"stock\":{\"kerf\":0.125,\"glueWidth\":0.125,\"glueLength\":1},\"guides\":[],\"views\":[],\"dimensions\":[],\"boards\":[{\"id\":\"id_mxs09w5e_3\",\"name\":\"Leg 1\",\"position\":[-0.8380823937806765,-0.7968553673393401,2.8593940984649415],\"rotation\":0,\"length\":18.75,\"width\":1.5,\"thickness\":1.5,\"posture\":\"upright\",\"grain\":\"length\",\"material\":\"oak\",\"cuts\":[],\"angleCuts\":[{\"id\":\"id_mxs09w5e_4\",\"kind\":\"miter\",\"face\":\"length\",\"from\":\"min\",\"along\":\"thickness\",\"alongFrom\":\"min\",\"points\":[[0,0.42915918017141186],[1.5,0.053052805705185335]]},{\"id\":\"id_mxs09w5f_5\",\"kind\":\"miter\",\"face\":\"length\",\"from\":\"max\",\"along\":\"thickness\",\"alongFrom\":\"min\",\"points\":[[0,0.021379898220864266],[1.5,0.39748627268709075]]}],\"holes\":[],\"curves\":[],\"profiles\":[],\"bands\":[],\"cornerRule\":\"long\",\"hardware\":[],\"lean\":{\"x\":0.19438030913771848,\"z\":0.15838444032453627,\"face\":\"thickness\"},\"tenons\":[{\"id\":\"id_mxs0ahkv_i\",\"end\":\"max\",\"diameter\":1,\"length\":2,\"pinDiameter\":0.3125,\"pinAt\":0.75,\"pinAcross\":\"width\",\"pinTurn\":-38.32113544811831,\"pinTilt\":8.83727852170492}]},{\"id\":\"id_mxs09w5f_7\",\"name\":\"Leg 2\",\"position\":[-3.849376140876367,-0.6066595836868345,-2.542136642966605],\"rotation\":0,\"length\":18.5625,\"width\":1.5,\"thickness\":1.5,\"posture\":\"upright\",\"grain\":\"length\",\"material\":\"oak\",\"cuts\":[],\"angleCuts\":[{\"id\":\"id_mxs09w5f_8\",\"kind\":\"miter\",\"face\":\"length\",\"from\":\"min\",\"along\":\"width\",\"alongFrom\":\"min\",\"points\":[[0,0.005158860798617198],[1.5,0.33746481847146964]]},{\"id\":\"id_mxs09w5f_9\",\"kind\":\"miter\",\"face\":\"length\",\"from\":\"max\",\"along\":\"width\",\"alongFrom\":\"min\",\"points\":[[0,0.37698409225977564],[1.5,0.04467813458692323]]}],\"holes\":[],\"curves\":[],\"profiles\":[],\"bands\":[],\"cornerRule\":\"long\",\"hardware\":[],\"lean\":{\"x\":-0.19438030913771848,\"z\":-0.10627828083501109,\"face\":\"width\"},\"tenons\":[{\"id\":\"id_mxs0ahkv_j\",\"end\":\"max\",\"diameter\":1,\"length\":1.96875,\"pinDiameter\":0.25,\"pinAt\":0.703125,\"pinAcross\":\"width\",\"pinTurn\":-29.249291793907812,\"pinTilt\":10.939888804287605}]},{\"id\":\"id_mxs09w5f_b\",\"name\":\"Leg 3\",\"position\":[2.3493761408763647,-0.6066595836868345,-2.542136642966606],\"rotation\":0,\"length\":18.5625,\"width\":1.5,\"thickness\":1.5,\"posture\":\"upright\",\"grain\":\"length\",\"material\":\"oak\",\"cuts\":[],\"angleCuts\":[{\"id\":\"id_mxs09w5f_c\",\"kind\":\"miter\",\"face\":\"length\",\"from\":\"min\",\"along\":\"width\",\"alongFrom\":\"min\",\"points\":[[0,0.33746481847146964],[1.5,0.005158860798617198]]},{\"id\":\"id_mxs09w5f_d\",\"kind\":\"miter\",\"face\":\"length\",\"from\":\"max\",\"along\":\"width\",\"alongFrom\":\"min\",\"points\":[[0,0.04467813458692323],[1.5,0.37698409225977564]]}],\"holes\":[],\"curves\":[],\"profiles\":[],\"bands\":[],\"cornerRule\":\"long\",\"hardware\":[],\"lean\":{\"x\":0.19438030913771848,\"z\":-0.10627828083501116,\"face\":\"width\"},\"tenons\":[{\"id\":\"id_mxs0ahkv_k\",\"end\":\"max\",\"diameter\":1,\"length\":1.96875,\"pinDiameter\":0.25,\"pinAt\":0.703125,\"pinAcross\":\"width\",\"pinTurn\":29.249291793907844,\"pinTilt\":-10.939888804287552}]},{\"id\":\"id_mxs09w5g_e\",\"name\":\"Seat\",\"position\":[-8,16,-8],\"rotation\":0,\"length\":16,\"width\":17,\"thickness\":1.75,\"posture\":\"flat\",\"grain\":\"length\",\"material\":\"oak\",\"cuts\":[],\"angleCuts\":[],\"holes\":[{\"face\":\"thickness\",\"from\":\"max\",\"diameter\":1,\"depth\":\"through\",\"along\":\"length\",\"alongFrom\":\"min\",\"station\":7.951404922715571,\"count\":1,\"pitch\":0,\"acrossFrom\":\"max\",\"inset\":4.358430952586167,\"tiltAlong\":0.19438030913771837,\"tiltAcross\":-0.15838444032453652,\"id\":\"id_mxs0ahkw_l\",\"pinDiameter\":0.3125,\"pinAt\":1.25,\"pinAcross\":\"width\",\"pinFrom\":\"max\",\"pinDepth\":5.0625},{\"face\":\"thickness\",\"from\":\"max\",\"diameter\":1,\"depth\":\"through\",\"along\":\"length\",\"alongFrom\":\"min\",\"station\":4.860612535367643,\"count\":1,\"pitch\":0,\"acrossFrom\":\"min\",\"inset\":6.185986991461268,\"tiltAlong\":-0.19438030913771892,\"tiltAcross\":-0.10627828083501135,\"id\":\"id_mxs0ahkw_m\",\"pinDiameter\":0.25,\"pinAt\":1.265625,\"pinAcross\":\"length\",\"pinFrom\":\"min\",\"pinDepth\":5.5},{\"face\":\"thickness\",\"from\":\"max\",\"diameter\":1,\"depth\":\"through\",\"along\":\"length\",\"alongFrom\":\"max\",\"station\":4.860612535367645,\"count\":1,\"pitch\":0,\"acrossFrom\":\"min\",\"inset\":6.1859869914612675,\"tiltAlong\":-0.19438030913771892,\"tiltAcross\":-0.10627828083501135,\"id\":\"id_mxs0ahkw_n\",\"pinDiameter\":0.25,\"pinAt\":1.265625,\"pinAcross\":\"length\",\"pinFrom\":\"max\",\"pinDepth\":5.5}],\"curves\":[],\"profiles\":[],\"bands\":[],\"cornerRule\":\"long\",\"hardware\":[]}],\"instances\":[],\"definitions\":[],\"shapes\":[],\"materials\":[],\"bandTypes\":[{\"name\":\"Iron-on veneer\",\"thickness\":0,\"lengthAllowance\":0.5,\"id\":\"band-iron-on\",\"kind\":\"tape\",\"tapeWidth\":0.875,\"pricePerFoot\":0.35}],\"hardwareTypes\":[],\"hardware\":[]}");

  it('Bore leg sockets again: Leg 1 pinned at the side\'s stop (6-1/16"), not left misaligned by the no-op', () => {
    load(STALE);
    expect(s().boreLegSockets(seatOf(STALE).id, 1, true)).toBeNull();
    const after = s().doc;
    expect(states(after).map((x) => [x.name, x.state])).toEqual([['Leg 1', 'pinned'], ['Leg 2', 'pinned'], ['Leg 3', 'pinned']]);
    const leg = legNamed(after, 'Leg 1');
    expect(seatOf(after).holes.find((r) => isSocketOf(seatOf(after), r, leg))!.pinDepth).toBe(6.0625);
  });
});
