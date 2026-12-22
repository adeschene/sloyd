import type { SavedViewCamera } from '../document/types';

/**
 * Saved views' camera helpers (saved views spec §2, §5). Pure, so the viewport's camera writes have something
 * tested under them; the viewport itself is verified in a real browser.
 *
 * An orthographic view stores the visible world HEIGHT, not three's pixel `zoom`: `zoom` is pixels per world
 * unit, so the same zoom in a taller window shows more of the model. `top`/`bottom` are the camera's frustum
 * (drei sizes them in CSS pixels from the canvas), read at save time and again at restore time.
 */
export function orthoHeight(top: number, bottom: number, zoom: number): number {
  return (top - bottom) / zoom;
}

/** The inverse of `orthoHeight` for the camera at restore time: the zoom that shows `height` inches. */
export function orthoZoomFor(top: number, bottom: number, height: number): number {
  return (top - bottom) / height;
}

/**
 * Whether a pending restore can be applied now: there is one, the live camera is the projection it was saved
 * in, and OrbitControls already drive that camera (`controls.object === camera`). drei rebuilds the controls a
 * render after a projection swap; writing the target before then lands it in the OUTGOING controls.
 */
export function pendingPoseReady(
  pending: SavedViewCamera | null,
  isOrtho: boolean,
  controlsOnCamera: boolean,
): boolean {
  return pending !== null && pending.ortho === isOrtho && controlsOnCamera;
}

/** How long the camera takes to reach a saved view (fu 542), milliseconds. */
export const VIEW_MOVE_MS = 350;

/** Whether two poses are close enough that moving between them would show nothing. */
export function samePose(a: SavedViewCamera, b: SavedViewCamera): boolean {
  const near = (p: readonly number[], q: readonly number[]) => p.every((x, i) => Math.abs(x - q[i]!) < 1e-6);
  return a.ortho === b.ortho && near(a.position, b.position) && near(a.target, b.target) && Math.abs((a.height ?? 0) - (b.height ?? 0)) < 1e-6;
}

/**
 * The pose a fraction `k` (0..1, eased here) of the way from `a` to `b`, two poses in one projection (fu 542). The camera ORBITS: its
 * target slides, and its place about the target goes by turn, height angle and distance, the shorter way round, so it neither cuts
 * through the model nor rolls (OrbitControls keep world up). The distance and an orthographic height change by ratio, which looks even.
 */
export function poseBetween(a: SavedViewCamera, b: SavedViewCamera, k: number): SavedViewCamera {
  const t = k <= 0 ? 0 : k >= 1 ? 1 : k * k * (3 - 2 * k);
  const mix = (x: number, y: number) => x + (y - x) * t;
  const ratio = (x: number, y: number) => (x > 0 && y > 0 ? x * (y / x) ** t : mix(x, y));
  const about = (c: SavedViewCamera) => {
    const [x, y, z] = [0, 1, 2].map((i) => c.position[i]! - c.target[i]!) as [number, number, number];
    const r = Math.hypot(x, y, z);
    return { r, turn: Math.atan2(x, z), down: r > 0 ? Math.acos(Math.max(-1, Math.min(1, y / r))) : 0 };
  };
  const p = about(a), q = about(b);
  let swing = q.turn - p.turn;
  if (swing > Math.PI) swing -= 2 * Math.PI;
  if (swing < -Math.PI) swing += 2 * Math.PI;
  const turn = p.turn + swing * t, down = mix(p.down, q.down), r = ratio(p.r, q.r);
  const target: [number, number, number] = [mix(a.target[0], b.target[0]), mix(a.target[1], b.target[1]), mix(a.target[2], b.target[2])];
  return {
    ortho: b.ortho,
    position: [target[0] + r * Math.sin(down) * Math.sin(turn), target[1] + r * Math.cos(down), target[2] + r * Math.sin(down) * Math.cos(turn)],
    target,
    ...(b.height !== undefined ? { height: ratio(a.height ?? b.height, b.height) } : {}),
  };
}
