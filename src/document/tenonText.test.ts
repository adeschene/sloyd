import { describe, expect, it } from 'vitest';
import { createBoard } from './document';
import type { AngleCut, Board, RoundTenon } from './types';
import { IMPERIAL, type Units } from '../units/length';
import { legCopiesDisagree, legCopiesOffSeat, tenonLine, tenonWedgeWords } from './tenonText';

const MM: Units = { display: 'metric-mm', precision: 16 };
// A 2 x 2 x 20 leg; a 1" tenon 3" long at its max end (shoulder 17 on a square end).
const leg = (extra: Partial<Board> = {}) => createBoard({ id: 'leg', name: 'Leg', length: 20, width: 2, thickness: 2, ...extra });
const top: RoundTenon = { id: 't', end: 'max', diameter: 1, length: 3 };
// An end miter whose depth runs 0.25 → 0.75 across the width: 0.5 at the centre.
const miter = (from: 'min' | 'max'): AngleCut => ({ id: `m${from}`, kind: 'miter', face: 'length', from, along: 'width', alongFrom: 'min',
  points: [[0, 0.25], [2, 0.75]] });

describe('tenonLine (round tenons spec §8)', () => {
  it('square ends, imperial: diameter, length, the end and the shoulder from the other end', () => {
    const b = leg({ tenons: [top] });
    expect(tenonLine(b, top, IMPERIAL)).toBe('1" round tenon, 3" long — at the length max end, shoulder 17" from the other end');
  });

  it('a min-end tenon: the shoulder measured from the max end', () => {
    const t: RoundTenon = { id: 't', end: 'min', diameter: 0.75, length: 2.5 };
    expect(tenonLine(leg({ tenons: [t] }), t, IMPERIAL))
      .toBe('3/4" round tenon, 2-1/2" long — at the length min end, shoulder 17-1/2" from the other end');
  });

  it('metric: every length in mm, the diameter at hole precision (0.1 mm)', () => {
    const b = leg({ tenons: [top] });
    expect(tenonLine(b, top, MM)).toBe('25.4 mm round tenon, 76 mm long — at the length max end, shoulder 432 mm from the other end');
  });

  it('mitered ends: the shoulder from the FAR end at the centre (where its miter meets the axis), not from its long point', () => {
    // Tip mitered: shoulder at 20 − 0.5 − 3 = 16.5. The foot mitered too: its centre at 0.5, so 16.5 − 0.5 = 16.
    const b = leg({ tenons: [top], angleCuts: [miter('min'), miter('max')] });
    expect(tenonLine(b, top, IMPERIAL)).toBe('1" round tenon, 3" long — at the length max end, shoulder 16" from the other end');
    // Only the foot mitered: shoulder 17, from 0.5.
    const foot = leg({ tenons: [top], angleCuts: [miter('min')] });
    expect(tenonLine(foot, top, IMPERIAL)).toBe('1" round tenon, 3" long — at the length max end, shoulder 16-1/2" from the other end');
  });

  it('a chamfered foot (its axis on the square face) is measured from the end face (review Minor 1)', () => {
    // A 1/4" corner chamfer at the min end's width-min edge: the axis (width 1) meets the uncut end face.
    const chamfer: AngleCut = { id: 'c', kind: 'chamfer', face: 'length', from: 'min', along: 'width', alongFrom: 'min', points: [[0, 0.25], [0.25, 0]] };
    const b = leg({ tenons: [top], angleCuts: [chamfer] });
    expect(tenonLine(b, top, IMPERIAL)).toBe('1" round tenon, 3" long — at the length max end, shoulder 17" from the other end');
  });

  it('a faulted tenon ends with its first fault, ruling T6b (holeLine\'s shape), imperial and metric', () => {
    const wide: RoundTenon = { ...top, diameter: 2 };
    expect(tenonLine(leg({ tenons: [wide] }), wide, IMPERIAL))
      .toBe('2" round tenon, 3" long — at the length max end, shoulder 17" from the other end — check: A round tenon must be narrower than the part\'s section.');
    expect(tenonLine(leg({ tenons: [wide] }), wide, MM))
      .toBe('50.8 mm round tenon, 76 mm long — at the length max end, shoulder 432 mm from the other end — check: A round tenon must be narrower than the part\'s section.');
  });

  it('several faults: the first, then how many more', () => {
    // Too wide AND the two would meet (12 + 9 ≥ 20).
    const a: RoundTenon = { id: 'a', end: 'max', diameter: 2, length: 12 };
    const z: RoundTenon = { id: 'z', end: 'min', diameter: 1, length: 9 };
    expect(tenonLine(leg({ tenons: [z, a] }), a, IMPERIAL))
      .toBe('2" round tenon, 12" long — at the length max end, shoulder 8" from the other end — check: A round tenon must be narrower than the part\'s section. (and 1 more)');
  });
});

// fu 1099 (h), wedge angle spec §9: the bench words print the signed turn.
describe('tenonWedgeWords: the turn (fu 1099 (h))', () => {
  const t = { id: 't', end: 'max', diameter: 1, length: 2, wedges: 1, wedgeDepth: 1, wedgeKerf: 1 / 16, wedgeSpread: 'width' } as RoundTenon;
  const U = IMPERIAL;
  it('no angle is today\'s words exactly', () => {
    expect(tenonWedgeWords(t, U)).toBe(', 1 wedge kerf 1" deep, 1/16" kerf, spreading along the width \u2014 make 1 wedge per tenon');
  });
  it('a turn prints signed, from the spread toward the other dimension, whole degrees without .0', () => {
    expect(tenonWedgeWords({ ...t, wedgeAngle: 34 }, U)).toBe(', 1 wedge kerf 1" deep, 1/16" kerf, spreading 34\u00b0 from the width toward the thickness \u2014 make 1 wedge per tenon');
    expect(tenonWedgeWords({ ...t, wedgeAngle: -34 }, U)).toContain('spreading \u221234\u00b0 from the width toward the thickness');
    expect(tenonWedgeWords({ ...t, wedgeSpread: 'thickness', wedgeAngle: 12.5 }, U)).toContain('spreading 12.5\u00b0 from the thickness toward the width');
  });
});

describe('Bore leg sockets\' leg-copies refusals (fu 1123, approved words)', () => {
  it('a copy under no seat: singular, naming the stray and the leg it copies', () => {
    expect(legCopiesOffSeat('Front right', ['Back left'])).toBe('Back left is a copy of Front right but stands under no seat, so it can\'t take the same tenon — move it back under, or unlink it or make it unique first. To bore the sockets alone, clear "Tenon the legs".');
  });
  it('several strays: plural, joined "A and B" and "A, B and C"', () => {
    expect(legCopiesOffSeat('Front right', ['Back left', 'Spare'])).toBe('Back left and Spare are copies of Front right but stand under no seat, so they can\'t take the same tenon — move them back under, or unlink them or make them unique first. To bore the sockets alone, clear "Tenon the legs".');
    expect(legCopiesOffSeat('Front right', ['A', 'B', 'C'])).toMatch(/^A, B and C are copies of Front right but stand under no seat/);
  });
  it('copies all under seats whose tenons differ: every copy named', () => {
    expect(legCopiesDisagree(['Front right', 'Front right (1)'])).toBe('Front right and Front right (1) are copies of one leg but would take different tenons — stand them alike, or unlink one or make it unique first. To bore the sockets alone, clear "Tenon the legs".');
    expect(legCopiesDisagree(['A', 'B', 'C'])).toMatch(/^A, B and C are copies of one leg/);
  });
});
