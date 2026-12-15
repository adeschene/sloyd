import { describe, expect, it } from 'vitest';
import type { Board, HoleRow, RoundTenon } from './types';
import { createBoard } from './document';
import { builtTenons } from './roundTenons';
import { holeFaults } from './holeFaults';
import { boreAlongAxis, partAxis } from './legSockets';
import { seatedIn, tenonMeetsBore } from './tenonJoints';

// fu 449, tapered sockets spec §6: a reamed joint seats only both-tapered, one angle, coaxial, agreeing at the mouth within 1/64".
// An upright 2 x 2 x 20 leg at the origin, a 1" tenon 3" long at its top (shoulder y = 17, tip y = 20); a flat 10 x 10 x 1-1/2
// seat whose underside is y = 18.5, a socket bored up from the underside on the leg's axis (x = z = 1): the mouth 1.5" above the
// shoulder, where a 6° tenon is 1 − 3·tan 3° across.
const k = Math.tan((6 * Math.PI) / 360);
const T: RoundTenon = { id: 't', end: 'max', diameter: 1, length: 3, taper: 6 };
const mouthD = 1 - 3 * k;
const leg = (t: RoundTenon = T, x = 0): Board => createBoard({ id: 'L', name: 'Leg', length: 20, width: 2, thickness: 2, posture: 'upright', position: [x, 0, 0], tenons: [t] });
const ROW: HoleRow = { id: 's', face: 'thickness', from: 'min', diameter: mouthD, depth: 'through', along: 'length', alongFrom: 'min',
  station: 5, count: 1, pitch: 0, acrossFrom: 'min', inset: 5, taper: 6 };
const seat = (row: HoleRow = ROW, y = 18.5): Board => createBoard({ id: 'S', name: 'Seat', length: 10, width: 10, thickness: 1.5, position: [-4, y, -4], holes: [row] });
const seated = (l: Board, s: Board) => seatedIn(l, builtTenons(l)[0]!, s, s.holes[0]!);

describe('seating a reamed joint (spec §6)', () => {
  it('the fixture: the socket is on the leg\'s axis, fault-free, and the tenon builds', () => {
    expect(boreAlongAxis(seat(), ROW, partAxis(leg()))).toBe(true);
    expect(holeFaults(seat(), ROW)).toEqual([]);
    expect(builtTenons(leg())).toHaveLength(1);
  });
  it('a fitted pair seats', () => expect(seated(leg(), seat())).toBe(true));
  it('the hint: a reamed socket off the axis meets a tenon of its angle, never one of another (spec §6)', () => {
    // Raked 0.05 across (off the leg's axis, the tenon still inside its circle): not seated, but "there".
    const off = seat({ ...ROW, tiltAcross: 0.05 });
    expect(boreAlongAxis(off, off.holes[0]!, partAxis(leg()))).toBe(false);
    expect(seated(leg(), off)).toBe(false);
    const meets = (t: RoundTenon) => tenonMeetsBore(leg(t), builtTenons(leg(t))[0]!, off);
    expect(meets(T)).toBe(true);
    expect(meets({ ...T, taper: 8 })).toBe(false);
    const { taper: _t, ...straight } = T;
    expect(meets({ ...straight, diameter: mouthD })).toBe(false);
  });
  it('the mouth diameter off by 1/128" seats; by 1/32" does not', () => {
    expect(seated(leg(), seat({ ...ROW, diameter: mouthD + 1 / 128 }))).toBe(true);
    expect(seated(leg(), seat({ ...ROW, diameter: mouthD - 1 / 128 }))).toBe(true);
    expect(seated(leg(), seat({ ...ROW, diameter: mouthD + 1 / 32 }))).toBe(false);
    expect(seated(leg(), seat({ ...ROW, diameter: mouthD - 1 / 32 }))).toBe(false);
  });
  it('the mouth is read where it is: the seat raised 1/2" fits a 1/2"-further-in diameter, not the old one', () => {
    expect(seated(leg(), seat({ ...ROW, diameter: 1 - 4 * k }, 19))).toBe(true);
    // 1/16" of a 6° cone is ~0.052" of diameter: past 1/64".
    expect(seated(leg(), seat(ROW, 19))).toBe(false);
  });
  it('another angle does not seat', () => {
    expect(seated(leg({ ...T, taper: 6.5 }), seat())).toBe(false);
    expect(seated(leg(), seat({ ...ROW, taper: 6.5 }))).toBe(false);
  });
  it('a straight tenon in a reamed socket, or a reamed tenon in a straight bore, never seats', () => {
    const { taper: _t, ...straight } = T;
    const { taper: _r, ...plain } = ROW;
    expect(seated(leg(straight), seat({ ...ROW, diameter: 1 }))).toBe(false);
    expect(seated(leg(), seat({ ...plain, diameter: mouthD }))).toBe(false);
    expect(seated(leg(), seat({ ...plain, diameter: 1 }))).toBe(false);
    // A straight joint seats as before.
    expect(seated(leg(straight), seat({ ...plain, diameter: 1 }))).toBe(true);
  });
  it('the shoulder inside the socket does not seat (the seat lowered past it)', () => {
    // The underside at 16.5: the shoulder (17) is 1/2" inside the bore; the diameter typed to the tenon's at the mouth plane.
    expect(seated(leg(), seat({ ...ROW, diameter: 1 + k }, 16.5))).toBe(false);
  });
  it('a socket bored from the top (narrowing toward the shoulder) does not seat', () => {
    // From the top face the mouth is at y = 20, 3" above the shoulder, where the tenon is 1 − 6·tan 3° across.
    expect(seated(leg(), seat({ ...ROW, from: 'max', diameter: 1 - 6 * k }))).toBe(false);
  });
  it('off the axis does not seat', () => {
    expect(seated(leg(T, 1 / 16), seat())).toBe(false);
  });
});
