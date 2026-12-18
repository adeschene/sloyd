import { describe, expect, it } from 'vitest';
import type { Board, HoleRow, SloydDocument } from '../document/types';
import { worldParts } from '../document/tree';
import { mapWorld } from '../document/treeEdit';
import { stoolDocument } from '../document/stoolFixture';
import { deadSockets, isSocketOf, socketPlan } from '../document/legSockets';
import { builtTenons } from '../document/roundTenons';
import { socketPinFarWall } from '../document/socketPins';
import { roundPinPlan, type RoundPinSpec } from '../document/roundPinPlan';
import { useStore } from './store';

/** fu 1121 (dead sockets spec): Bore leg sockets' note counts the old sockets its press leaves serving no leg. Helpers copied
 *  from `store.staleTurnPins.test.ts` (never imported). */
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
const seatId = () => seatOf(s().doc).id;

const STOOL3: SloydDocument = JSON.parse("{\"version\":76,\"name\":\"fu 1118 check: rebore pins\",\"units\":{\"display\":\"imperial-fractional\",\"precision\":16},\"stock\":{\"kerf\":0.125,\"glueWidth\":0.125,\"glueLength\":1},\"guides\":[],\"views\":[],\"dimensions\":[],\"boards\":[{\"id\":\"id_mxs09w5e_3\",\"name\":\"Leg 1\",\"position\":[-0.8380823937806765,-0.7968553673393401,2.8593940984649415],\"rotation\":0,\"length\":18.75,\"width\":1.5,\"thickness\":1.5,\"posture\":\"upright\",\"grain\":\"length\",\"material\":\"oak\",\"cuts\":[],\"angleCuts\":[{\"id\":\"id_mxs09w5e_4\",\"kind\":\"miter\",\"face\":\"length\",\"from\":\"min\",\"along\":\"thickness\",\"alongFrom\":\"min\",\"points\":[[0,0.42915918017141186],[1.5,0.053052805705185335]]},{\"id\":\"id_mxs09w5f_5\",\"kind\":\"miter\",\"face\":\"length\",\"from\":\"max\",\"along\":\"thickness\",\"alongFrom\":\"min\",\"points\":[[0,0.021379898220864266],[1.5,0.39748627268709075]]}],\"holes\":[],\"curves\":[],\"profiles\":[],\"bands\":[],\"cornerRule\":\"long\",\"hardware\":[],\"lean\":{\"x\":0.19438030913771848,\"z\":0.15838444032453627,\"face\":\"thickness\"},\"tenons\":[{\"id\":\"id_mxs0ahkv_i\",\"end\":\"max\",\"diameter\":1,\"length\":2,\"pinDiameter\":0.3125,\"pinAt\":0.75,\"pinAcross\":\"width\",\"pinTurn\":-38.32113544811831,\"pinTilt\":8.83727852170492}]},{\"id\":\"id_mxs09w5f_7\",\"name\":\"Leg 2\",\"position\":[-3.849376140876367,-0.6066595836868345,-2.542136642966605],\"rotation\":0,\"length\":18.5625,\"width\":1.5,\"thickness\":1.5,\"posture\":\"upright\",\"grain\":\"length\",\"material\":\"oak\",\"cuts\":[],\"angleCuts\":[{\"id\":\"id_mxs09w5f_8\",\"kind\":\"miter\",\"face\":\"length\",\"from\":\"min\",\"along\":\"width\",\"alongFrom\":\"min\",\"points\":[[0,0.005158860798617198],[1.5,0.33746481847146964]]},{\"id\":\"id_mxs09w5f_9\",\"kind\":\"miter\",\"face\":\"length\",\"from\":\"max\",\"along\":\"width\",\"alongFrom\":\"min\",\"points\":[[0,0.37698409225977564],[1.5,0.04467813458692323]]}],\"holes\":[],\"curves\":[],\"profiles\":[],\"bands\":[],\"cornerRule\":\"long\",\"hardware\":[],\"lean\":{\"x\":-0.19438030913771848,\"z\":-0.10627828083501109,\"face\":\"width\"},\"tenons\":[{\"id\":\"id_mxs0ahkv_j\",\"end\":\"max\",\"diameter\":1,\"length\":1.96875,\"pinDiameter\":0.25,\"pinAt\":0.703125,\"pinAcross\":\"width\",\"pinTurn\":-29.249291793907812,\"pinTilt\":10.939888804287605}]},{\"id\":\"id_mxs09w5f_b\",\"name\":\"Leg 3\",\"position\":[2.3493761408763647,-0.6066595836868345,-2.542136642966606],\"rotation\":0,\"length\":18.5625,\"width\":1.5,\"thickness\":1.5,\"posture\":\"upright\",\"grain\":\"length\",\"material\":\"oak\",\"cuts\":[],\"angleCuts\":[{\"id\":\"id_mxs09w5f_c\",\"kind\":\"miter\",\"face\":\"length\",\"from\":\"min\",\"along\":\"width\",\"alongFrom\":\"min\",\"points\":[[0,0.33746481847146964],[1.5,0.005158860798617198]]},{\"id\":\"id_mxs09w5f_d\",\"kind\":\"miter\",\"face\":\"length\",\"from\":\"max\",\"along\":\"width\",\"alongFrom\":\"min\",\"points\":[[0,0.04467813458692323],[1.5,0.37698409225977564]]}],\"holes\":[],\"curves\":[],\"profiles\":[],\"bands\":[],\"cornerRule\":\"long\",\"hardware\":[],\"lean\":{\"x\":0.19438030913771848,\"z\":-0.10627828083501116,\"face\":\"width\"},\"tenons\":[{\"id\":\"id_mxs0ahkv_k\",\"end\":\"max\",\"diameter\":1,\"length\":1.96875,\"pinDiameter\":0.25,\"pinAt\":0.703125,\"pinAcross\":\"width\",\"pinTurn\":29.249291793907844,\"pinTilt\":-10.939888804287552}]},{\"id\":\"id_mxs09w5g_e\",\"name\":\"Seat\",\"position\":[-8,16,-8],\"rotation\":0,\"length\":16,\"width\":17,\"thickness\":1.75,\"posture\":\"flat\",\"grain\":\"length\",\"material\":\"oak\",\"cuts\":[],\"angleCuts\":[],\"holes\":[{\"face\":\"thickness\",\"from\":\"max\",\"diameter\":1,\"depth\":\"through\",\"along\":\"length\",\"alongFrom\":\"min\",\"station\":7.951404922715571,\"count\":1,\"pitch\":0,\"acrossFrom\":\"max\",\"inset\":4.358430952586167,\"tiltAlong\":0.19438030913771837,\"tiltAcross\":-0.15838444032453652,\"id\":\"id_mxs0ahkw_l\",\"pinDiameter\":0.3125,\"pinAt\":1.25,\"pinAcross\":\"width\",\"pinFrom\":\"max\",\"pinDepth\":5.0625},{\"face\":\"thickness\",\"from\":\"max\",\"diameter\":1,\"depth\":\"through\",\"along\":\"length\",\"alongFrom\":\"min\",\"station\":4.860612535367643,\"count\":1,\"pitch\":0,\"acrossFrom\":\"min\",\"inset\":6.185986991461268,\"tiltAlong\":-0.19438030913771892,\"tiltAcross\":-0.10627828083501135,\"id\":\"id_mxs0ahkw_m\",\"pinDiameter\":0.25,\"pinAt\":1.265625,\"pinAcross\":\"length\",\"pinFrom\":\"min\",\"pinDepth\":5.5},{\"face\":\"thickness\",\"from\":\"max\",\"diameter\":1,\"depth\":\"through\",\"along\":\"length\",\"alongFrom\":\"max\",\"station\":4.860612535367645,\"count\":1,\"pitch\":0,\"acrossFrom\":\"min\",\"inset\":6.1859869914612675,\"tiltAlong\":-0.19438030913771892,\"tiltAcross\":-0.10627828083501135,\"id\":\"id_mxs0ahkw_n\",\"pinDiameter\":0.25,\"pinAt\":1.265625,\"pinAcross\":\"length\",\"pinFrom\":\"max\",\"pinDepth\":5.5}],\"curves\":[],\"profiles\":[],\"bands\":[],\"cornerRule\":\"long\",\"hardware\":[]}],\"instances\":[],\"definitions\":[],\"shapes\":[],\"materials\":[],\"bandTypes\":[{\"name\":\"Iron-on veneer\",\"thickness\":0,\"lengthAllowance\":0.5,\"id\":\"band-iron-on\",\"kind\":\"tape\",\"tapeWidth\":0.875,\"pricePerFoot\":0.35}],\"hardwareTypes\":[],\"hardware\":[]}");

/** The seat turned WITHOUT the follow: rotation written raw (a save from before fu 1117). */
const stale = (d0: SloydDocument, rot: number) => mapWorld(d0, (ws) => ws.map((b) => (b.name === 'Seat' ? { ...b, rotation: rot as Board['rotation'] } : b)));

const pressR = () => s().boreLegSockets(seatId(), 1, true);
const base3 = () => { load(STOOL3); expect(pressR()).toBeNull(); return s().doc; };

describe('the press note counts dead sockets (fu 1121)', () => {
  it('a freshly bored three-legged stool: no note', () => {
    base3();
    expect(pressR()).toBeNull();
  });
  it('a stale turn of the three-legged stool: three old sockets, the plural form', () => {
    const d0 = base3();
    load(stale(d0, 90));
    expect(pressR()).toEqual({ note: '3 old sockets serve no leg: see their notes in Holes.' });
    expect(seatOf(s().doc).holes).toHaveLength(6);
  });
  it('a leg deleted: one old socket, the singular form; nothing removed', () => {
    load(pinnedStool());
    s().deleteBoards([legNamed(s().doc, 'Front left').id]);
    const n = seatOf(s().doc).holes.length;
    expect(pressR()).toEqual({ note: '1 old socket serves no leg: see its note in Holes.' });
    expect(seatOf(s().doc).holes).toHaveLength(n);
  });
  it('a refused press says only the refusal', () => {
    load(pinnedStool());
    const l = legNamed(s().doc, 'Front right');
    s().updateBoards([l.id], { position: [l.position[0] + 20, l.position[1], l.position[2]] } as Partial<Board>);
    const r = pressR();
    expect(typeof r).toBe('string');
    expect(String(r)).not.toMatch(/old socket/);
  });
});

describe('copies (final review 1): a seat linked to a part over no legs', () => {
  it('no row is dead on either copy; a deleted leg\'s row is dead on both, and the press counts it once', () => {
    base3();
    const sid = seatId();
    s().addBoard();
    const other = world(s().doc).find((b) => b.name === 'Board')!.id;
    s().linkBoards([sid, other]);
    const copyOf = () => world(s().doc).find((b) => b.id !== seatId() && b.holes.length === seatOf(s().doc).holes.length && b.shape !== undefined && b.shape === seatOf(s().doc).shape)!;
    expect(copyOf()).toBeDefined();
    expect([...deadSockets(s().doc, seatOf(s().doc))]).toEqual([]);
    expect([...deadSockets(s().doc, copyOf())]).toEqual([]);
    const leg = legNamed(s().doc, 'Leg 1');
    const row = seatOf(s().doc).holes.find((r) => isSocketOf(seatOf(s().doc), r, leg))!.id;
    s().deleteBoards([leg.id]);
    expect([...deadSockets(s().doc, seatOf(s().doc))]).toEqual([row]);
    expect([...deadSockets(s().doc, copyOf())]).toEqual([row]);
  });
});
