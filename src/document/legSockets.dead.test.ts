import { describe, expect, it } from 'vitest';
import type { Board, HoleRow, SloydDocument } from './types';
import { worldParts } from './tree';
import { mapWorld } from './treeEdit';
import { stoolDocument } from './stoolFixture';
import { deadSockets, isSocketOf, legsUnder, socketPlan, socketsDeadNote } from './legSockets';
import { leanMap } from './lean';

/** fu 1121 (dead sockets spec): an angled through bore of the shape Bore leg sockets writes that no leg stands in. */
const seatOf = (doc: SloydDocument) => worldParts(doc).find((b) => b.name === 'Seat')!;
const legNamed = (doc: SloydDocument, n: string) => worldParts(doc).find((b) => b.name === n)!;
function bored(): SloydDocument {
  const doc = stoolDocument();
  const p = socketPlan(doc, seatOf(doc).id, 1, false);
  if (p === null || typeof p === 'string') throw new Error(String(p));
  return mapWorld(doc, (ws) => ws.map((b) => (b.name === 'Seat' ? { ...b, holes: p.holes } : b)));
}
const dead = (doc: SloydDocument) => [...deadSockets(doc, seatOf(doc))].sort();
const rowOf = (doc: SloydDocument, n: string) => seatOf(doc).holes.find((r) => isSocketOf(seatOf(doc), r, legNamed(doc, n)))!;
const withoutLeg = (doc: SloydDocument, n: string): SloydDocument => ({ ...doc, boards: doc.boards.filter((b) => b.name !== n) });
const movedLeg = (doc: SloydDocument, n: string, dx: number): SloydDocument =>
  mapWorld(doc, (ws) => ws.map((b) => (b.name === n ? { ...b, position: [b.position[0] + dx, b.position[1], b.position[2]] as Board['position'] } : b)));
const seatRows = (doc: SloydDocument, f: (rows: HoleRow[]) => HoleRow[]): SloydDocument =>
  mapWorld(doc, (ws) => ws.map((b) => (b.name === 'Seat' ? { ...b, holes: f(b.holes) } : b)));

describe('deadSockets (fu 1121)', () => {
  it('a freshly bored stool has none', () => {
    expect(dead(bored())).toEqual([]);
  });
  it('a deleted leg leaves exactly its socket dead', () => {
    const d = bored();
    expect(dead(withoutLeg(d, 'Front right'))).toEqual([rowOf(d, 'Front right').id]);
  });
  it('a leg moved out from under the seat leaves its socket dead', () => {
    const d = bored();
    expect(dead(movedLeg(d, 'Front right', 20))).toEqual([rowOf(d, 'Front right').id]);
  });
  it('a leg moved 3" waits to re-bore into its old socket (orphanSockets): not dead', () => {
    expect(dead(movedLeg(bored(), 'Front right', 3))).toEqual([]);
  });
  it('a hand-added tilted through row along no leg is dead; blind, or straight, it is not', () => {
    const d = bored();
    const fr = rowOf(d, 'Front right');
    // Parallel to Front right's socket, 2" over: Front right has its own socket, so it vouches for no other row.
    const extra: HoleRow = { ...fr, id: 'extra', station: fr.station + 2, inset: fr.inset + 2 };
    expect(dead(seatRows(d, (rows) => [...rows, extra]))).toEqual(['extra']);
    expect(dead(seatRows(d, (rows) => [...rows, { ...extra, depth: 0.5 }]))).toEqual([]);
    expect(dead(seatRows(d, (rows) => [...rows, { ...extra, tiltAlong: undefined, tiltAcross: undefined }]))).toEqual([]);
  });
  it('a leg slid down its own axis, no longer under the seat, still points into its socket: not dead', () => {
    const d = bored();
    const leg = legNamed(d, 'Front right');
    const u = leanMap(leg)!.applyDir([0, 1, 0]);
    const k = -5 / Math.hypot(u[0], u[1], u[2]);
    const slid = mapWorld(d, (ws) => ws.map((b) => (b.name === 'Front right' ? { ...b, position: b.position.map((v, i) => v + k * u[i]!) as Board['position'] } : b)));
    expect(legsUnder(worldParts(slid), seatOf(slid)).some((b) => b.name === 'Front right')).toBe(false);
    expect(isSocketOf(seatOf(slid), rowOf(d, 'Front right'), legNamed(slid, 'Front right'))).toBe(true);
    expect(dead(slid)).toEqual([]);
  });
  it('a seat raised 2" clear of its legs (no longer under, legsUnder): its sockets still stand over them, not dead (final review 2)', () => {
    const d = bored();
    const up = mapWorld(d, (ws) => ws.map((b) => (b.name === 'Seat' ? { ...b, position: [b.position[0], b.position[1] + 2, b.position[2]] as Board['position'] } : b)));
    expect(legsUnder(worldParts(up), seatOf(up))).toEqual([]);
    expect(dead(up)).toEqual([]);
  });
  it('a bench whose legs share one lean: a deleted leg\'s socket is dead although its partner runs parallel (the partner has its own socket)', () => {
    const d0 = stoolDocument();
    const fr = d0.boards.find((b) => b.name === 'Front right')! as Board;
    const bench: SloydDocument = { ...d0, boards: d0.boards.map((b) => (b.name === 'Back left' ? { ...b, lean: fr.lean, rotation: fr.rotation, posture: fr.posture } as Board : b)) };
    const p = socketPlan(bench, seatOf(bench).id, 1, false);
    if (p === null || typeof p === 'string') throw new Error(String(p));
    const d = mapWorld(bench, (ws) => ws.map((b) => (b.name === 'Seat' ? { ...b, holes: p.holes } : b)));
    const [m1, f1] = [legNamed(d, 'Front right'), legNamed(d, 'Back left')].map((l) => leanMap(l)!.applyDir([0, 1, 0]));
    expect(Math.hypot(m1![1]! * f1![2]! - m1![2]! * f1![1]!, m1![2]! * f1![0]! - m1![0]! * f1![2]!, m1![0]! * f1![1]! - m1![1]! * f1![0]!)).toBeLessThan(1e-9);
    expect(dead(d)).toEqual([]);
    expect(dead(withoutLeg(d, 'Front right'))).toEqual([rowOf(d, 'Front right').id]);
  });
  it('the press note, verbatim', () => {
    expect(socketsDeadNote(1)).toBe('1 old socket serves no leg: see its note in Holes.');
    expect(socketsDeadNote(3)).toBe('3 old sockets serve no leg: see their notes in Holes.');
  });
});
