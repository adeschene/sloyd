import { describe, expect, it } from 'vitest';
import { looseAgainNote, looseTenonedNote } from './looseTenonText';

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
  });
});
