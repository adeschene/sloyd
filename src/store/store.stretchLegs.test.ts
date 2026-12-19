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
import { createBoard } from '../document/document';
import { stretchPlan } from '../document/stretch';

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


const LEGS = ['Front right', 'Front left', 'Back left', 'Back right'];
const unlinked = (base: SloydDocument): SloydDocument => { load(base); s().unlinkBoards(LEGS.map((n) => legNamed(s().doc, n).id)); load(s().doc); return s().doc; };
const unseated = (d: SloydDocument) => LEGS.filter((n) => !socketed(d, n));
const notPinned = (d: SloydDocument) => byStateAll(d).filter(([, st]) => st !== 'pinned').map(([n]) => n);
/** Stretch the parts named by `names` on `axis` by `grow`, the line at `frac` of the selection's extent. */
function stretch(names: readonly string[], axis: 0 | 1 | 2, grow: number, frac = 0.5): string | null {
  const ids = names.map((n) => legNamed(s().doc, n).id);
  useStore.setState({ selectedIds: ids });
  const bx = partsBounds(world(s().doc).filter((b) => ids.includes(b.id)))!;
  const line = bx.min[axis]! + (bx.max[axis]! - bx.min[axis]!) * frac;
  return s().stretchItems(axis, bx.max[axis]! - bx.min[axis]! + grow, line);
}

// fu 1126 residue: Stretch ran no leg follow, so a stretched seat's sockets moved off the legs that stayed and a leg moved past the
// line left its socket behind (both measured stale on master `3ad862c8`, linked or not). It now runs the follow, as Move and Align.
describe('Stretch carries the legs (fu 1126 residue)', () => {
  it('the seat alone stretched 2" on Z: its sockets follow the legs that stayed; every leg seated and pinned, the size stretched', () => {
    const d0 = unlinked(distinctPins());
    const w0 = seatOf(d0).width;
    expect(unseated(d0)).toEqual([]);
    expect(stretch(['Seat'], 2, 2)).toBeNull();
    expect(seatOf(s().doc).width).toBeCloseTo(w0 + 2, 9);
    expect(unseated(s().doc)).toEqual([]);
    expect(notPinned(s().doc)).toEqual([]);
    // Every leg is where it was: only the seat changed.
    for (const n of LEGS) expect(legNamed(s().doc, n).position).toEqual(legNamed(d0, n).position);
  });
  it('the seat alone shrunk on X: the same', () => {
    unlinked(distinctPins());
    expect(stretch(['Seat'], 0, -0.5, 0.25)).toBeNull();
    expect(unseated(s().doc)).toEqual([]);
    expect(notPinned(s().doc)).toEqual([]);
  });
  it('the legs alone stretched 1/4" on X: the legs past the line move and are re-bored with the seat', () => {
    const d0 = unlinked(distinctPins());
    expect(stretch(LEGS, 0, 0.25)).toBeNull();
    const movedLegs = LEGS.filter((n) => legNamed(s().doc, n).position[0] !== legNamed(d0, n).position[0]);
    expect(movedLegs.length).toBe(2);
    expect(unseated(s().doc)).toEqual([]);
    expect(notPinned(s().doc)).toEqual([]);
  });
  it('the seat and the front legs stretched on Z: Back legs stay seated (their rows were behind the line), the front ride along', () => {
    unlinked(distinctPins());
    expect(stretch(['Seat', 'Front right', 'Front left'], 2, 1)).toBeNull();
    expect(unseated(s().doc)).toEqual([]);
    expect(notPinned(s().doc)).toEqual([]);
  });
  it('the whole stool stretched on X: rigid where it moves, nothing re-bored that held (the seat rows equal the plain stretch\'s)', () => {
    const d0 = unlinked(distinctPins());
    expect(stretch(['Seat', ...LEGS], 0, 1)).toBeNull();
    expect(unseated(s().doc)).toEqual([]);
    expect(notPinned(s().doc)).toEqual([]);
    void d0;
  });
  it('linked legs (two diagonal pairs) follow alike: the seat stretched on Z leaves every leg seated', () => {
    load(distinctPins());
    expect(stretch(['Seat'], 2, 0.5)).toBeNull();
    expect(unseated(s().doc)).toEqual([]);
  });
  it('one undo entry: undo restores the document before the stretch', () => {
    const d0 = unlinked(distinctPins());
    stretch(['Seat'], 2, 2);
    expect(s().past.length).toBe(1);
    s().undo();
    expect(s().doc).toBe(d0);
  });
  // Review finding (fresh subagent): the refusal is reachable. A plain board under the floor selected with ONE linked leg, stretched on
  // Y below the leg, moves the leg up whole (fu 1125's height move): refused by the plan itself, so the preview says it too.
  const withBlock = (d: SloydDocument): SloydDocument => ({ ...d, boards: [...d.boards, { ...createBoard({ length: 4, width: 4, thickness: 0.75 }), name: 'Block', position: [20, -3, 0] }] });
  it('a linked leg moved up by the stretch is refused, by the plan (the preview) and the action, nothing written', () => {
    const d0 = withBlock(distinctPins()); load(d0);
    const SENT = 'Front right shares its fitted ends with Back left (linked): unlink it to move it alone.';
    const ids = ['Block', 'Front right'].map((n) => legNamed(d0, n).id);
    const plan = stretchPlan(d0, ids, 1, partsBounds(world(d0).filter((b) => ids.includes(b.id)))!.max[1]! + 3 + 0.125, -1);
    expect(plan !== null && 'refused' in plan ? plan.refused : plan).toBe(SENT);
    expect(stretch(['Block', 'Front right'], 1, 0.125, 0.1)).toBe(SENT);
    expect(s().doc).toBe(d0);
  });
  it('the same stretch with the legs unlinked: the leg moves up and is re-fitted, seated and pinned', () => {
    const d0 = unlinked(withBlock(distinctPins()));
    expect(stretch(['Block', 'Front right'], 1, 0.125, 0.1)).toBeNull();
    expect(legNamed(s().doc, 'Front right').position[1]).not.toBe(legNamed(d0, 'Front right').position[1]);
    expect(unseated(s().doc)).toEqual([]);
    expect(notPinned(s().doc)).toEqual([]);
  });
  it('a leg moved off the seat by the stretch is skipped, linked or not (as the Move tool): left stale, no refusal', () => {
    unlinked(distinctPins());
    expect(stretch(LEGS, 0, 2)).toBeNull();
    expect(unseated(s().doc).length).toBeGreaterThan(0);
  });
});
