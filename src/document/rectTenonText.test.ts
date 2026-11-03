import { createBoard } from './document';
import type { AngleCut, Mortise, RectTenon } from './types';
import { rectTenonLine, mortiseLine, mortiseText } from './rectTenonText';
import { IMPERIAL } from '../units/length';

const METRIC = { display: 'metric-mm' as const, precision: 16 };
const slope = (deg: number) => Math.tan((deg * Math.PI) / 180);

const apron = (over: Partial<Parameters<typeof createBoard>[0]> = {}) =>
  createBoard({ id: 'a', name: 'Apron', length: 20, width: 3, thickness: 0.75, ...over });
const tenon: RectTenon = { id: 't', end: 'min', length: 0.5625, width: 2.25, widthFrom: 'min', widthInset: 0.375, thickness: 0.25, thicknessFrom: 'min', thicknessInset: 0.25 };
const leg = (over: Partial<Parameters<typeof createBoard>[0]> = {}) =>
  createBoard({ id: 'l', name: 'Leg', length: 16, width: 1.5, thickness: 1.5, ...over });
const mortise: Mortise = { id: 'm', face: 'width', from: 'min', along: 'length', alongFrom: 'max', station: 1.375, acrossFrom: 'min', inset: 0.75, long: 1, short: 0.25, depth: 0.625 };

describe('the rectangular tenon line (apron tenons spec §5.3)', () => {
  it('a square end: size, length, and what the length includes', () => {
    expect(rectTenonLine(apron({ rectTenons: [tenon] }), tenon, IMPERIAL))
      .toBe('Tenon 1/4" × 2-1/4", 9/16" long — length includes it');
  });
  it('a mitred end (the stool apron): shoulders at the end-cut angle', () => {
    const miter: AngleCut = { id: 'c', kind: 'miter', face: 'length', from: 'min', along: 'width', alongFrom: 'min', points: [[0, 0], [3, 0.5]] };
    const b = apron({ rectTenons: [tenon], angleCuts: [miter] });
    expect(rectTenonLine(b, tenon, IMPERIAL))
      .toBe('Tenon 1/4" × 2-1/4", 9/16" long — length includes it; shoulders at the end-cut angle');
  });
  it('metric prints whole millimetres', () => {
    expect(rectTenonLine(apron({ rectTenons: [tenon] }), tenon, METRIC))
      .toBe('Tenon 6 mm × 57 mm, 14 mm long — length includes it');
  });
  it('a faulted tenon ends with its first fault and how many more', () => {
    const wide = { ...tenon, width: 5 };
    const line = rectTenonLine(apron({ rectTenons: [wide] }), wide, IMPERIAL);
    expect(line).toMatch(/^Tenon 1\/4" × 5", 9\/16" long — length includes it — check: A tenon needs a size/);
  });
});

describe('the wedge kerf words (through-tenons spec §7.3)', () => {
  const wedged: RectTenon = { ...tenon, length: 2, width: 2.25, wedges: 2, wedgeDepth: 1.5, wedgeKerf: 0.0625 };
  it('says how many kerfs, how deep, how wide and how many wedges to make', () => {
    expect(rectTenonLine(apron({ rectTenons: [wedged] }), wedged, IMPERIAL))
      .toBe('Tenon 1/4" × 2-1/4", 2" long — length includes it, 2 wedge kerfs 1-1/2" deep, 1/16" kerf — make 2 wedges per tenon');
  });
  it('one kerf is singular', () => {
    const one = { ...wedged, wedges: 1 as const };
    expect(rectTenonLine(apron({ rectTenons: [one] }), one, IMPERIAL))
      .toBe('Tenon 1/4" × 2-1/4", 2" long — length includes it, 1 wedge kerf 1-1/2" deep, 1/16" kerf — make 1 wedge per tenon');
  });
  it('metric prints whole millimetres', () => {
    expect(rectTenonLine(apron({ rectTenons: [wedged] }), wedged, METRIC))
      .toBe('Tenon 6 mm × 57 mm, 51 mm long — length includes it, 2 wedge kerfs 38 mm deep, 2 mm kerf — make 2 wedges per tenon');
  });
  it('a wedges fault has its own words', () => {
    const bad = { ...wedged, wedgeDepth: 2 };
    expect(rectTenonLine(apron({ rectTenons: [bad] }), bad, IMPERIAL)).toMatch(/check: The wedge kerfs must be 1 to 3/);
  });
});

describe('the mortise line (apron tenons spec §5.3)', () => {
  it('a square untilted mortise: size, depth, face, station and inset as a hole row prints them', () => {
    expect(mortiseLine(leg({ mortises: [mortise] }), mortise, IMPERIAL))
      .toBe('Mortise 1/4" × 1" × 5/8" deep in the width face (min side), centred 1-3/8" from the length max end and 3/4" in from the thickness min side');
  });
  it('a stool leg: the tilt words are a hole row\'s, the turn in degrees', () => {
    const m = { ...mortise, tiltAlong: slope(12), tiltAcross: slope(8), twist: slope(3) };
    expect(mortiseText(m, IMPERIAL)).toBe(
      'Mortise 1/4" × 1" × 5/8" deep in the width face (min side), centred 1-3/8" from the length max end and 3/4" in from the thickness min side, '
      + 'chopped 14.3° off square on a 33.5° sightline from the length, depth measured along the bit, turned 3.0°');
  });
  it('one tilt names its end; no twist, no turn', () => {
    const m = { ...mortise, tiltAlong: slope(10) };
    expect(mortiseText(m, IMPERIAL)).toMatch(/, chopped 10\.0° off square toward the length min end, depth measured along the bit$/);
  });
  it('metric', () => {
    expect(mortiseLine(leg({ mortises: [mortise] }), mortise, METRIC))
      .toBe('Mortise 6 mm × 25 mm × 16 mm deep in the width face (min side), centred 35 mm from the length max end and 19 mm in from the thickness min side');
  });
  it('a faulted mortise is judged with the band types and appends its fault', () => {
    const big = { ...mortise, long: 4 };
    expect(mortiseLine(leg({ mortises: [big] }), big, IMPERIAL, [])).toBe(
      `${mortiseText(big, IMPERIAL)} — check: The mortise would run off its face or into another feature — move it or make it smaller. (and 1 more)`);
  });
});

describe('the haunch words (through-tenons spec §7.3)', () => {
  const haunched: RectTenon = { ...tenon, length: 1.5, haunchFrom: 'max', haunchInset: 0, haunchLength: 0.375 };
  it('to the edge', () => {
    expect(rectTenonLine(apron({ rectTenons: [haunched] }), haunched, IMPERIAL))
      .toBe('Tenon 1/4" × 2-1/4", 1-1/2" long — length includes it, haunched 3/8" long to the width max side');
  });
  it('stopping short of the edge', () => {
    const t = { ...haunched, haunchFrom: 'min' as const, haunchInset: 0.25 };
    expect(rectTenonLine(apron({ rectTenons: [t] }), t, IMPERIAL))
      .toBe('Tenon 1/4" × 2-1/4", 1-1/2" long — length includes it, haunched 3/8" long, stopping 1/4" short of the width min side');
  });
  it('metric prints whole millimetres', () => {
    const t = { ...haunched, haunchInset: 0.25 };
    expect(rectTenonLine(apron({ rectTenons: [t] }), t, METRIC))
      .toBe('Tenon 6 mm × 57 mm, 38 mm long — length includes it, haunched 10 mm long, stopping 6 mm short of the width max side');
  });
  it('a haunch-free line is unchanged byte for byte', () => {
    expect(rectTenonLine(apron({ rectTenons: [tenon] }), tenon, IMPERIAL)).toBe('Tenon 1/4" × 2-1/4", 9/16" long — length includes it');
  });
  it('a haunch fault has its own words', () => {
    const bad = { ...haunched, haunchLength: 2 };
    expect(rectTenonLine(apron({ rectTenons: [bad] }), bad, IMPERIAL)).toMatch(/check: The haunch must be shorter than the tenon/);
  });
});

describe('mortiseText: a stepped mortise (haunched tenons spec §7.3)', () => {
  it('adds how far, toward which end and how deep the step runs; a step-free line is unchanged', () => {
    // alongFrom max: long runs toward length min, so the `min` side steps toward the length max end.
    expect(mortiseText({ ...mortise, haunchSide: 'min', haunchLong: 0.75, haunchDepth: 0.4375 }, IMPERIAL)).toBe(
      'Mortise 1/4" × 1" × 5/8" deep in the width face (min side), centred 1-3/8" from the length max end and 3/4" in from the thickness min side, stepped 3/4" more at the length max end, 7/16" deep');
    expect(mortiseText({ ...mortise, haunchSide: 'max', haunchLong: 0.75, haunchDepth: 0.4375 }, IMPERIAL)).toMatch(/, stepped 3\/4" more at the length min end, 7\/16" deep$/);
    expect(mortiseText(mortise, IMPERIAL)).toBe('Mortise 1/4" × 1" × 5/8" deep in the width face (min side), centred 1-3/8" from the length max end and 3/4" in from the thickness min side');
  });
});

