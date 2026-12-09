import { describe, expect, it } from 'vitest';
import { dovetailMisfitNote } from './dovetailText';
import { IMPERIAL, type Units } from '../units/length';
import type { DovetailMisfit } from './dovetails';

const METRIC: Units = { display: 'metric-mm', precision: 1 };
const m: DovetailMisfit = { part: 'l', dovetail: 'd1', partner: 'f', stored: 0.75, wanted: 0.5, lap: null, pastPartner: false };
const TAIL = 'select both parts and Dovetail them again.';

describe('dovetailMisfitNote (fu 514)', () => {
  it('through: stored, partner, wanted thickness', () => {
    expect(dovetailMisfitNote(m, 'Front', IMPERIAL)).toBe(`This dovetail is 3/4" deep, but Front is now 1/2" thick — ${TAIL}`);
  });
  it('half-blind or lipped: names the lap', () => {
    expect(dovetailMisfitNote({ ...m, stored: 0.5, wanted: 0.375, lap: 0.25 }, 'Front', IMPERIAL))
      .toBe(`This dovetail is 1/2" deep, but Front now takes 3/8" (5/8" less its 1/4" lap) — ${TAIL}`);
  });
  it('metric: whole mm', () => {
    expect(dovetailMisfitNote(m, 'Front', METRIC)).toBe(`This dovetail is 19 mm deep, but Front is now 13 mm thick — ${TAIL}`);
  });
  it('past the partner (a thinned max-position part): says the end runs past it, both lap forms', () => {
    const PAST = 'move Back to meet this end, then select both parts and Dovetail them again.'
      + ' Or select Back with every part at its corners and Dovetail them again, which moves it out.';
    expect(dovetailMisfitNote({ ...m, partner: 'b', pastPartner: true }, 'Back', IMPERIAL))
      .toBe(`This dovetail is 3/4" deep, but Back is now 1/2" thick and this end runs past it — ${PAST}`);
    expect(dovetailMisfitNote({ ...m, partner: 'b', stored: 0.5, wanted: 0.125, lap: 0.25, pastPartner: true }, 'Back', IMPERIAL))
      .toBe(`This dovetail is 1/2" deep, but Back now takes 1/8" (3/8" less its 1/4" lap) and this end runs past it — ${PAST}`);
  });
});
