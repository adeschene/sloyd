import { describe, expect, it, vi } from 'vitest';
import type { Board, HoleRow, SloydDocument } from '../document/types';
import { worldParts } from '../document/tree';
import { mapWorld } from '../document/treeEdit';
import { stoolDocument } from '../document/stoolFixture';
import { isSocketOf, socketPlan, staleSocketOf } from '../document/legSockets';
import { builtTenons } from '../document/roundTenons';
import { socketPinFarWall } from '../document/socketPins';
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



/** Front left + Back right pinned too, by a second pin (at 0.6), so a leg holding its mirror neighbour's pin reads wrong. */
function distinctPins(): SloydDocument {
  const d = pinnedStool();
  const sp = { ...FR, at: 0.6 };
  return ok(roundPinPlan(d, legNamed(d, 'Front left').id, tenonId(d, 'Front left'), { ...sp, depth: depthFor(d, sp) }));
}




// fu 1125 (linked-height spec): a linked leg's typed height move is refused (D1–D3).

import { boardSnapPoints, type BoardSnapPoint, type SnapPoint } from '../document/snapPoints';

// fu 1126 (linked-moves spec): a linked leg's move refused on the Move tool, a group move, Align and spacing.
const LEGS = ['Front right', 'Front left', 'Back left', 'Back right'];
const id = (n: string) => legNamed(s().doc, n).id;
const pos = (d: SloydDocument, n: string) => legNamed(d, n).position;
/** Grab Front right's first corner with `selected` selected in the Move tool and commit to that corner shifted by `dx`. */
function moveTool(selected: string[], dx: readonly number[], grab = 'Front right'): string | null {
  useStore.setState({ selectedIds: selected, tool: 'move' });
  const g = boardSnapPoints(legNamed(s().doc, grab)).find((p) => p.kind === 'corner')! as BoardSnapPoint;
  s().grabSnapPoint(g);
  const target: SnapPoint = { kind: 'corner', at: [g.at[0] + dx[0]!, g.at[1] + dx[1]!, g.at[2] + dx[2]!], owner: { type: 'guide', id: 'g' } };
  return s().commitSnapMove(target);
}


const flags = vi.hoisted(() => ({ bypass: false }));
vi.mock('../document/legSockets', async (orig) => {
  const m = await orig<typeof import('../document/legSockets')>();
  return { ...m, movesRefusal: (d: SloydDocument, mv: ReadonlyMap<string, readonly number[]>) => (flags.bypass ? null : m.movesRefusal(d, mv)) };
});

type Op = { label: string; run: (names: string[]) => string | null };
const PARTS = [...LEGS, 'Seat'];
const subsets = (min: number) => { const out: string[][] = []; for (let k = 1; k < 32; k += 1) { const sub = PARTS.filter((_, i) => k & (1 << i)); if (sub.length >= min && sub.some((n) => n !== 'Seat')) out.push(sub); } return out; };
const ops: [Op, number][] = [];
for (const dx of [[0, -0.25, 0], [0, 0.25, 0], [0, -1, 0], [0, 1, 0], [0.25, 0, 0], [-1, 0, 0], [0, 0, 0.25], [0, 0, -1]] as const) {
  ops.push([{ label: 'move ' + dx.join(','), run: (ns) => moveTool(ns.map(id), dx, ns[0]) }, 1]);
}
for (const axis of [0, 1, 2] as const) for (const edge of ['min', 'centre', 'max'] as const) {
  ops.push([{ label: `align ${axis} ${edge} first`, run: (ns) => { useStore.setState({ selectedIds: ns.map(id) }); return s().alignItems(axis, edge); } }, 2]);
  ops.push([{ label: `align ${axis} ${edge} value`, run: (ns) => { useStore.setState({ selectedIds: ns.map(id) }); const v = Math.min(...ns.map((n) => pos(s().doc, n)[axis])) - 0.25; return s().alignItems(axis, edge, { kind: 'value', at: v }); } }, 2]);
}
for (const axis of [0, 1, 2] as const) {
  ops.push([{ label: `gap0 ${axis}`, run: (ns) => { useStore.setState({ selectedIds: ns.map(id) }); return s().spaceItems(axis, 'gap', 0); } }, 2]);
  ops.push([{ label: `distribute ${axis}`, run: (ns) => { useStore.setState({ selectedIds: ns.map(id) }); return s().distributeItems(axis); } }, 3]);
  ops.push([{ label: `pitch ${axis}`, run: (ns) => { useStore.setState({ selectedIds: ns.map(id) }); return s().pitchItems(axis); } }, 3]);
}
const staleAfter = (before: SloydDocument) => LEGS.filter((n) => socketed(before, n) && !socketed(s().doc, n));

/** Back left already off its socket before the move: nudged 1/2" on X (still under the seat), or 8" down (under no seat). */
const offCopy = (dx: readonly number[]) => () => { const d0 = distinctPins(); return mapWorld(d0, (w) => w.map((b) => (b.name === 'Back left' ? { ...b, position: pos(d0, 'Back left').map((v, i) => v + dx[i]!) as [number, number, number] } : b))); };
const unlinkedOf = (base: () => SloydDocument) => (): SloydDocument => { load(base()); s().unlinkBoards(LEGS.map((n) => legNamed(s().doc, n).id)); load(s().doc); return s().doc; };
const BASES: [string, () => SloydDocument, (o: string) => boolean][] = [
  ['the stool', () => distinctPins(), () => true],
  ['Back left nudged 1/2" on X', offCopy([0.5, 0, 0]), (o) => o.startsWith('move')],
  ['Back left 8" down', offCopy([0, -8, 0]), (o) => o.startsWith('move')],
];
/** Legs only on a stool with a copy already off its socket: a SEAT moved there is the seat follow's (fu 1117, fu 1120 (b)),
 *  whose whole-or-nothing refusal over a stranded copy this decider does not model (fu 1126 residue). */
const legsOnly = (baseName: string) => (ns: string[]) => baseName === 'the stool' || !ns.includes('Seat');
describe('the decider against the follow (spec D4 matrix)', () => {
  for (const [baseName, base, opFilter] of BASES) it(`${baseName}: refused exactly where the unguarded follow leaves a leg stale that the all-unlinked stool does not`, () => {
    const unlinkedBase = unlinkedOf(base);
    const rows: string[] = [];
    const dirty: string[] = [];
    let n = 0;
    let clean_n = 0;
    const refusedClean: string[] = [];
    for (const [op, min] of ops.filter(([o]) => opFilter(o.label))) for (const ns of subsets(min).filter(legsOnly(baseName))) {
      n += 1;
      // The guarded run.
      const d0 = base(); load(d0);
      const r = op.run(ns);
      const refused = r !== null && r.includes('shares its fitted ends') && s().doc === d0;
      // The unguarded run (the follow alone), linked and all unlinked.
      flags.bypass = true;
      load(d0); op.run(ns); const linkedStale = staleAfter(d0);
      const u0 = unlinkedBase(); op.run(ns); const unlinkedStale = staleAfter(u0);
      flags.bypass = false;
      const clean = unlinkedStale.length === 0;
      const slip = !refused && linkedStale.length > 0;
      const over = refused && linkedStale.length === 0;
      if (!clean) { dirty.push(`${refused ? 'REFUSED' : linkedStale.length > 0 ? 'STALE' : 'FOLLOWED'} ${op.label} [${ns.join('+')}] linkedStale=${linkedStale} unlinkedStale=${unlinkedStale}`); continue; }
      clean_n += 1;
      if (refused) refusedClean.push(op.label.split(' ')[0] + ' ' + op.label);
      if (slip || over) rows.push(`${slip ? 'SLIP' : over ? 'OVER' : 'ODD'} ${op.label} [${ns.join('+')}] r=${r} linkedStale=${linkedStale} unlinkedStale=${unlinkedStale}`);
    }
    console.log('MATRIX', baseName, 'cases', n, 'clean', clean_n, 'mismatches', rows.length, 'dirty', dirty.length);
    for (const row of dirty) console.log('DIRTY', row);
    const byOp = new Map<string, number>(); for (const k of refusedClean) byOp.set(k, (byOp.get(k) ?? 0) + 1);
    console.log('REFUSED_CLEAN', JSON.stringify([...byOp]));
    for (const row of rows) console.log('MATRIX', row);
    expect(rows).toEqual([]);
  }, 600000);
});
