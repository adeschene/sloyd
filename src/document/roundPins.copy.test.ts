import { describe, expect, it } from 'vitest';
import { IMPERIAL, type Units } from '../units/length';
import { ROUND_PIN_REAMED_DRAW, ROUND_PIN_SQUARE, ROUND_PIN_TEXT, roundPinDrawBound, roundPinSideOption, roundPinText } from './tenonText';
import { socketPinFaultText } from './holeText';

// fu 1111 (copy review of the round pin and peg words, 2026-12-17): the user took every proposal on
// `docs/copy-review-round-pins.md`. The words are pinned LITERALLY here (never through the constants they test).
const METRIC: Units = { display: 'metric-mm', precision: 16 };

describe('fu 1111: the round pin words', () => {
  it('A4: the pin is measured in from the socket\'s face', () => {
    expect(ROUND_PIN_TEXT.at).toBe("In from the socket's face");
  });

  it('A7: Bored from names a side in the app\'s face words, a length end as an end', () => {
    expect(roundPinSideOption('width', 'min', '2"')).toBe('Width face — min side, 2" through');
    expect(roundPinSideOption('thickness', 'max', '1-1/2"')).toBe('Thickness face — max side, 1-1/2" through');
    expect(roundPinSideOption('length', 'max', '18"')).toBe('Length — max end, 18" through');
  });

  it('C3: one pin, so its bores (not "pins") fail to line up', () => {
    expect(roundPinText({ state: 'misaligned' }, IMPERIAL)).toBe("the pin's bores don't line up");
  });

  it('D2: the draw bound in the document\'s own units, once', () => {
    expect(roundPinDrawBound(1 / 8, IMPERIAL)).toBe('the draw runs from 0 to 1/8".');
    const metric = roundPinDrawBound(1 / 8, METRIC);
    expect(metric).toMatch(/^the draw runs from 0 to [\d.]+ mm\.$/);
    expect(metric).not.toContain('"');
    expect(metric).not.toContain('3.175');
  });

  it('D5, D6: no field the user cannot reach, no promise of a later feature', () => {
    expect(ROUND_PIN_REAMED_DRAW).toBe('a reamed joint takes no draw.');
    expect(ROUND_PIN_SQUARE).toBe("a pin can't be bored square to both parts here — a leaning part or a tilted socket takes no pin.");
  });

  it('E3, E4, E6: the socket faults', () => {
    expect(socketPinFaultText('not-plain')).toBe('A pin is bored across a single hole with no counterbore, open edge or cam — remove the pin.');
    expect(socketPinFaultText('tilted')).toBe("A pin can't be bored across a tilted socket — remove the pin.");
    expect(socketPinFaultText('leaves-socket')).toBe("The pin's bore would miss the socket — move it toward the socket's middle.");
  });

  it('no round pin word says "yet"', () => {
    for (const f of ['not-plain', 'tilted', 'bad-axis', 'leaves-socket', 'too-wide', 'meets'] as const) expect(socketPinFaultText(f)).not.toMatch(/\byet\b/);
    expect(ROUND_PIN_SQUARE).not.toMatch(/\byet\b/);
  });
});
