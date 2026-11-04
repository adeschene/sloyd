/**
 * The selected part's LINE colour (splined miters SM-R15, the user's ruling 2026-11-04): chosen by contrast against the part's own
 * colour, so every line on a selected part's faces (hole rims, mortise mouths, miter slots) stays visible. One fixed colour could
 * not: `#c8955a` is nearly lit pine (the lines vanish), and a dark line nearly vanishes on walnut. The emissive glow keeps its own
 * colour (BoardMesh's `SELECTED`); this is the lines only. Pure, so it is unit-tested (the viewport's one allowed kind of test).
 */

/** The light selected line: oak, the app's live colour (today's selected line on every part). */
export const SELECTED_EDGE_LIGHT = '#c8955a';
/** The dark selected line: measured live on pine to show the slots that `SELECTED_EDGE_LIGHT` loses. */
export const SELECTED_EDGE_DARK = '#4a3520';

/** One sRGB channel (0..255) linearised, WCAG 2.x. */
function channel(v: number): number {
  const c = v / 255;
  return c <= 0.03928 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4;
}

/** WCAG 2.x relative luminance of a `#rrggbb` colour: 0 for black, 1 for white. */
export function relativeLuminance(hex: string): number {
  const h = hex.replace(/^#/, '');
  const r = parseInt(h.slice(0, 2), 16);
  const g = parseInt(h.slice(2, 4), 16);
  const b = parseInt(h.slice(4, 6), 16);
  return 0.2126 * channel(r) + 0.7152 * channel(g) + 0.0722 * channel(b);
}

/** WCAG contrast ratio, (L1 + 0.05) / (L2 + 0.05) with L1 the lighter: 1 to 21, symmetric. */
export function contrastRatio(a: string, b: string): number {
  const la = relativeLuminance(a);
  const lb = relativeLuminance(b);
  const hi = Math.max(la, lb);
  const lo = Math.min(la, lb);
  return (hi + 0.05) / (lo + 0.05);
}

/** Whichever of the dark and light selected lines contrasts more with `face` (a `#rrggbb` part colour); a tie takes the dark. */
export function selectedEdgeColor(face: string): string {
  return contrastRatio(face, SELECTED_EDGE_LIGHT) > contrastRatio(face, SELECTED_EDGE_DARK)
    ? SELECTED_EDGE_LIGHT
    : SELECTED_EDGE_DARK;
}
