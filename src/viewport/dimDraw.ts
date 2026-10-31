/** The drawing contract shared by placed dimensions (fu 253) and live sizes (fu 258): one home, never copied. */

export const TICK = 0.5;
// Hoisted: nothing allocated per render may reach drei (its Line rebuilds geometry on a new `points`).
export const noRaycast = () => null;
export const COMMON = { depthTest: false, depthWrite: false, transparent: true, toneMapped: false, renderOrder: 9, raycast: noRaycast } as const;
/** The labels' z-index range. drei's default (`[16777271, 0]`) puts every label above the whole app, and the viewport makes
 *  no stacking context to hold it, so the labels showed over the Plans sheet and any dialog or menu (browser check 8). Kept
 *  at the bottom of the root context: the viewport's own controls (z-index 2) and every overlay sit above them. Hoisted, as
 *  COMMON is. */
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
