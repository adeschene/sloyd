import { describe, expect, it } from 'vitest';
import { SELECTED_EDGE_DARK, SELECTED_EDGE_LIGHT, contrastRatio, relativeLuminance, selectedEdgeColor } from './edgeContrast';

// Expected winners worked out by hand (WCAG 2.x: each channel c = v/255 linearised as c/12.92 at or below 0.03928, else
// ((c + 0.055)/1.055)^2.4; L = 0.2126 R + 0.7152 G + 0.0722 B; ratio (L1 + 0.05)/(L2 + 0.05), L1 the lighter), not from the code:
//   DARK  #4a3520: L ≈ 0.0411        LIGHT #c8955a: L ≈ 0.3451
//   pine    #d9b98a  L ≈ 0.5128   vs DARK 6.18, vs LIGHT 1.42 → DARK
//   maple   #e6d2b5  L ≈ 0.6625   vs DARK 7.82, vs LIGHT 1.80 → DARK
//   oak     #c69c6d  L ≈ 0.3689   vs DARK 4.60, vs LIGHT 1.06 → DARK
//   plywood #cbb391  L ≈ 0.4698   vs DARK 5.71, vs LIGHT 1.32 → DARK
//   walnut  #6b4630  L ≈ 0.0772   vs DARK 1.40, vs LIGHT 3.11 → LIGHT
//   MDF     #a89a86  L ≈ 0.3316   vs DARK 4.19, vs LIGHT 1.04 → DARK
//   cherry  #a4552f  L ≈ 0.1459   vs DARK 2.15, vs LIGHT 2.02 → DARK (close: the dark line wins by about 0.14)
describe('edgeContrast', () => {
  it('relative luminance of black and white', () => {
    expect(relativeLuminance('#000000')).toBe(0);
    expect(relativeLuminance('#ffffff')).toBeCloseTo(1, 12);
  });

  it('relative luminance of a mid colour (by hand above)', () => {
    expect(relativeLuminance('#d9b98a')).toBeCloseTo(0.5128, 4);
    expect(relativeLuminance(SELECTED_EDGE_DARK)).toBeCloseTo(0.0411, 4);
    expect(relativeLuminance(SELECTED_EDGE_LIGHT)).toBeCloseTo(0.3451, 4);
  });

  it('contrast ratio is 21 for white on black, either way round', () => {
    expect(contrastRatio('#ffffff', '#000000')).toBeCloseTo(21, 12);
    expect(contrastRatio('#000000', '#ffffff')).toBeCloseTo(21, 12);
  });

  it('contrast ratios of the close case, cherry (by hand above)', () => {
    expect(contrastRatio('#a4552f', SELECTED_EDGE_DARK)).toBeCloseTo(2.152, 2);
    expect(contrastRatio('#a4552f', SELECTED_EDGE_LIGHT)).toBeCloseTo(2.016, 2);
  });

  it.each([
    ['pine', '#d9b98a', SELECTED_EDGE_DARK],
    ['maple', '#e6d2b5', SELECTED_EDGE_DARK],
    ['oak', '#c69c6d', SELECTED_EDGE_DARK],
    ['plywood', '#cbb391', SELECTED_EDGE_DARK],
    ['walnut', '#6b4630', SELECTED_EDGE_LIGHT],
    ['MDF', '#a89a86', SELECTED_EDGE_DARK],
    ['cherry', '#a4552f', SELECTED_EDGE_DARK],
  ])('a selected %s part takes the higher-contrast line', (_name, face, want) => {
    expect(selectedEdgeColor(face)).toBe(want);
  });

  it('the two colours are the ruled ones', () => {
    expect(SELECTED_EDGE_LIGHT).toBe('#c8955a');
    expect(SELECTED_EDGE_DARK).toBe('#4a3520');
  });
});
