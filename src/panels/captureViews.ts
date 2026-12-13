import type { SavedViewCamera } from '../document/types';
import type { SavedView } from '../document/types';
import type { ViewSnapshot } from '../store/store';
import type { ViewportHandle } from '../viewport/Viewport';

/** One saved view's picture (views out, fu 541). */
export interface ViewCapture { id: string; name: string; png: Blob }

interface CaptureDeps {
  store: () => {
    doc: { views: readonly SavedView[] };
    viewSnapshot: () => ViewSnapshot | null;
    showViewForCapture: (id: string) => SavedView | null;
    restoreViewSnapshot: (snap: ViewSnapshot) => void;
  };
  viewport: () => Pick<ViewportHandle, 'getCamera' | 'setCamera' | 'settled' | 'capture'> | null;
  /** The live projection (App's `orthographic`, read through a ref so it is current across awaits) and its setter. */
  ortho: () => boolean;
  setOrtho: (ortho: boolean) => void;
}

/**
 * The capture loop (views out spec C1): ONE home for going through the saved views and picturing each. Returns a function
 * that, per call, remembers the live view (store snapshot, camera, projection), shows each saved view in list order
 * (`showViewForCapture`, no history; the projection switched first when it differs; the pose through `setCamera`), waits
 * for `settled()`, captures one clean frame, and then — also after a failure — puts back the store snapshot, the
 * projection and the camera, and waits for that pose too. A second call while one runs, a refused snapshot (mid-gesture)
 * and no viewport each return `[]`. A view whose pose never settles, or a refused one, ends the run early: the pictures
 * taken so far are returned. Writes no document and no history.
 */
export function viewCapturer(deps: CaptureDeps): () => Promise<ViewCapture[]> {
  let running = false;
  return async () => {
    const vp = deps.viewport();
    if (running || !vp) return [];
    const snap = deps.store().viewSnapshot();
    if (!snap) return [];
    running = true;
    const camera: SavedViewCamera | null = vp.getCamera();
    const wasOrtho = deps.ortho();
    const out: ViewCapture[] = [];
    try {
      for (const { id } of [...deps.store().doc.views]) {
        const view = deps.store().showViewForCapture(id);
        if (!view) break;
        if (view.camera.ortho !== deps.ortho()) deps.setOrtho(view.camera.ortho);
        vp.setCamera(view.camera);
        if (!(await vp.settled())) break;
        const png = await vp.capture();
        if (png) out.push({ id: view.id, name: view.name, png });
      }
    } finally {
      deps.store().restoreViewSnapshot(snap);
      if (deps.ortho() !== wasOrtho) deps.setOrtho(wasOrtho);
      if (camera) {
        vp.setCamera(camera);
        await vp.settled();
      }
      running = false;
    }
    return out;
  };
}
