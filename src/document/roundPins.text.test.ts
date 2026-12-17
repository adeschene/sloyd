import { describe, expect, it } from 'vitest';
import { IMPERIAL } from '../units/length';
import { createBoard } from './document';
import { roundPinFaultText, roundPinText, tenonLine } from './tenonText';
import { holeLine, socketPinFaultText } from './holeText';
import { roundPin } from './tenonJoints';
import type { Board, HoleRow, RoundTenon } from './types';

// fu 1099 (d), round pins spec R10: the words. The joint fixture of `roundPins.joint.test.ts`.
const ROW: HoleRow = {
  id: 's', face: 'length', from: 'max', diameter: 1, depth: 1.5, along: 'width', alongFrom: 'min', station: 1,
  count: 1, pitch: 0, acrossFrom: 'min', inset: 1, pinDiameter: 0.25, pinAt: 0.5, pinAcross: 'width', pinFrom: 'min',
};
const T: RoundTenon = { id: 't', end: 'min', diameter: 1, length: 1.25, pinDiameter: 0.25, pinAt: 0.5, pinAcross: 'width' };
const post = (r: Partial<HoleRow> = {}): Board =>
  createBoard({ id: 'post', name: 'Post', length: 20, width: 2, thickness: 2, position: [0, 0, 0], holes: [{ ...ROW, ...r }] });
const rung = (t: Partial<RoundTenon> = {}, x = 18.75): Board =>
  createBoard({ id: 'rung', name: 'Rung', length: 10, width: 2, thickness: 2, position: [x, 0, 0], tenons: [{ ...T, ...t }] });

describe('the pin words (spec R10)', () => {
  it('the tenon line names its pin', () => {
    const b = rung();
    expect(tenonLine(b, b.tenons![0]!, IMPERIAL)).toContain(', bored for a 1/4" pin 1/2" from the shoulder');
  });

  it('the socket line names its pin', () => {
    const b = post();
    expect(holeLine(b, b.holes[0]!, IMPERIAL)).toContain(', bored across for a 1/4" pin 1/2" in from the face');
  });

  it('no pin, no words', () => {
    const b = rung({ pinDiameter: undefined, pinAt: undefined, pinAcross: undefined });
    expect(tenonLine(b, b.tenons![0]!, IMPERIAL)).not.toContain('pin');
  });

  it('the joint words', () => {
    expect(roundPinText({ state: 'pinned' }, IMPERIAL)).toBe('pinned');
    expect(roundPinText({ state: 'drawbored', draw: 0.0625 }, IMPERIAL)).toBe('drawbored 1/16"');
    expect(roundPinText({ state: 'misaligned' }, IMPERIAL)).toBe("the pin's bores don't line up — choose the pin again to re-bore them");
    expect(roundPinText({ state: 'half' }, IMPERIAL)).toBe('pinned on one side only');
  });

  it('a faulted half names its fault after its line', () => {
    const b = rung({ pinAt: 1.2 });
    expect(tenonLine(b, b.tenons![0]!, IMPERIAL)).toContain(`— check: ${roundPinFaultText('leaves-tenon')}`);
    const p = post({ pinAt: 1.45 });
    expect(holeLine(p, p.holes[0]!, IMPERIAL)).toContain(`— check: ${socketPinFaultText('leaves-socket')}`);
  });

  it('a tenon moved off its socket keeps both lines and loses the joint (Review Focus 3)', () => {
    const a = rung({}, 25), b = post();
    expect(roundPin(a, a.tenons![0]!, b, b.holes[0]!)).toBeNull();
    expect(tenonLine(a, a.tenons![0]!, IMPERIAL)).toContain('pin');
    expect(holeLine(b, b.holes[0]!, IMPERIAL)).toContain('pin');
  });
});
