import { clearOnMiss, selectByClick } from '../store/selectionGesture';
import { useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react';
import { Canvas, useFrame, useThree } from '@react-three/fiber';
import { Grid, OrbitControls, OrthographicCamera, PerspectiveCamera } from '@react-three/drei';
import * as THREE from 'three';
import { useStore } from '../store/store';
import { visibleBoards } from '../store/visibility';
import { catalogOf, flatDocument, isCovered, worldParts } from '../document/document';
import { throughSplineHalves } from '../document/splines';
import { keyHalves } from '../document/keyedMiters';
import { jointInserts } from '../document/insertCaps';
import { hasBlindMortise, looseJointsOf, looseTenonHalves, type LooseHalf } from '../document/looseTenons';
import { hasMiterKeys } from '../document/miterKeys';
import { isThroughSlot, miterSlotsOf } from '../document/miterSlots';
import { fadedFor } from './xray';
import { itemExtents } from '../document/align';
import type { Board } from '../document/document';
import { explodeOffsets, EXPLODE_SPREAD } from '../document/explode';
import { BoardMesh } from './BoardMesh';
import { Gizmo } from './Gizmo';
import { GuideMarkers } from './GuideMarkers';
import { GuideLines } from './GuideLines';
import { PlacedDims } from './PlacedDims';
import { labelFont, layoutDimLabels, paintDimLabels, placedDimsDrawn } from './dimLabels';
import { projectorFor } from './projector';
import { LiveDims } from './LiveDims';
import { GuidePicker } from './GuidePicker';
import { MoveTool } from './MoveTool';
import { OriginAxes } from './OriginAxes';
import { TapeTool } from './TapeTool';
import { SCENE_EXTENT } from './extent';
import { gridDensity } from './gridDensity';
import type { GridTier } from './gridDensity';
import { screenPixelsPerInch } from './screenScale';
import { syncSectionPlane } from './sectionPlane';
import { watchClickPairs } from './pointer';
import { orthoDistance, orthoZoom, perspectiveDistance, subsetBounds, viewDirection } from './framing';
import type { StandardView } from './framing';
import type { Vec3 } from '../document/frames';
import { keepsKey } from '../textEntry';
import type { SavedViewCamera } from '../document/types';
import { VIEW_MOVE_MS, orthoHeight, orthoZoomFor, pendingPoseReady, poseBetween, samePose } from './viewCamera';

/** The bench top the model sits on. Light, so wood tones and shadows read. */
const GROUND = '#ebe3d4';

/**
 * Half-width of the shadow camera's frustum, in inches. World units here are
 * inches, and three's default is roughly ±5 — which would clip the shadow of
 * anything more than a hand's width from the origin. See SCENE_EXTENT for
 * why this is shared with OriginAxes rather than a local constant.
 */
const SHADOW_EXTENT = SCENE_EXTENT;

const DEFAULT_EYE: [number, number, number] = [40, 30, 40];

/** Reused rather than allocated per frame in AdaptiveGrid's useFrame. */
const ORIGIN = new THREE.Vector3(0, 0, 0);

/**
 * Side length of the ground grid, in inches. SCENE_EXTENT is a half-extent —
 * the origin axes run from -SCENE_EXTENT to +SCENE_EXTENT — so doubling it
 * puts the edge of the floor exactly where the axes end, and the two read as
 * one bounded modelling space rather than two objects of different sizes.
 * A 20-foot square, far larger than any single piece of furniture.
 */
const GRID_EXTENT = SCENE_EXTENT * 2;

interface OrbitLike {
  target: THREE.Vector3;
  update: () => void;
  /** The camera these controls drive. */
  object: THREE.Camera;
}

/** Tracks click pairs on the canvas element, for BoardMesh's double-click guard. */
function ClickPairs() {
  const el = useThree((s) => s.gl.domElement);
  useEffect(() => watchClickPairs(el), [el]);
  return null;
}

/**
 * `F` frames the selection, `Home` frames the whole model. Both keep the
 * current viewing direction and only change where the camera is looking from
 * and how far away it is — the framing never re-orients the model.
 *
 * `suspended` is how the cut list reaches this. The listener is on `window`,
 * so making the app's DOM inert behind the sheet does not stop it: pressing
 * `f` while reading a printable sheet would re-frame the camera invisibly and
 * hand the user back a moved view when they close it.
 */
/** Saved views' camera access (spec §5), filled by CameraKeys: the camera and controls live inside the Canvas. */
interface CameraAccess {
  get(): SavedViewCamera | null;
  /** Apply `pendingPose` now if the live camera is ready for it; otherwise the swap effect applies it later. */
  apply(): void;
  /** Move to pose `c` over `VIEW_MOVE_MS` (fu 542); false when it must jump (another projection, reduced motion, nothing to show). */
  move(c: SavedViewCamera): boolean;
  /** Stop a move where it is. */
  stop(): void;
}

function CameraKeys({ suspended, viewRef, pendingPose, cameraRef }: {
  suspended: boolean;
  viewRef: { current: ((v: StandardView) => void) | null };
  pendingPose: { current: SavedViewCamera | null };
  cameraRef: { current: CameraAccess | null };
}) {
  const boards = useStore((s) => worldParts(s.doc));
  const hiddenIds = useStore((s) => s.hiddenIds);
  const selectedIds = useStore((s) => s.selectedIds);
  const camera = useThree((s) => s.camera);
  const controls = useThree((s) => s.controls) as OrbitLike | null;
  const size = useThree((s) => s.size);
  const canvas = useThree((s) => s.gl.domElement);
  // The move to a saved view under way (fu 542), or null. Whatever else moves the camera ends it first.
  const moving = useRef<{ from: SavedViewCamera; to: SavedViewCamera; start: number } | null>(null);

  const frame = useCallback(
    (subset: readonly Board[], toward?: Vec3) => {
      // fu 260: while exploded, frame the parts where they are DRAWN — the same offsets Viewport hands
      // BoardMesh. Read at call time: framing is an event, and explodeOffsets is cached per (doc, amount).
      const s = useStore.getState();
      const offsets = s.explode > 0 ? explodeOffsets(s.doc, s.explode * EXPLODE_SPREAD, s.explodeMode) : null;
      const bounds = subsetBounds(subset, offsets);
      if (!bounds) return;
      moving.current = null;
      const center = new THREE.Vector3(...bounds.center);
      const { radius } = bounds;

      // A standard view looks from its own direction; F / Home / the projection swap keep looking from
      // wherever the user already was. The camera's `up` is never written (standard-views spec §2.2).
      const dir = toward
        ? new THREE.Vector3(...toward)
        : camera.position.clone().sub(controls ? controls.target : new THREE.Vector3());
      if (dir.lengthSq() < 1e-6) dir.set(...DEFAULT_EYE);
      dir.normalize();

      if (camera instanceof THREE.OrthographicCamera) {
        camera.zoom = orthoZoom(radius, size.width, size.height);
        camera.position.copy(center).addScaledVector(dir, orthoDistance(radius));
      } else if (camera instanceof THREE.PerspectiveCamera) {
        camera.position.copy(center).addScaledVector(dir, perspectiveDistance(radius, camera.fov, camera.aspect));
      }

      camera.updateProjectionMatrix();
      if (controls) {
        controls.target.copy(center);
        controls.update();
      } else {
        camera.lookAt(center);
      }
    },
    [camera, controls, size.width, size.height],
  );

  useEffect(() => {
    if (suspended) return;
    const onKey = (e: KeyboardEvent) => {
      // Never steal keys from a field the user is typing in (App's own test, fu 9).
      if (keepsKey(e.target as HTMLElement, e)) return;
      if (e.ctrlKey || e.metaKey || e.altKey) return;

      let subset: readonly Board[];
      if (e.key === 'f' || e.key === 'F') {
        // The whole selection. With nothing selected this is empty and `f`
        // does nothing, exactly as before multi-select — `Home` is the key
        // that frames everything (multi-select plan, spec clarification 1).
        const set = new Set(selectedIds);
        subset = boards.filter((b) => isCovered(b.id, set));
      } else if (e.key === 'Home') {
        subset = visibleBoards(boards, hiddenIds);
      } else {
        return;
      }
      if (subset.length === 0) return;
      e.preventDefault();
      frame(subset);
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
    // `suspended` belongs in the dependency list, not just in the body: an
    // effect that reads a flag it does not depend on keeps the first value it
    // saw, which is invariant 15's failure shape in a listener.
  }, [boards, hiddenIds, selectedIds, frame, suspended]);

  // Swapping projection hands OrbitControls a fresh camera whose target is the
  // origin, which would throw the view away. Re-frame the model instead, once
  // per swap. The first camera is skipped so a restored document is not
  // re-framed on load.
  //
  // Wait for `controls.object === camera`. drei rebuilds OrbitControls for the
  // new camera a render AFTER the camera changes, so framing on the camera
  // alone writes the target into the OUTGOING controls, and the fresh ones,
  // targeting the origin, then turn the new camera to face it: zoomed for the
  // model but looking beside it. Measured live: the old controls took the
  // framed target and the new ones came up at [0, 0, 0].
  //
  // A saved view's restore (saved views spec §5) is the one swap that must NOT re-frame: App switches the
  // projection and hands over the saved pose as `pendingPose`, and re-framing would throw that pose away (the
  // spec's §1 anti-goal). So while a pose is pending this effect applies it — once the new camera and its
  // controls exist — and marks the camera framed, instead of framing; until then it does nothing. An
  // ordinary toggle has no pending pose and re-frames exactly as before.
  const framedCamera = useRef<THREE.Camera | null>(null);
  const pose = useCallback((c: SavedViewCamera) => {
    if (!controls) return;
    camera.position.set(...c.position);
    // The camera's `up` is never written (spec §2).
    if (camera instanceof THREE.OrthographicCamera && c.height !== undefined) {
      camera.zoom = orthoZoomFor(camera.top, camera.bottom, c.height);
    }
    camera.updateProjectionMatrix();
    controls.target.set(...c.target);
    controls.update();
  }, [camera, controls]);
  const applyPending = useCallback(() => {
    const pending = pendingPose.current;
    const isOrtho = camera instanceof THREE.OrthographicCamera;
    if (!pendingPoseReady(pending, isOrtho, controls !== null && controls.object === camera)) return;
    if (!pending || !controls) return;
    pose(pending);
    pendingPose.current = null;
    framedCamera.current = camera;
  }, [camera, controls, pendingPose, pose]);

  useEffect(() => {
    if (pendingPose.current) {
      if (framedCamera.current === null) framedCamera.current = camera;
      applyPending();
      return;
    }
    if (framedCamera.current === null) {
      framedCamera.current = camera;
      return;
    }
    if (framedCamera.current === camera) return;
    if (!controls || controls.object !== camera) return;
    framedCamera.current = camera;
    // Read the boards and hiddenIds imperatively: only the projection swap
    // should re-frame, and depending on `boards` here would re-frame on every
    // board edit.
    const s = useStore.getState();
    frame(visibleBoards(worldParts(s.doc), s.hiddenIds));
  }, [camera, controls, frame, applyPending, pendingPose]);

  // Fu 542: one step of a move per frame, by the clock (a throttled window arrives on time), ending on the saved pose itself, so a
  // view reached by moving is the view reached by jumping.
  useFrame(() => {
    const m = moving.current;
    if (!m) return;
    const k = (performance.now() - m.start) / VIEW_MOVE_MS;
    if (k >= 1) moving.current = null;
    pose(k >= 1 ? m.to : poseBetween(m.from, m.to, k));
  });
  // A hand on the canvas takes the camera over; so does a new camera (a projection swap).
  useEffect(() => {
    const stop = () => { moving.current = null; };
    canvas.addEventListener('pointerdown', stop, { capture: true });
    canvas.addEventListener('wheel', stop, { capture: true, passive: true });
    return () => {
      stop();
      canvas.removeEventListener('pointerdown', stop, { capture: true });
      canvas.removeEventListener('wheel', stop, { capture: true });
    };
  }, [canvas, camera]);

  // Saved views (spec §5): read the live pose; apply a pending one now when the camera is already right (same
  // projection), else the swap effect above applies it once the new camera's controls exist.
  useEffect(() => {
    const live = (): SavedViewCamera | null => {
        if (!controls || controls.object !== camera) return null;
        const p = camera.position;
        const t = controls.target;
        if (camera instanceof THREE.OrthographicCamera) {
          return {
            ortho: true,
            position: [p.x, p.y, p.z],
            target: [t.x, t.y, t.z],
            height: orthoHeight(camera.top, camera.bottom, camera.zoom),
          };
        }
        return { ortho: false, position: [p.x, p.y, p.z], target: [t.x, t.y, t.z] };
    };
    cameraRef.current = {
      // Mid-move the pose asked for is where the move ends: Save view pressed at once saves the view gone to.
      get: () => moving.current?.to ?? live(),
      apply: applyPending,
      move: (c) => {
        const from = live();
        if (!from || from.ortho !== c.ortho || samePose(from, c) || window.matchMedia?.('(prefers-reduced-motion: reduce)').matches) return false;
        moving.current = { from, to: c, start: performance.now() };
        return true;
      },
      stop: () => { moving.current = null; },
    };
    return () => { cameraRef.current = null; };
  }, [camera, controls, applyPending, cameraRef]);

  // The standard views (spec §2.2): everything visible — Home's subset — from the view's direction.
  // Read imperatively: a view is an event, not a subscription.
  useEffect(() => {
    viewRef.current = (view) => {
      const s = useStore.getState();
      frame(visibleBoards(worldParts(s.doc), s.hiddenIds), viewDirection(view));
    };
    return () => { viewRef.current = null; };
  }, [frame, viewRef]);

  return null;
}

/**
 * The just-rendered WebGL canvas copied into a 2D canvas with the placed dimensions' labels painted on (fu 622), or null when
 * there are none to paint (exploded, none placed, all off camera) or no 2D context: the caller then saves the WebGL canvas
 * as before. `width`/`height` are CSS px (R3F's `size`); the labels land at those × the renderer's pixel ratio.
 */
function withDimLabels(gl: THREE.WebGLRenderer, camera: THREE.Camera, width: number, height: number): HTMLCanvasElement | null {
  const { doc, hiddenIds, explode } = useStore.getState();
  if (explode !== 0) return null;
  const dims = placedDimsDrawn(doc, hiddenIds);
  if (dims.length === 0) return null;
  const src = gl.domElement;
  const out = document.createElement('canvas');
  out.width = src.width;
  out.height = src.height;
  const ctx = out.getContext('2d');
  if (!ctx) return null;
  const ratio = gl.getPixelRatio();
  ctx.font = labelFont(ratio);
  const boxes = layoutDimLabels(dims, doc.units, projectorFor(camera, width, height), ratio, (t) => ctx.measureText(t).width);
  if (boxes.length === 0) return null;
  ctx.drawImage(src, 0, 0);
  paintDimLabels(ctx, boxes, ratio);
  return out;
}

/**
 * Save image's clean frame (standard-views spec §3.2). `capture()` sets `clean`; the frame after that commit
 * renders the scene without selection, fading or tool markers and reads the canvas IN THE SAME TASK — the
 * drawing buffer is intact until the browser composites, so preserveDrawingBuffer (a cost on every frame)
 * stays off. A second call while one is in flight gets the same promise: one click, one file.
 */
function Capture({ clean, setClean, captureRef }: {
  clean: boolean;
  setClean: (v: boolean) => void;
  captureRef: { current: (() => Promise<Blob | null>) | null };
}) {
  const gl = useThree((s) => s.gl);
  const scene = useThree((s) => s.scene);
  const camera = useThree((s) => s.camera);
  const size = useThree((s) => s.size);
  const pending = useRef<((png: Blob | null) => void) | null>(null);
  const inFlight = useRef<Promise<Blob | null> | null>(null);

  useEffect(() => {
    captureRef.current = () => {
      if (inFlight.current) return inFlight.current;
      inFlight.current = new Promise<Blob | null>((resolve) => { pending.current = resolve; });
      setClean(true);
      return inFlight.current;
    };
    // A capture still pending at teardown resolves null and leaves nothing behind: a stale in-flight
    // promise would answer every later capture with that null, and `clean` would stay set.
    return () => {
      captureRef.current = null;
      pending.current?.(null);
      pending.current = null;
      inFlight.current = null;
      setClean(false);
    };
  }, [captureRef, setClean]);

  // useFrame's callback is refreshed in a layout effect, so `clean` here is true only once the clean
  // render has COMMITTED — the meshes and tools are already drawn clean.
  useFrame(() => {
    const resolve = pending.current;
    if (!clean || !resolve) return;
    pending.current = null;
    const finish = (png: Blob | null) => {
      inFlight.current = null;
      setClean(false);
      resolve(png);
    };
    try {
      gl.render(scene, camera);
      // Read in the SAME task as the render (the drawing buffer is not preserved). Placed dimensions' values are DOM on
      // screen, so they are painted onto a 2D copy here (fu 622), under the same `explode === 0` gate as their lines.
      const labelled = withDimLabels(gl, camera, size.width, size.height);
      (labelled ?? gl.domElement).toBlob(finish, 'image/png');
    } catch {
      finish(null);
    }
  });

  return null;
}

/**
 * The stretch line (spec §8): a translucent plane at the armed axis's WORLD position, spanning the selection's other two
 * axes plus 1" a side. View state only. No raycast, no depth write, and no clipping plane (the section cut's plane is
 * never put on this material), so it neither steals a click or a snap nor is cut away.
 */
function StretchGuide() {
  const guide = useStore((s) => s.stretchGuide);
  const doc = useStore((s) => s.doc);
  const selectedIds = useStore((s) => s.selectedIds);
  const box = useMemo(() => {
    if (!guide) return null;
    const items = itemExtents(doc, selectedIds);
    if (items.length === 0) return null;
    const min = [Infinity, Infinity, Infinity];
    const max = [-Infinity, -Infinity, -Infinity];
    for (const it of items) for (let a = 0; a < 3; a++) {
      min[a] = Math.min(min[a], it.min[a]);
      max[a] = Math.max(max[a], it.max[a]);
    }
    return { min, max };
  }, [guide, doc, selectedIds]);
  if (!guide || !box) return null;
  // The plane's own axes: u, v are the two axes other than the guide's, in order.
  const [u, v] = [0, 1, 2].filter((a) => a !== guide.axis);
  const pad = 1;
  const wu = box.max[u] - box.min[u] + 2 * pad;
  const wv = box.max[v] - box.min[v] + 2 * pad;
  const pos: [number, number, number] = [0, 0, 0];
  pos[guide.axis] = guide.at;
  pos[u] = (box.min[u] + box.max[u]) / 2;
  pos[v] = (box.min[v] + box.max[v]) / 2;
  // PlaneGeometry spans local X and Y and faces +Z: turn it onto the guide's axis (the plane is double-sided).
  const rotation: [number, number, number] =
    guide.axis === 0 ? [0, Math.PI / 2, 0] : guide.axis === 1 ? [-Math.PI / 2, 0, 0] : [0, 0, 0];
  // Local X/Y after the turn: axis 0 -> (Z, Y); axis 1 -> (X, Z); axis 2 -> (X, Y). Map the sizes accordingly.
  const [sx, sy] = guide.axis === 0 ? [wv, wu] : [wu, wv];
  return (
    <mesh position={pos} rotation={rotation} renderOrder={5} raycast={() => null}>
      <planeGeometry args={[sx, sy]} />
      <meshBasicMaterial
        color="#c8955a"
        transparent
        opacity={0.25}
        depthWrite={false}
        side={THREE.DoubleSide}
        toneMapped={false}
      />
    </mesh>
  );
}

/**
 * The ground grid, coarsening as the camera pulls back.
 *
 * One inch per cell is the app's unit and stays that way whenever an inch is
 * actually readable. Past that the grid steps up to feet and then to
 * twelve-foot lines rather than drawing sub-pixel lines — see gridDensity for
 * why, and note that this replaced a distance fade. The fade was only ever
 * masking the aliasing, it dissolved the grid into nothing, and because drei
 * fades by distance from the *camera* it behaved completely differently in
 * orthographic (whose framing parks the camera 100+ units back by
 * construction). Nothing here fades: the fade is pushed out of range (see the
 * comment at the Grid below), never set with fadeStrength={0}, which is the NaN bug.
 *
 * A metric project uses the 10 mm / 100 mm / 1 m ladder instead (gridDensity.ts).
 */
function AdaptiveGrid() {
  const camera = useThree((s) => s.camera);
  const size = useThree((s) => s.size);
  const controls = useThree((s) => s.controls) as OrbitLike | null;
  const units = useStore((s) => s.doc.units);
  // Infinitely zoomed in resolves to the finest tier of this project's ladder.
  const [tier, setTier] = useState<GridTier>(() => gridDensity(Infinity, units));

  // Re-evaluated per frame because it depends on the live camera, but only
  // committed to state when the tier actually changes — a tier change is rare
  // (a couple of zoom octaves apart), so this is a no-op on almost every frame.
  useFrame(() => {
    const target = controls ? controls.target : ORIGIN;
    const next = gridDensity(screenPixelsPerInch(camera, target, size.height), units);
    if (next.cellSize !== tier.cellSize) setTier(next);
  });

  return (
    <Grid
      args={[GRID_EXTENT, GRID_EXTENT]}
      cellSize={tier.cellSize}
      // Thickness is measured in render-target pixels, so it has to track the
      // dpr floor above or the lines come out at half weight in CSS pixels and
      // the whole grid looks washed out. These are the pre-supersampling
      // values (0.5 and 1) doubled.
      cellThickness={1}
      cellColor="#d3c7b3"
      sectionSize={tier.sectionSize}
      sectionThickness={2}
      sectionColor="#9c8f7b"
      // Deliberately NOT infiniteGrid: an infinite grid has no single
      // readable density, since however coarse the tier the lines still
      // recede to the horizon and pile into a grey haze there — which is what
      // the old distance fade was really hiding. A bounded floor is honest
      // about where the modelling space is, and every line on it is legible.
      //
      // The fade is neutralised by pushing it out of range, NOT by
      // fadeStrength={0}. drei's shader computes
      //   d = 1.0 - min(dist / fadeDistance, 1.0)
      //   alpha = (g1 + g2) * pow(d, fadeStrength)
      // so beyond fadeDistance d is 0, and pow(0.0, 0.0) is UNDEFINED in
      // GLSL: it returned 1.0 on the software renderer this was first checked
      // against and NaN on real hardware, where the `alpha <= 0.0` discard
      // then cut the grid off in a hard disc that followed the camera. With a
      // fadeDistance this large, d stays within a fraction of 1 across the
      // whole floor, so the grid is uniform and only the geometry bounds it.
      // fadeFrom={0} additionally measures from the world origin rather than
      // the camera, so nothing here can track the camera again.
      fadeDistance={100000}
      fadeFrom={0}
      followCamera={false}
    />
  );
}

interface ViewportProps {
  /** True when the viewport is drawing through an orthographic camera. */
  orthographic?: boolean;
  /** False hides the ground grid entirely. */
  showGrid?: boolean;
  /** False hides the origin axis lines entirely. Independent of `showGrid`. */
  showAxes?: boolean;
  /**
   * False hides the guide points AND withholds them as snap candidates.
   *
   * Not merely a render flag: a marker appearing over an invisible point is
   * the same defect the snap-move round avoided by skipping a board's volume
   * centre — an inference indicator hanging where nothing is drawn, which is
   * the opposite of its job. See the design's §6.
   */
  showGuides?: boolean;
  /**
   * True while something covers the viewport — App's `modalOpen`: the cut
   * list, or the Generate or Settings dialog. The camera shortcuts stop
   * listening — a `window` listener cannot see that the app is inert behind a
   * modal, so the flag has to be passed in. A prop rather than store state on
   * purpose: the modal flags are local view state,
   * outside the document and the undo stack, and putting it in the store to
   * save one prop would move it into the app's shared state for no gain.
   */
  shortcutsSuspended?: boolean;
  /** True when the selection's live overall sizes are drawn (fu 258): App view state, like `showGuides`. */
  showSizes?: boolean;
  /**
   * Filled with the viewport's imperative handle (standard-views spec §2.5). The buttons live outside the
   * Canvas and the camera inside it; a view is an event, so a handle rather than a request counter in props
   * (which would replay on remount).
   */
  handleRef?: { current: ViewportHandle | null };
}

export interface ViewportHandle {
  /** Frame everything visible from a standard view (spec §2.2). */
  showView(view: StandardView): void;
  /** Render one clean frame and return it as a PNG, or null if the canvas gave none (spec §3). */
  capture(): Promise<Blob | null>;
  /** The live camera pose for a saved view (saved views spec §5); null until the camera and controls exist. */
  getCamera(): SavedViewCamera | null;
  /**
   * Put the camera at a saved pose (spec §5). App switches the projection FIRST when the view's differs; the
   * pose then waits for the new camera and its controls and replaces that swap's re-frame.
   */
  setCamera(c: SavedViewCamera): void;
  /** `setCamera`, moving there when it can (fu 542). For the user's own Go to; the capture loop jumps. */
  goToCamera(c: SavedViewCamera): void;
  /**
   * Views out (fu 541, spec C1): resolves true once a pose handed to `setCamera` has been applied and two more frames have
   * drawn (the store-driven scene committed), false when it is still pending after 120 frames. Frames, not time: Chrome
   * throttles a window it thinks hidden to about one frame a second (measured 2026-12-12), and the pose waits on frames too.
   */
  settled(): Promise<boolean>;
}

/** The stable empty halves map (never written to): a through-slot-free document's, so no BoardMesh prop churns. */
const NO_SPLINE_HALVES: ReadonlyMap<string, LooseHalf[]> = new Map();

export function Viewport({
  orthographic = false,
  showGrid = true,
  showAxes = true,
  showGuides = true,
  shortcutsSuspended = false,
  showSizes = true,
  handleRef,
}: ViewportProps) {
  const boards = useStore((s) => worldParts(s.doc));
  const doc = useStore((s) => s.doc);
  const catalog = useStore((s) => catalogOf(s.doc));
  const explode = useStore((s) => s.explode);
  const explodeMode = useStore((s) => s.explodeMode);
  const section = useStore((s) => s.section);
  // The ONE shared plane follows the store before paint (invariant 51): a slider move is one uniform, no rebuild.
  useLayoutEffect(() => { if (section) syncSectionPlane(section); }, [section]);
  const offsets = useMemo(
    () => (explode > 0 ? explodeOffsets(doc, explode * EXPLODE_SPREAD, explodeMode) : null),
    [doc, explode, explodeMode],
  );
  const openPath = useStore((s) => s.openPath);
  const hiddenIds = useStore((s) => s.hiddenIds);
  const shown = useMemo(() => visibleBoards(boards, hiddenIds), [boards, hiddenIds]);
  // The through spline halves (through splines spec §5.2), ONCE per document (never per part or per frame): a view-state change
  // (explode, hide, X-ray, section) rebuilds nothing. Keyed by flat id, which is a world part's id. A document with no through
  // slot (every drag frame of most projects) skips the flatten and the joint search and gets ONE shared empty map.
  // The keyed miters' key halves (keyed miters spec §5) join the same map: a key is drawn as a through spline half is (flat colour,
  // FrontSide, polygon offset, inside the part's group), so BoardMesh's one `splineHalves` prop carries both. A key-free document
  // adds nothing and keeps the spline map (or the shared empty one) as it was.
  // The document is flattened ONCE here (final review I1), and a keyed part's fault-free kerfs come from `cleanKerfIds`' cache,
  // so a drag frame re-judges no kerf (viewport/keysPerf.test.ts).
  // A loose tenon's two halves (fu 909, loose tenon callouts spec §5) join the same map: each joined mortise's engaged tenon wood,
  // drawn as a key half is. A document with no blind, step-free mortise adds nothing (viewport/looseHalvesPerf.test.ts). Its joints
  // come from `looseJointsOf`, recognised once per document and shared with Properties' readers (fu 910).
  const splineHalves = useMemo(() => {
    const slotted = boards.some((b) => miterSlotsOf(b).some(isThroughSlot));
    const keyed = boards.some(hasMiterKeys);
    const loose = boards.some(hasBlindMortise);
    if (!slotted && !keyed && !loose) return NO_SPLINE_HALVES;
    const flat = flatDocument(doc);
    const through = slotted ? throughSplineHalves(flat) : NO_SPLINE_HALVES;
    if (!keyed && !loose) return through;
    const merged = new Map<string, LooseHalf[]>(through);
    if (keyed) for (const [id, hs] of keyHalves(flat)) merged.set(id, [...(merged.get(id) ?? []), ...hs]);
    if (loose) for (const [id, hs] of looseTenonHalves(flat, looseJointsOf(doc))) merged.set(id, [...(merged.get(id) ?? []), ...hs]);
    return merged.size === 0 && !slotted ? NO_SPLINE_HALVES : merged;
  }, [boards, doc]);
  // What fills the joints' slots where the section cuts them (fu 796, 805, 838): worked out only while a section is on.
  const cutting = section !== null;
  const inserts = useMemo(() => (cutting ? jointInserts(doc) : undefined), [cutting, doc]);
  const selectedIds = useStore((s) => s.selectedIds);
  const selectedSet = useMemo(() => new Set(selectedIds), [selectedIds]);
  const xray = useStore((s) => s.xray);
  const tool = useStore((s) => s.tool);

  const [clean, setClean] = useState(false);
  const viewRef = useRef<((v: StandardView) => void) | null>(null);
  const captureRef = useRef<(() => Promise<Blob | null>) | null>(null);
  const pendingPose = useRef<SavedViewCamera | null>(null);
  const cameraRef = useRef<CameraAccess | null>(null);
  useEffect(() => {
    if (!handleRef) return;
    const jump = (c: SavedViewCamera) => {
      cameraRef.current?.stop();
      pendingPose.current = c;
      cameraRef.current?.apply();
    };
    handleRef.current = {
      showView: (v) => viewRef.current?.(v),
      capture: () => captureRef.current?.() ?? Promise.resolve(null),
      getCamera: () => cameraRef.current?.get() ?? null,
      setCamera: jump,
      goToCamera: (c) => {
        if (cameraRef.current?.move(c)) pendingPose.current = null;
        else jump(c);
      },
      settled: () => new Promise<boolean>((resolve) => {
        let waited = 0;
        let after = 0;
        const tick = () => {
          if (pendingPose.current === null) { if (++after >= 2) { resolve(true); return; } }
          else if (++waited > 120) { resolve(false); return; }
          requestAnimationFrame(tick);
        };
        requestAnimationFrame(tick);
      }),
    };
    return () => { handleRef.current = null; };
  }, [handleRef]);

  // The dpr floor of 2 is an anti-aliasing measure, not a sharpness
  // preference, and it is what makes an unfaded grid viable. A 1in grid
  // inevitably has sub-pixel spacing somewhere in the frame, and supersampling
  // is the only lever that reduces the resulting moiré without hiding the
  // grid: measured by orbiting a settled camera 2 screen pixels and diffing
  // the frames, far-field churn went 6.58% (strong 1.73%) at dpr 1 to 3.17%
  // (strong 0.14%) at dpr 2 — level with what the old distance fade achieved,
  // with nothing faded away. The range form clamps devicePixelRatio rather
  // than pinning it, so a HiDPI display still renders at its native ratio
  // instead of being downsampled to 2.
  return (
    <Canvas
      shadows
      // Local clipping is per-material and costs nothing for a material whose `clippingPlanes` is empty — the section
      // cut's materials alone pay for it (invariant 51).
      onCreated={({ gl }) => { gl.localClippingEnabled = true; }}
      dpr={[2, 3]}
      // A modal tool must not change the selection as a side effect, and a
      // modified miss must not wipe a built-up selection — both rules live
      // in clearOnMiss.
      onPointerMissed={(e) => clearOnMiss(e, tool)}
      // R3F puts `style` on the wrapping div; the canvas inherits the cursor.
      // This is the only signal, other than the toolbar, that a tool is armed.
      // Any non-select tool, not `=== 'move'`: the Tape tool arms the same
      // pointer behaviour and must not read as the Select tool.
      style={{ cursor: tool === 'select' ? undefined : 'crosshair' }}
    >
      {orthographic ? (
        <OrthographicCamera makeDefault position={DEFAULT_EYE} zoom={12} near={-2000} far={4000} />
      ) : (
        <PerspectiveCamera makeDefault position={DEFAULT_EYE} fov={45} near={0.1} far={2000} />
      )}

      <color attach="background" args={[GROUND]} />
      <hemisphereLight intensity={0.55} groundColor="#bfb29e" />
      <directionalLight
        position={[60, 90, 40]}
        intensity={1.5}
        castShadow
        shadow-mapSize={[2048, 2048]}
        shadow-camera-left={-SHADOW_EXTENT}
        shadow-camera-right={SHADOW_EXTENT}
        shadow-camera-top={SHADOW_EXTENT}
        shadow-camera-bottom={-SHADOW_EXTENT}
        shadow-camera-near={0.5}
        shadow-camera-far={600}
        // Boards resting on the ground are coplanar with the receiver below;
        // without this the contact line breaks up into shadow acne.
        shadow-normalBias={0.06}
      />

      {showGrid && <AdaptiveGrid />}

      {/*
        drei's <Grid> is a custom ShaderMaterial with no shadow-map sampling, so
        it can never receive a shadow. This plane is the actual receiver:
        shadowMaterial draws nothing but the shadow itself.

        It is coplanar with the grid at y=0, which without help z-fights into a
        tiled checkerboard wherever the shadow falls. Rather than lift it — a
        floating shadow detaches visibly from a board resting on the ground —
        polygonOffset biases it toward the camera in depth only, the standard
        decal treatment, and renderOrder puts it after the grid so it darkens
        the grid lines it covers instead of being painted over by them.

        Unlike <Grid> (whose raycast geometry never matches its visual
        footprint — it's identity-rotated and only *looks* horizontal via a
        shader swap), this mesh has a real rotation-x, so its raycast surface
        is a true horizontal plane matching what the user reads as "the
        ground." R3F only raycasts objects that have registered pointer
        handlers (see internal.interaction in @react-three/fiber's events
        module), and this mesh has none, so today it is already excluded from
        click hit-testing and click-to-deselect is unaffected either way.
        raycast={() => null} makes that exclusion explicit: a handler added here
        later would register and never fire — the intent for a shadow catcher.
        NOT `raycast={null}`, though R3F reads null as the opt-out (fu 11):
        three's own Raycaster calls `object.raycast()` unconditionally, so a null
        would throw the first time anything raycast the scene directly. The
        same holds for every `() => null` in viewport/.
      */}
      <mesh
        receiveShadow
        renderOrder={2}
        rotation-x={-Math.PI / 2}
        position-y={0}
        raycast={() => null}
      >
        <planeGeometry args={[400, 400]} />
        <shadowMaterial
          opacity={0.2}
          depthWrite={false}
          polygonOffset
          polygonOffsetFactor={-4}
          polygonOffsetUnits={-4}
        />
      </mesh>

      {showAxes && <OriginAxes />}
      {/* Guide markers are world positions; while exploded they would sit away from the
          parts they belong to (invariant 16). */}
      {/* `emphasise`: a guide's selected look is chrome, like a part's, so the capture's clean frame draws none. */}
      {showGuides && explode === 0 && <GuideMarkers emphasise={!clean} />}
      {showGuides && explode === 0 && <GuideLines emphasise={!clean} />}
      {/* Placed dimensions (fu 253) do not follow the Guides toggle; exploded, their anchors would sit on unexploded parts. In Save
          image's clean frame the lines draw and `Capture` paints the values (fu 622): drei Html labels never reach the PNG. */}
      {explode === 0 && <PlacedDims clean={clean} />}
      {/* Live sizes (fu 258): the Select tool's selection only, as the Gizmo; exploded or clean for PlacedDims' reasons. */}
      {showSizes && tool === 'select' && explode === 0 && !clean && <LiveDims />}
      {/* The click on a guide or a placed dimension (selectable-guides spec §4, fu 618): Select tool only; guides only while they show. */}
      {explode === 0 && <GuidePicker enabled={tool === 'select'} guides={showGuides} />}
      <StretchGuide />

      {shown.map((board) => (
        <BoardMesh
          key={board.id}
          board={board}
          offset={offsets?.get(board.id)}
          selected={!clean && isCovered(board.id, selectedSet)}
          // Faded, but still clickable: a click outside the open assembly
          // closes it (assemblies spec §3.3). Never pass selectable={false} for this.
          // X-ray fades every part the selection does not cover (x-ray spec §3).
          faded={fadedFor(board.id, { clean, openPath, xray, selected: selectedSet })}
          onOpen={(id) => useStore.getState().openPart(id)}
          onSelect={selectByClick}
          selectable={tool === 'select'}
          color={catalog.color(board.material)}
          section={section}
          bandTypes={doc.bandTypes}
          catalog={catalog}
          xray={xray}
          splineHalves={splineHalves.get(board.id)}
          inserts={inserts?.get(board.id)}
        />
      ))}

      {/* The gizmo's handles sit over the very board whose corner the Move
          tool is trying to grab, and it captures the pointer first. There is
          no way to share the pointer between them, so it is not rendered. */}
      {tool === 'select' && explode === 0 && <Gizmo hidden={clean} />}
      <MoveTool showGuides={showGuides} hidden={clean} />
      <TapeTool showGuides={showGuides} hidden={clean} />
      <CameraKeys suspended={shortcutsSuspended} viewRef={viewRef} pendingPose={pendingPose} cameraRef={cameraRef} />
      <Capture clean={clean} setClean={setClean} captureRef={captureRef} />
      <ClickPairs />
      {/*
        Damping is OFF, and that is the fix for the grid shimmer — not a
        tuning preference.

        The tell came from the report that zooming never shimmered while
        rotating and panning always did. In three-stdlib's OrbitControls.update
        (controls/OrbitControls.js:191-238) rotate and pan are the two
        operations routed through the damping accumulator —
        `spherical.theta += sphericalDelta.theta * dampingFactor` and
        `target.addScaledVector(panOffset, dampingFactor)` — while dolly is
        applied whole: `spherical.radius = clampDistance(radius * scale)`,
        never scaled by dampingFactor. So the one input that skipped damping
        was the one input that never shimmered.

        Damping hurts twice over. During a drag it applies only dampingFactor
        of the accumulated delta per frame, so the camera advances in uneven
        decaying sub-steps that lag the pointer instead of tracking it 1:1.
        After release the residual keeps nudging the camera by ever-smaller
        amounts, and a 1px grid line still renders sub-pixel motion visibly
        long after the camera looks stopped. Raising dampingFactor 0.12 -> 0.3
        only made a smaller version of the same problem, which is why it did
        not fix the reported symptom.

        Undamped, rotate and pan track the mouse exactly and stop dead on
        release — which is also how SketchUp behaves, so it should read as
        normal rather than abrupt.
      */}
      <OrbitControls makeDefault enableDamping={false} />
    </Canvas>
  );
}
