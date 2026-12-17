import { describe, expect, it } from 'vitest';
import { createBoard } from './document';
import { socketPinFarWall, socketPinFaults, socketPinHole } from './socketPins';
import { holeLine, socketPinFaultText } from './holeText';
import { IMPERIAL } from '../units/length';
import type { Board, HoleRow } from './types';

// fu 1106 (staked pins spec K2, K5, K7; plan Task 2): the seat's half — a stopped bore, a tilted socket judged by extent.
// A 14 × 14 × 1-1/2 seat, a 1" through socket from the underside (thickness min), tilted along the length (0.2 per inch).
const ROW: HoleRow = {
  id: 's', face: 'thickness', from: 'min', diameter: 1, depth: 'through', along: 'length', alongFrom: 'min', station: 3,
  count: 1, pitch: 0, acrossFrom: 'min', inset: 3, tiltAlong: 0.2,
  pinDiameter: 0.25, pinAt: 0.75, pinAcross: 'length', pinFrom: 'min',
};
const seat = (r: Partial<HoleRow> = {}): Board =>
  createBoard({ id: 'seat', name: 'Seat', length: 14, width: 14, thickness: 1.5, position: [0, 0, 0], holes: [{ ...ROW, ...r }] });

// The geometry, worked here (never read back from the code under test): the bit (0.2, 0, 1) normalised; the pin runs along
// +length from the length-min face; the angle θ between them has sin θ = 1 / √1.04.
const n = Math.sqrt(1.04);
const u = [0.2 / n, 0, 1 / n];
const sinT = 1 / n;
const axisX = 3 + 0.75 * u[0]!; // the socket axis point the pin crosses, its length coordinate
const farWall = axisX + 0.5 / sinT; // the socket's far wall along the pin, from the length-min face

describe('the stopped bore (K2, K5)', () => {
  it('is blind to its depth; without a stop it is today\'s through bore', () => {
    const h = socketPinHole(seat({ pinDepth: 6 }), seat({ pinDepth: 6 }).holes[0]!)!;
    expect(h.through).toBe(false);
    expect(h.depth).toBe(6);
    expect(h.reach).toBe(6);
    const t = socketPinHole(seat(), seat().holes[0]!)!;
    expect(t.through).toBe(true);
    expect(t.depth).toBe(14);
  });

  it('crosses the socket axis pinAt ALONG the tilted bit', () => {
    const h = socketPinHole(seat(), seat().holes[0]!)!;
    expect(h.centre[0]).toBe(0);
    expect(h.centre[1]).toBeCloseTo(3, 12);
    expect(h.centre[2]).toBeCloseTo(0.75 * u[2]!, 12);
  });

  it('the far wall is the socket wall along the pin, from the pin\'s face', () => {
    expect(socketPinFarWall(seat(), seat().holes[0]!)).toBeCloseTo(farWall, 12);
  });
});

describe('faults on a tilted socket (K7)', () => {
  it('a tilt is no longer a fault', () => {
    expect(socketPinFaults(seat(), seat().holes[0]!)).toEqual([]);
  });

  it('stops-short: the stop must pass the far wall by one pin diameter (equal is clean)', () => {
    const edge = farWall + 0.25;
    expect(socketPinFaults(seat({ pinDepth: edge }), seat({ pinDepth: edge }).holes[0]!)).toEqual([]);
    expect(socketPinFaults(seat({ pinDepth: edge - 1e-6 }), seat({ pinDepth: edge - 1e-6 }).holes[0]!)).toEqual(['stops-short']);
  });

  it('breaks-out: at least 1/16" of wood past the stopped tip (equal is clean)', () => {
    expect(socketPinFaults(seat({ pinDepth: 14 - 1 / 16 }), seat({ pinDepth: 14 - 1 / 16 }).holes[0]!)).toEqual([]);
    expect(socketPinFaults(seat({ pinDepth: 14 - 1 / 16 + 1e-6 }), seat({ pinDepth: 14 - 1 / 16 + 1e-6 }).holes[0]!)).toEqual(['breaks-out']);
  });

  it('leaves-socket uses the pin\'s extent along the tilted axis, r / sin θ', () => {
    // The socket is 1.5 / u[2] long along its bit; the pin's half-extent along it is 0.125 / sin θ.
    const L = 1.5 / u[2]!;
    const top = L - 0.125 / sinT;
    expect(socketPinFaults(seat({ pinAt: top - 1e-6 }), seat({ pinAt: top - 1e-6 }).holes[0]!)).toEqual([]);
    expect(socketPinFaults(seat({ pinAt: top + 1e-6 }), seat({ pinAt: top + 1e-6 }).holes[0]!)).toContain('leaves-socket');
    const low = 0.125 / sinT;
    expect(socketPinFaults(seat({ pinAt: low + 1e-6 }), seat({ pinAt: low + 1e-6 }).holes[0]!)).toEqual([]);
    expect(socketPinFaults(seat({ pinAt: low - 1e-6 }), seat({ pinAt: low - 1e-6 }).holes[0]!)).toContain('leaves-socket');
  });

  it('too-wide is the pin\'s width against the socket\'s, whatever the angle', () => {
    expect(socketPinFaults(seat({ pinDiameter: 0.99 }), seat({ pinDiameter: 0.99, pinAt: 0.75 }).holes[0]!)).not.toContain('too-wide');
    expect(socketPinFaults(seat({ pinDiameter: 1 }), seat({ pinDiameter: 1 }).holes[0]!)).toContain('too-wide');
  });
});

describe('words (drafts for the copy review, K12)', () => {
  it('the new faults have sentences; a stopped pin\'s line names its stop', () => {
    expect(socketPinFaultText('stops-short')).toMatch(/deeper/);
    expect(socketPinFaultText('breaks-out')).toMatch(/right through/);
    const b = seat({ pinDepth: 6 });
    expect(holeLine(b, b.holes[0]!, IMPERIAL)).toContain(', stopped 6" deep from the length min end');
  });
});
