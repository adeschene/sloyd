import { describe, expect, it } from 'vitest';
import { looseAgainNote, looseAgainSharesJoint, looseAgainSharesKept, looseAgainSharesTenon, looseTenonedNote, looseTenonKeyText } from './looseTenonText';
import { mortiseText } from './rectTenonText';
import type { Mortise } from './types';
import { IMPERIAL } from '../units/length';

const METRIC = { display: 'metric-mm', precision: 16 } as const;

describe('the notes name doubled joints (fu 902, spec §5.7, biscuits\' tail)', () => {
  it('Loose tenon the joints', () => {
    expect(looseTenonedNote(4, [], 4)).toBe('Loose-tenoned 4 joints in 2 rows.');
    expect(looseTenonedNote(4, [], 2)).toBe('Loose-tenoned 4 joints, 2 in 2 rows.');
    expect(looseTenonedNote(1, [], 1)).toBe('Loose-tenoned 1 joint in 2 rows.');
    expect(looseTenonedNote(4, [])).toBe('Loose-tenoned 4 joints.');
    expect(looseTenonedNote(0, [])).toBe('Nothing loose-tenoned.');
  });

  it('Loose tenon again', () => {
    expect(looseAgainNote(4, [], 4)).toBe('Loose-tenoned 4 joints again in 2 rows.');
    expect(looseAgainNote(4, [], 2)).toBe('Loose-tenoned 4 joints again, 2 in 2 rows.');
    expect(looseAgainNote(4, [])).toBe('Loose-tenoned 4 joints again.');
    expect(looseAgainNote(2, [], 0, [['Front left', 'Rail 2']])).toBe('Loose-tenoned 2 joints again, and 1 more through linked parts: Front left – Rail 2.');
  });
});

/* Round-ended mortises Task 7 (spec §8, fu 898): the Plans key and the Properties line name round ends. Drafts for the copy review. */
describe('round-ended words (fu 898)', () => {
  const m: Mortise = { id: 'm', face: 'width', from: 'min', along: 'length', alongFrom: 'min', station: 5, acrossFrom: 'min', inset: 0.75, long: 2, short: 0.25, depth: 1 };
  const r: Mortise = { ...m, ends: 'round' };
  it('the Plans key: round-ended mortise(s); square and Domino keys unchanged', () => {
    expect(looseTenonKeyText([r, { ...r, id: 'n' }], IMPERIAL)).toBe('Loose tenon, 2 round-ended mortises 1/4" × 2", 1" deep');
    expect(looseTenonKeyText([r], IMPERIAL)).toBe('Loose tenon, 1 round-ended mortise 1/4" × 2", 1" deep');
    expect(looseTenonKeyText([r, r, r, r], IMPERIAL, 2)).toBe('Loose tenon, 2 rows of 2 round-ended mortises 1/4" × 2", 1" deep');
    expect(looseTenonKeyText([m, m], IMPERIAL)).toBe('Loose tenon, 2 mortises 1/4" × 2", 1" deep');
    expect(looseTenonKeyText([r], METRIC)).toBe('Loose tenon, 1 round-ended mortise 6 mm × 51 mm, 25 mm deep');
  });
  it('the Properties line: a round-ended mortise says so; square and Domino lines unchanged', () => {
    expect(mortiseText(r, IMPERIAL)).toBe(mortiseText(m, IMPERIAL).replace(/^Mortise /, 'Round-ended mortise '));
    expect(mortiseText(m, IMPERIAL).startsWith('Mortise ')).toBe(true);
    expect(mortiseText({ ...m, domino: '5x30', short: 5 / 25.4, long: 19 / 25.4 }, IMPERIAL).startsWith('Mortise for a Domino')).toBe(true);
  });
});

describe('Loose tenon again\'s kept-joint reasons (fu 941, copy review fu 945)', () => {
  it('name the other joint or tenon and the remedy, through linked parts', () => {
    expect(looseAgainSharesJoint('Front right', 'Front right', 'Apron (3)'))
      .toBe('it shares a mortise with Front right – Apron (3) through linked parts; select that joint too, or unlink Front right');
    expect(looseAgainSharesKept('Top rail', 'Left stile')).toBe('it shares a mortise with Top rail – Left stile, which stays as it is');
    expect(looseAgainSharesTenon('Right stile', 'Rail'))
      .toBe('it shares a mortise with Rail\'s tenon in Right stile through linked parts; unlink Right stile to change it');
  });
});
