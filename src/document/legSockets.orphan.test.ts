import { describe, expect, it } from 'vitest';
import type { Board, HoleRow, SloydDocument } from './types';
import { createDocument, migrateDocument } from './document';
import { mapWorld } from './treeEdit';
import { worldParts } from './tree';
import { stoolLegs, stoolSeat } from './stoolFixture';
import { isSocketOf, legsUnder, orphanSockets, socketPlan, staleSocketOf } from './legSockets';

/**
 * fu 456 (2): a leg moved (or resized) farther than its top's half-width leaves its old socket's axis line missing the top, so
 * the line test (`staleSocketOf`) finds nothing. `orphanSockets` pairs such a socket-shaped row with the ONE leg it can be,
 * one to one: a leg with no socket and no line-stale socket, the row lying along that leg's axis. Anything ambiguous (two
 * candidates, two legs) pairs nothing, as before; a hand-bored angled hole along no leg's axis is never taken (a spindle).
 */
const world = (doc: SloydDocument) => worldParts(doc);
const seatOf = (doc: SloydDocument) => world(doc).find((b) => b.name === 'Seat')!;
const leg = (doc: SloydDocument, name: string) => world(doc).find((b) => b.name === name)!;
const legsOf = (doc: SloydDocument) => legsUnder(world(doc), seatOf(doc));
function bore(doc: SloydDocument, d = 1): SloydDocument {
  const seat = seatOf(doc);
  const p = socketPlan(doc, seat.id, d);
  if (typeof p === 'string') throw new Error(p);
  return mapWorld(doc, (w) => w.map((b) => (b.id === seat.id ? { ...b, holes: p.holes } : b)));
}
const moved = (doc: SloydDocument, name: string, dx: number, dz = 0) => mapWorld(doc, (w) => w.map((b) =>
  (b.name === name ? { ...b, position: [b.position[0] + dx, b.position[1], b.position[2] + dz] as [number, number, number] } : b)));
const withRows = (doc: SloydDocument, rows: (seat: Board) => HoleRow[]) =>
  mapWorld(doc, (w) => w.map((b) => (b.name === 'Seat' ? { ...b, holes: [...b.holes, ...rows(b)] } : b)));
const bored = () => bore(migrateDocument({ ...createDocument('Orphan'), boards: [...stoolLegs(), stoolSeat()] }));

describe('fu 456 (2): a leg moved past its top orphans its socket', () => {
  it('the line test misses it; orphanSockets pairs it; boring again replaces it IN PLACE (the id kept, no row added)', () => {
    const doc1 = bored();
    const old = seatOf(doc1).holes.find((r) => isSocketOf(seatOf(doc1), r, leg(doc1, 'Front right')))!;
    const doc2 = moved(doc1, 'Front right', -1.5);   // the top is 1.5 wide: twice its half-width
    const seat2 = seatOf(doc2);
    const fr = leg(doc2, 'Front right');
    expect(legsOf(doc2).map((b) => b.name)).toContain('Front right');
    expect(staleSocketOf(seat2, fr)).toBeNull();   // the line test's known limit (the entry's case)
    const orphans = orphanSockets(seat2, legsOf(doc2));
    expect([...orphans.entries()].map(([id, r]) => [id, r.id])).toEqual([[fr.id, old.id]]);
    const seat3 = seatOf(bore(doc2));
    expect(seat3.holes.map((r) => r.id)).toEqual(seat2.holes.map((r) => r.id));
    expect(isSocketOf(seat3, seat3.holes.find((r) => r.id === old.id)!, leg(doc2, 'Front right'))).toBe(true);
    expect(orphanSockets(seat3, legsOf(doc2)).size).toBe(0);
  });

  it('a hand-bored angled through hole from the top along no leg (a spindle) is never paired, and boring again leaves it', () => {
    const doc1 = bored();
    const spindle: HoleRow = { ...seatOf(doc1).holes[0]!, id: 'spindle', station: 7, inset: 7, tiltAlong: 0.05, tiltAcross: -0.3 };
    const doc2 = withRows(doc1, () => [spindle]);
    expect(orphanSockets(seatOf(doc2), legsOf(doc2)).size).toBe(0);
    const p = socketPlan(doc2, seatOf(doc2).id, 1);
    expect(typeof p === 'object' && p.holes).toBe(seatOf(doc2).holes);   // nothing to do: the seat's own array
    // …and with a leg moved far, the spindle is still not that leg's (it lies along no leg's axis).
    const doc3 = moved(doc2, 'Front right', -1.5);
    expect([...orphanSockets(seatOf(doc3), legsOf(doc3)).values()].map((r) => r.id)).not.toContain('spindle');
  });

  it('a socketless leg never takes a spindle hole: it gains a NEW socket and the spindle is left exactly as it was', () => {
    const doc1 = bored();
    const frOld = seatOf(doc1).holes.find((r) => isSocketOf(seatOf(doc1), r, leg(doc1, 'Front right')))!;
    const spindle: HoleRow = { ...frOld, id: 'spindle', station: 7, inset: 7, tiltAlong: 0.05, tiltAcross: -0.3 };
    // Front right's socket deleted, a spindle hole bored: the spindle is the ONLY candidate row, and it lies along no leg.
    const doc2 = mapWorld(doc1, (w) => w.map((b) => (b.name === 'Seat' ? { ...b, holes: [...b.holes.filter((r) => r.id !== frOld.id), spindle] } : b)));
    expect(orphanSockets(seatOf(doc2), legsOf(doc2)).size).toBe(0);
    const seat3 = seatOf(bore(doc2));
    expect(seat3.holes).toHaveLength(5);
    expect(seat3.holes.find((r) => r.id === 'spindle')).toEqual(spindle);
  });

  it('ambiguous: a second row along the moved leg\'s axis means two candidates, so nothing pairs (as before)', () => {
    const doc1 = bored();
    const fr0 = leg(doc1, 'Front right');
    const old = seatOf(doc1).holes.find((r) => isSocketOf(seatOf(doc1), r, fr0))!;
    // The same bore, shifted 2" along its row: parallel to the leg's axis, the old socket's twin.
    const doc2 = moved(withRows(doc1, () => [{ ...old, id: 'twin', station: old.station + 2 }]), 'Front right', -1.5);
    expect(orphanSockets(seatOf(doc2), legsOf(doc2)).size).toBe(0);
  });

  it('a leg that HAS its socket, or a line-stale one, takes no orphan', () => {
    const doc1 = bored();
    expect(orphanSockets(seatOf(doc1), legsOf(doc1)).size).toBe(0);
    const doc2 = moved(doc1, 'Front right', -0.25);   // within the top: the line test's own case
    const fr = leg(doc2, 'Front right');
    expect(staleSocketOf(seatOf(doc2), fr)).not.toBeNull();
    expect(orphanSockets(seatOf(doc2), legsOf(doc2)).size).toBe(0);
  });

  it('ambiguous: TWO socketless legs along the one row (twins of one lean) pair nothing (as before)', () => {
    const fr = stoolLegs()[0]!;
    const twin = { ...fr, id: 'twin', name: 'Twin', position: [fr.position[0], fr.position[1], fr.position[2] - 6] as [number, number, number] };
    const doc1 = bore(migrateDocument({ ...createDocument('Twins'), boards: [fr, twin, stoolSeat()] }));
    expect(seatOf(doc1).holes).toHaveLength(2);
    const twinRow = seatOf(doc1).holes.find((r) => isSocketOf(seatOf(doc1), r, leg(doc1, 'Twin')))!;
    // The twin's socket deleted, Front right moved past its top: both legs want Front right's old row.
    const doc2 = moved(mapWorld(doc1, (w) => w.map((b) => (b.name === 'Seat' ? { ...b, holes: b.holes.filter((r) => r.id !== twinRow.id) } : b))),
      'Front right', -1.5);
    expect(legsOf(doc2)).toHaveLength(2);
    expect(orphanSockets(seatOf(doc2), legsOf(doc2)).size).toBe(0);
  });
});
