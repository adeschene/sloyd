import { describe, expect, it } from 'vitest';
import { socketPinFaultText } from './holeText';
import { mortisePinFaultText } from './rectTenonText';

// fu 1115 (copy review of the staked pin words, `docs/copy-review-staked-pins.md`; the user took every proposal): E1, E2 — a
// stopped round pin's faults read the rect drawbore's sentences, word for word (one rule, one sentence).
describe('fu 1115: the stopped pin faults (E1, E2)', () => {
  it('stops-short and breaks-out are the rect stopped pin\'s sentences', () => {
    expect(socketPinFaultText('stops-short')).toBe('The stopped pin ends too soon to grip — bore it deeper, past the tenon by at least its own diameter.');
    expect(socketPinFaultText('breaks-out')).toBe('The stopped pin is bored so deep it would break out of the far face — bore it shallower, or right through.');
    expect(socketPinFaultText('stops-short')).toBe(mortisePinFaultText('stops-short', false));
    expect(socketPinFaultText('breaks-out')).toBe(mortisePinFaultText('breaks-out', false));
  });
});
