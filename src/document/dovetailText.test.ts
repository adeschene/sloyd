import { describe, expect, it } from 'vitest';
import { dovetailMisfitNote } from './dovetailText';
import { IMPERIAL, type Units } from '../units/length';
import type { DovetailMisfit } from './dovetails';

const METRIC: Units = { display: 'metric-mm', precision: 1 };
const m: DovetailMisfit = { part: 'l', dovetail: 'd1', partner: 'f', stored: 0.75, wanted: 0.5, lap: null, pastPartner: false };
const TAIL = 'select both parts and Dovetail them again.';

describe('dovetailMisfitNote (fu 514)', () => {
  it('through: stored, partner, wanted thickness', () => {
    expect(dovetailMisfitNote(m, 'Front', IMPERIAL)).toBe(`Cut 3/4" deep for Front, which is now 1/2" thick — ${TAIL}`);
  });
  it('half-blind or lipped: names the lap', () => {
    expect(dovetailMisfitNote({ ...m, stored: 0.5, wanted: 0.375, lap: 0.25 }, 'Front', IMPERIAL))
      .toBe(`Cut 1/2" deep for Front, which now takes 3/8" (its lap 1/4") — ${TAIL}`);
  });
  it('metric: whole mm', () => {
    expect(dovetailMisfitNote(m, 'Front', METRIC)).toBe(`Cut 19 mm deep for Front, which is now 13 mm thick — ${TAIL}`);
  });
  it('past the partner (a thinned max-position part): says the end runs past it, both lap forms', () => {
    const PAST = 'this end now runs past Back: bring them back together, then select both parts and Dovetail them again.';
    expect(dovetailMisfitNote({ ...m, partner: 'b', pastPartner: true }, 'Back', IMPERIAL))
      .toBe(`Cut 3/4" deep for Back, which is now 1/2" thick — ${PAST}`);
    expect(dovetailMisfitNote({ ...m, partner: 'b', stored: 0.5, wanted: 0.125, lap: 0.25, pastPartner: true }, 'Back', IMPERIAL))
      .toBe(`Cut 1/2" deep for Back, which now takes 1/8" (its lap 1/4") — ${PAST}`);
  });
});
