import { describe, expect, it } from 'vitest';
import {
  biscuitSizeLabel, biscuitSizeWithArticle, biscuitSlotNoun, biscuitSlotKeyText, biscuitTypeName, biscuitTooSmall, biscuitTooShort,
  buttTooNarrow, buttPartTooThin, buttTooThin, buttTooShortFor, buttBiscuitedNote,
} from './biscuitText';
import { IMPERIAL } from '../units/length';

const IMP = IMPERIAL;

describe('one size label (fu 848)', () => {
  it('labels and articles', () => {
    expect(['0', '10', '20', 'H9', 'FF'].map((z) => biscuitSizeLabel(z as never))).toEqual(['#0', '#10', '#20', 'H9', 'FF']);
    expect(['0', '10', '20', 'H9', 'FF'].map((z) => biscuitSizeWithArticle(z as never))).toEqual(['a #0', 'a #10', 'a #20', 'an H9', 'an FF']);
  });
  it('FF and H9 at every site', () => {
    expect(biscuitSlotNoun('FF')).toBe('FF biscuit slot');
    expect(biscuitSlotKeyText('H9')).toBe('Biscuit slot H9');
    expect(biscuitTypeName('FF')).toBe('FF biscuits');
    expect(biscuitTooSmall('A', 'B', 'FF')).toBe('The miter between A and B is too small for an FF biscuit.');
    expect(biscuitTooShort('A', 'B', 2, 'FF')).toBe('The miter between A and B is too short for 2 FF biscuits.');
    expect(buttTooNarrow('H9', 2, 2.25, IMP)).toBe('the joint is 2" long, and an H9 biscuit needs 2-1/4"');
    expect(buttPartTooThin('Divider', 'FF', 0.4375, IMP)).toBe('Divider is too thin for an FF biscuit (needs 7/16")');
    expect(buttTooThin('FF', 0.3125, IMP)).toBe('the joint is too thin for an FF biscuit (needs 5/16")');
    expect(buttTooShortFor(1, 'H9')).toBe('too short for 1 H9 biscuit');
    expect(buttBiscuitedNote(2, ['FF', 'H9'], [])).toBe('Biscuited 2 joints with FF and H9 biscuits.');
    // Fu 860: one small size is named (it needs a cutter of its own), one standard size is not; three are listed.
    expect(buttBiscuitedNote(1, ['FF'], [])).toBe('Biscuited 1 joint with FF biscuits.');
    expect(buttBiscuitedNote(3, ['20', '0', 'H9'], [])).toBe('Biscuited 3 joints with #20, #0 and H9 biscuits.');
  });
  it('the # sizes are byte for byte', () => {
    expect(biscuitSlotNoun('0')).toBe('#0 biscuit slot');
    expect(biscuitSlotKeyText('10')).toBe('Biscuit slot #10');
    expect(biscuitTypeName('20')).toBe('#20 biscuits');
    expect(biscuitTooSmall('A', 'B', '0')).toBe('The miter between A and B is too small for a #0 biscuit.');
    expect(biscuitTooShort('A', 'B', 1, '10')).toBe('The miter between A and B is too short for 1 #10 biscuit.');
    expect(buttTooNarrow('0', 2, 2.4375, IMP)).toBe('the joint is 2" long, and a #0 biscuit needs 2-7/16"');
    expect(buttPartTooThin('Divider', '0', 0.4375, IMP)).toBe('Divider is too thin for a #0 biscuit (needs 7/16")');
    expect(buttTooThin('0', 0.3125, IMP)).toBe('the joint is too thin for a #0 biscuit (needs 5/16")');
    expect(buttTooShortFor(2, '20')).toBe('too short for 2 #20 biscuits');
    expect(buttBiscuitedNote(6, ['20', '10'], [])).toBe('Biscuited 6 joints with #20 and #10 biscuits.');
  });
});
