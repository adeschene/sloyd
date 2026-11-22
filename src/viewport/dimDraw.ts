/** The drawing contract shared by placed dimensions (fu 253) and live sizes (fu 258): one home, never copied. */

export const TICK = 0.5;
// Hoisted. The lines themselves are `DimLine` (DimLine.tsx), never drei's `<Line>`: drei rebuilds its geometry and
// disposes its material on every new `points`, which recompiled the line shader on each step of a drag (review V6).
export const noRaycast = () => null;
/** The labels' z-index range. drei's default (`[16777271, 0]`) puts every label above the whole app, and the viewport makes
 *  no stacking context to hold it, so the labels showed over the Plans sheet and any dialog or menu (browser check 8). Kept
 *  at the bottom of the root context: the viewport's own controls (z-index 2) and every overlay sit above them. Hoisted. */
export const LABEL_Z: [number, number] = [1, 0];

/** A CSS colour token read once (styles.css); the fallback only serves a DOM without styles. */
export function tokenColor(name: string, fallback: string): string {
  try {
    const v = getComputedStyle(document.documentElement).getPropertyValue(name).trim();
    return v || fallback;
  } catch {
    return fallback;
  }
}
