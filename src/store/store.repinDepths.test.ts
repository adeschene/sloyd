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


const LEGS = ['Front right', 'Front left', 'Back left', 'Back right'];
const notPinned = (d: SloydDocument) => byStateAll(d).filter(([, st]) => st !== 'pinned').map(([n]) => n);
const depthOf = (d: SloydDocument, n: string) => rowOf(d, legNamed(d, n)).pinDepth;

// fu 1127: a linked leg's re-pin after a seat edit was dropped over its closure partner's 1/16" (the partner's row re-planned from
// the target's bearing, snapped, 2-15/16" where it stored 3"; `keepsPinned` refused). The partner's stored depth is now kept.
describe('a seat edit re-pins a linked leg, its partner keeping its depth (fu 1127)', () => {
  for (const grow of [2, 0.25]) it(`the seat ${grow}" wider: every leg seated and pinned; Back right's depth kept, Front left's new stop`, () => {
    const d0 = distinctPins(); load(d0);
    const seat = seatOf(d0);
    expect(notPinned(d0)).toEqual([]);
    s().updateBoards([seat.id], { width: seat.width + grow });
    const d = s().doc;
    expect(LEGS.filter((n) => !socketed(d, n))).toEqual([]);
    expect(notPinned(d)).toEqual([]);
    expect(depthOf(d, 'Back right')).toBe(depthOf(d0, 'Back right'));
    expect(depthOf(d, 'Front left')!).toBeGreaterThan(depthOf(d0, 'Front left')!);
    // The tenons (the Shape the pairs share) are untouched: the pin's place on each leg did not move.
    for (const n of LEGS) expect(builtTenons(legNamed(d, n))).toEqual(builtTenons(legNamed(d0, n)));
  });
  it('narrower: unchanged (it pinned before the fix; nothing to keep)', () => {
    const d0 = distinctPins(); load(d0);
    const seat = seatOf(d0);
    s().updateBoards([seat.id], { width: seat.width - 0.25 });
    expect(notPinned(s().doc)).toEqual([]);
  });
});
