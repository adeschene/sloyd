import { useEffect, useLayoutEffect, useMemo, useRef } from 'react';
import { useThree } from '@react-three/fiber';
import * as THREE from 'three';
import { isAnyLine } from '../document/document';
import type { Guide } from '../document/document';
import { useStore } from '../store/store';
import { visibleGuides } from '../store/visibility';
import { isToggleModifier } from '../store/selectionGesture';
import { isPartMesh } from './BoardMesh';
import { CLICK_DRAG_SLOP_PX } from './pointer';
import { dimLineUnder, DIM_PICK_PX, placedDimsDrawn } from './dimLabels';
import { projectorFor, ndcDepth } from './projector';
import { PICK_RADIUS_PX, pickGuide } from './snapPick';
import type { Vec3 } from './snapPick';
import { SCENE_EXTENT } from './extent';
import { alongRay, dragDirection, draggedOffset, heldPoint, offsetDirections } from './dimDrag';
import { snapToGrid } from '../document/geometry';
import { sub } from '../document/vec';

/**
 * How far BEYOND the first part hit the occluder depth is taken, in world inches. A line lying ON a part's face (a
 * line-face hit's line, an edge line) must stay pickable, but `pickGuide` compares the line's closest point with the
 * occluder, two different points; 1/16" behind the face lets the line on it win while a line inside or behind the part
 * still loses (the controller's ruling; a line within 1/16" behind a face is pickable through it, negligibly).
 */
const OCCLUDER_BEYOND_INCHES = 0.0625;

type Picked = { kind: 'dimension' | 'guide'; id: string };

/** The dimension whose value is drawn under the pointer, by the labels' own boxes on the page; the nearest centre of several. */
const labelUnder = (x: number, y: number): string | null => {
  let best: string | null = null;
  let bestAt = Infinity;
  for (const label of document.querySelectorAll<HTMLElement>('[data-placed-dimension]')) {
    const r = (label.closest('.dim-label') ?? label).getBoundingClientRect();
    if (r.width === 0 || x < r.left || x > r.right || y < r.top || y > r.bottom) continue;
    const at = Math.hypot(x - (r.left + r.right) / 2, y - (r.top + r.bottom) / 2);
    if (at < bestAt) { best = label.dataset.placedDimension ?? null; bestAt = at; }
  }
  return best;
};

/** A press on the selected dimension (fu 616): what it took hold of, and once it has travelled which way its line goes. */
interface DimDrag { id: string; pointer: number; x: number; y: number; at: Vec3; run: Vec3; start: Vec3; along: { d: Vec3; from: number } | null }

/** Reused for every pick: a per-event allocation would churn on each pointermove. */
const raycaster = new THREE.Raycaster();
const ndc = new THREE.Vector2();
const beyond = new THREE.Vector3();
const hits: THREE.Intersection[] = [];

/**
 * The viewport pick of what is not a part: a click in the Select tool on a guide point or a construction line selects it
 * (selectable-guides spec §4; Shift, Ctrl or Cmd toggles), and one on a placed dimension's value or line selects that (fu 618).
 * Renders nothing; mounted while nothing is exploded, `guides` following the Guides toggle, and listens only while `enabled`
 * (the Select tool).
 *
 * ONE DECIDER for dimension, guide, part and miss (spec §4.1): a dimension's value (what is on top of everything), then a
 * guide, then a dimension's line, then R3F's part or nothing. One component, because two would both hear every click.
 * R3F connects its DOM handlers, `click` and `dblclick` among them, to the Canvas's WRAPPING DIV in the bubble phase, and one `click` drives both a mesh's `onClick` and the Canvas's
 * `onPointerMissed` (`handlePointer` in @react-three/fiber's events module). These listeners are CAPTURE-phase on the
 * canvas element inside that div, so they run first; on a guide hit `stopPropagation` keeps the click from ever
 * reaching the div, so neither the part click nor the miss runs for it. On a miss they do nothing and R3F proceeds as
 * before. `watchClickPairs`' own capture listeners sit on the same element and still run (stopPropagation does not stop
 * listeners on the current target).
 *
 * A press on the dimension ALREADY selected drags its line off its points (fu 616, `dimDrag.ts`); on any other it orbits, as everywhere.
 * One store gesture from the moment it leaves the click slop (inv 4), the camera controls held off meanwhile. It ends on release,
 * a lost pointer, or the selection going (Escape, a delete, another tool); where it had got to stays, and undo takes it back whole.
 *
 * The guide is chosen by `pickGuide` (screen space, never a raycast of a line: spec §2). The occluder is the first PART
 * the cursor ray hits, raycast directly against the meshes `isPartMesh` tags (their section-aware raycast applies, inv
 * 51; hidden parts are not mounted). A point is never occluded (its marker draws `depthTest: false`).
 */
export function GuidePicker({ enabled, guides: withGuides }: { enabled: boolean; guides: boolean }) {
  const guides = useStore((s) => s.doc.guides);
  const doc = useStore((s) => s.doc);
  const hiddenIds = useStore((s) => s.hiddenIds);
  const dims = useMemo(() => placedDimsDrawn(doc, hiddenIds), [doc, hiddenIds]);
  const hiddenGuideIds = useStore((s) => s.hiddenGuideIds);
  // Filtered in a memo, never in a selector (inv 43).
  const shown = useMemo(() => (withGuides ? visibleGuides(guides, hiddenGuideIds) : []), [withGuides, guides, hiddenGuideIds]);

  // The handlers read the latest of both here, so a document change never resubscribes them: the blur of a typed field commits
  // between a press and its click, and a new subscription would have forgotten the press.
  const now = useRef({ dims, shown });
  useLayoutEffect(() => { now.current = { dims, shown }; }, [dims, shown]);

  const gl = useThree((s) => s.gl);
  const camera = useThree((s) => s.camera);
  const scene = useThree((s) => s.scene);
  const size = useThree((s) => s.size);
  // A ref, not a dep: the camera controls being rebuilt must not end a drag's subscription (as `Gizmo`'s).
  const orbit = useRef<{ enabled: boolean } | null>(null);
  orbit.current = useThree((s) => s.controls) as { enabled: boolean } | null;

  useEffect(() => {
    if (!enabled) return;
    const el = gl.domElement;
    const project = projectorFor(camera, size.width, size.height);

    const cursorOf = (clientX: number, clientY: number) => {
      const rect = el.getBoundingClientRect();
      return { x: clientX - rect.left, y: clientY - rect.top };
    };
    /** The world ray through a canvas point (left set on `raycaster`, which `occluderDepth` goes on to use). */
    const rayAt = (cursor: { x: number; y: number }) => {
      ndc.set((cursor.x / size.width) * 2 - 1, -(cursor.y / size.height) * 2 + 1);
      raycaster.setFromCamera(ndc, camera);
      const { origin, direction } = raycaster.ray;
      return { origin: [origin.x, origin.y, origin.z] as Vec3, dir: [direction.x, direction.y, direction.z] as Vec3 };
    };

    /** The guide under the pointer, or null. */
    const pickAt = (clientX: number, clientY: number, list: Guide[]): string | null => {
      if (list.length === 0) return null;
      const cursor = cursorOf(clientX, clientY);
      const ray = rayAt(cursor);
      // The occluder only ever removes LINES, so a pick with none that finds nothing, or a point, is already the answer.
      // Only when a line wins is the scene raycast and the pick re-run (most hover frames never raycast).
      const first = pickGuide(list, project, cursor, ray, PICK_RADIUS_PX, SCENE_EXTENT, null);
      if (first === null || !list.some((g) => g.id === first && isAnyLine(g))) return first;
      return pickGuide(list, project, cursor, ray, PICK_RADIUS_PX, SCENE_EXTENT, occluderDepth());
    };

    /** NDC depth just beyond the first part the (already set) ray hits, or null when it hits none. */
    const occluderDepth = (): number | null => {
      const parts: THREE.Object3D[] = [];
      scene.traverse((o) => { if (isPartMesh(o)) parts.push(o); });
      hits.length = 0;
      raycaster.intersectObjects(parts, false, hits);
      const first = hits[0];
      hits.length = 0;
      if (!first) return null;
      beyond.copy(raycaster.ray.direction).multiplyScalar(first.distance + OCCLUDER_BEYOND_INCHES).add(raycaster.ray.origin);
      return ndcDepth(camera, beyond);
    };

    const under = (clientX: number, clientY: number): Picked | null => {
      const { dims, shown } = now.current;
      const label = dims.length > 0 ? labelUnder(clientX, clientY) : null;
      if (label !== null) return { kind: 'dimension', id: label };
      const guide = pickAt(clientX, clientY, shown);
      if (guide !== null) return { kind: 'guide', id: guide };
      if (dims.length === 0) return null;
      const line = dimLineUnder(dims, project, cursorOf(clientX, clientY), DIM_PICK_PX);
      return line === null ? null : { kind: 'dimension', id: line };
    };

    // Where the primary button last went down, for the click-versus-drag test.
    let press: { x: number; y: number } | null = null;
    // What the most recent click selected here, so the dblclick that follows it is stopped too: a double-click on a
    // guide must never open the assembly behind it, nor reach `onPointerMissed` (a dblclick is a click event to R3F).
    let lastClickHit: Picked | null = null;

    let drag: DimDrag | null = null;
    // The click a finished drag lets go into is nobody's: R3F never saw its press, and would judge it by an older one.
    let swallow = false;

    /** The selected dimension's line taken hold of, when the press is on it and it is a length: an angle has no offset. */
    const holdOf = (e: PointerEvent): DimDrag | null => {
      const { selectedDimension, doc, tool } = useStore.getState();
      if (selectedDimension === null || tool !== 'select') return null;
      const hit = under(e.clientX, e.clientY);
      if (hit?.kind !== 'dimension' || hit.id !== selectedDimension) return null;
      const d = doc.dimensions.find((x) => x.id === hit.id);
      const drawn = now.current.dims.find((x) => x.id === hit.id);
      if (!d || d.axis === 'angle' || !drawn) return null;
      const [p, q] = [drawn.line[0]!, drawn.line[1]!];
      const at = heldPoint(drawn, project, cursorOf(e.clientX, e.clientY));
      return { id: d.id, pointer: e.pointerId, x: e.clientX, y: e.clientY, at, run: sub(q, p), start: d.offset ?? [0, 0, 0], along: null };
    };

    const endDrag = () => {
      const was = drag;
      if (!was) return;
      drag = null; // first: releasing the capture comes back here
      if (el.hasPointerCapture(was.pointer)) el.releasePointerCapture(was.pointer);
      if (orbit.current) orbit.current.enabled = true;
      el.style.cursor = '';
      if (was.along) { swallow = true; useStore.getState().endGesture(); }
    };

    const onDrag = (e: PointerEvent) => {
      if (!drag || e.pointerId !== drag.pointer) return;
      const { selectedDimension, setDimensionOffset, doc, beginGesture } = useStore.getState();
      // Let go of meanwhile (Escape, a delete, undo of the dimension itself).
      if (selectedDimension !== drag.id) { endDrag(); return; }
      const move = { x: e.clientX - drag.x, y: e.clientY - drag.y };
      const ray = rayAt(cursorOf(e.clientX, e.clientY));
      if (!drag.along) {
        if (Math.hypot(move.x, move.y) <= CLICK_DRAG_SLOP_PX) return;
        const d = dragDirection(offsetDirections(drag.run), drag.at, move, project);
        const from = d && alongRay(drag.at, d, rayAt(cursorOf(drag.x, drag.y)));
        if (!d || from === null) return;
        drag.along = { d, from };
        el.style.cursor = 'grabbing';
        beginGesture();
      }
      const t = alongRay(drag.at, drag.along.d, ray);
      if (t === null) return;
      setDimensionOffset(drag.id, draggedOffset(drag.start, drag.along.d, t - drag.along.from, (v) => snapToGrid(v, doc.units)));
    };

    const onPointerUp = (e: PointerEvent) => {
      if (drag && e.pointerId === drag.pointer) endDrag();
    };

    const onPointerDown = (e: PointerEvent) => {
      if (e.button !== 0) return;
      swallow = false;
      press = { x: e.clientX, y: e.clientY };
      if (drag) return; // a second finger
      drag = holdOf(e);
      if (!drag) return;
      // Neither an orbit nor R3F's press.
      e.stopPropagation();
      if (orbit.current) orbit.current.enabled = false;
      el.setPointerCapture(e.pointerId);
    };

    const onClick = (e: MouseEvent) => {
      if (swallow) { swallow = false; e.stopPropagation(); return; }
      const again = lastClickHit !== null;
      lastClickHit = null;
      if (e.button !== 0 || !press) return;
      // Read imperatively, as the tools read the store in their handlers: the render closure could be stale.
      if (useStore.getState().tool !== 'select') return;
      // A press that travelled is an orbit or a pan, not a click (the same slop BoardMesh and R3F's miss apply).
      if (Math.hypot(e.clientX - press.x, e.clientY - press.y) > CLICK_DRAG_SLOP_PX) return;
      const hit = under(e.clientX, e.clientY);
      if (hit === null) return; // A miss: R3F decides part or nothing, as before.
      e.stopPropagation();
      lastClickHit = hit;
      if (hit.kind === 'guide') useStore.getState().selectGuide(hit.id, isToggleModifier(e));
      // The second click of a double-click must not let go what the first one took.
      else if (e.detail < 2 || !again) useStore.getState().selectDimension(hit.id);
    };

    const onDoubleClick = (e: MouseEvent) => {
      if (lastClickHit !== null) e.stopPropagation();
    };

    // Hover (spec §4.3): a pointer cursor over what a click would take, and a dimension's own highlight. At most ONE pick per animation frame, from the latest
    // pointer position; none while a button is held (an orbit or pan).
    let frame = 0;
    let at: { x: number; y: number } | null = null;
    let pointing = '';
    const setPointing = (next: '' | 'pointer' | 'grab') => {
      if (next === pointing) return;
      pointing = next;
      // The canvas's own style: '' falls back to what it inherits from the Canvas's wrapping div.
      el.style.cursor = next;
    };
    // Only what this pointer lit is put out: the Dimensions list lights its own rows.
    let lit: string | null = null;
    const point = (id: string | null) => {
      if (id === lit) return;
      const { hoveredDimension, setHoveredDimension } = useStore.getState();
      if (id !== null || hoveredDimension === lit) setHoveredDimension(id);
      lit = id;
    };
    const hover = () => {
      frame = 0;
      if (!at) return;
      const hit = under(at.x, at.y);
      // The selected length can be dragged; anything else here is there to be clicked.
      const { selectedDimension, doc } = useStore.getState();
      const held = hit?.kind === 'dimension' && hit.id === selectedDimension && doc.dimensions.some((d) => d.id === hit.id && d.axis !== 'angle');
      setPointing(hit === null ? '' : held ? 'grab' : 'pointer');
      point(hit?.kind === 'dimension' ? hit.id : null);
    };
    const onPointerMove = (e: PointerEvent) => {
      if (drag) return;
      if (e.buttons !== 0) {
        at = null;
        setPointing('');
        point(null);
        return;
      }
      at = { x: e.clientX, y: e.clientY };
      if (frame === 0) frame = requestAnimationFrame(hover);
    };
    const onPointerLeave = () => {
      if (drag) return;
      at = null;
      setPointing('');
      point(null);
    };

    el.addEventListener('pointerdown', onPointerDown, true);
    el.addEventListener('click', onClick, true);
    el.addEventListener('dblclick', onDoubleClick, true);
    el.addEventListener('pointermove', onDrag);
    el.addEventListener('pointermove', onPointerMove);
    el.addEventListener('pointerup', onPointerUp);
    el.addEventListener('pointercancel', onPointerUp);
    el.addEventListener('lostpointercapture', onPointerUp);
    el.addEventListener('pointerleave', onPointerLeave);
    return () => {
      el.removeEventListener('pointerdown', onPointerDown, true);
      el.removeEventListener('click', onClick, true);
      el.removeEventListener('dblclick', onDoubleClick, true);
      el.removeEventListener('pointermove', onDrag);
      el.removeEventListener('pointermove', onPointerMove);
      el.removeEventListener('pointerup', onPointerUp);
      el.removeEventListener('pointercancel', onPointerUp);
      el.removeEventListener('lostpointercapture', onPointerUp);
      endDrag();
      el.removeEventListener('pointerleave', onPointerLeave);
      if (frame !== 0) cancelAnimationFrame(frame);
      setPointing('');
      point(null);
    };
    // `size.width`/`.height` rather than `size`, so a re-created size object does not resubscribe. The guides and dimensions come
    // through `now`, never as deps (above): the press and the last hit are per-subscription.
  }, [enabled, gl, camera, scene, size.width, size.height]);

  return null;
}
