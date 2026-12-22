import type { ToggleModifiers } from '../store/selectionGesture';
import { useEffect, useMemo } from 'react';
import * as THREE from 'three';
import { halfGeometry } from './halfGeometry';
import { CAP_DARKEN, EDGE_DARKEN, capOutlineColor } from './capOutline';
import {
  boardCenter, boardExtents, cutHoleRims, keptBySection, leanMap, partGeometry, pointToLocalXYZ, sectionCaps,
  sectionPlaneOf, stockChecks, solidWorldBox, wholeBoard,
} from '../document/document';
import { leans } from '../document/lean';
import type { Board, Section, V3 } from '../document/document';
import { bandGlueLines, glueSeams } from '../document/glueSeams';
import { isGlass, type BandType } from '../document/types';
import type { MaterialCatalog } from '../document/materials';
import { bandedMesh, bandLooks, bandReadSignature, bandViewSignature } from './bandFaces';
import { drawsVoid, holeVoidGeometry } from './holeVoids';
import { halvesSignature, insertsSignature } from './halvesSignature';
import type { ThreeEvent } from '@react-three/fiber';
import { faceGrainKinds, grainFamily } from './grainFaces';
import { mortiseInStock, mortiseLines, mortisesOf } from '../document/mortises';
import { isThroughSlot, miterSlotsOf, miterSlotSignature } from '../document/miterSlots';
import type { ConvexPiece } from '../document/hulls';
import { miterSlotInStock } from '../document/miterSlotFaults';
import { biscuitSlotSignature, biscuitSlotsOf, faceSlotLines } from '../document/biscuitSlots';
import { biscuitSlotInStock } from '../document/biscuitSlotFaults';
import { miterKeysOf, miterKeySignature } from '../document/miterKeys';
import { miterKeyInStock } from '../document/miterKeyFaults';
import { kerfLineSet } from '../document/keySolids';
import { slotDrawing } from '../document/slotSolids';
import { bodyMesh, boardUVs, boardUVSignature, drawsAsBox, holesMesh, mortisesMesh, partMesh, plugFacesMesh } from './grainTiling';
import { capFill } from './capFill';
import { geometryBoard, shapedPart } from '../document/profiles';
import { insertCaps, type InsertHalf } from '../document/insertCaps';
import { grainTexture } from './grainTexture';
import { CLICK_DRAG_SLOP_PX, clickPairStartedWithDrag } from './pointer';
import { NO_PLANES, SECTION_PLANES } from './sectionPlane';
import { selectedEdgeColor } from './edgeContrast';

/** Inches a section cap's outline sits in front of the cut plane, toward the viewer: above the depth precision at viewing distance
 *  (about 1.5e-3" at 50" with near 0.1), far below anything visible. */
const CAP_LINE_LIFT = 0.01;

/** Oak — the one live colour in the app: the selected part's EMISSIVE glow. Its lines take `selectedEdgeColor` (SM-R15). */
const SELECTED = '#c8955a';

/**
 * Tags a mesh as a PART's wood (its solids and its section cap; not the empty-solids ghost), so a direct raycast can tell a part from everything
 * else in the scene: GuidePicker's occluder test raycasts only these (selectable-guides spec §4.2), never the Gizmo,
 * markers, lines, grid or axes. R3F assigns `userData` as given (a plain object is overwritten, not merged); read only
 * through `isPartMesh`.
 */
// Shared by EVERY part mesh: never write to it.
const PART_MESH_DATA: Record<string, unknown> = { sloydPart: true };
/** A ghost's (inv 21): never `undefined`, which R3F would skip, leaving the old tag on a mesh that became a ghost. */
const NOT_PART_DATA: Record<string, unknown> = {};
export const isPartMesh = (o: THREE.Object3D): boolean => o.userData.sloydPart === true;

/** Drops hits on the section's removed side, so a click passes through to what is drawn (invariant 51). */
function sectionRaycast(s: Section) {
  return function (this: THREE.Mesh, rc: THREE.Raycaster, hits: THREE.Intersection[]) {
    const start = hits.length;
    THREE.Mesh.prototype.raycast.call(this, rc, hits);
    let w = start;
    for (let i = start; i < hits.length; i += 1) if (keptBySection(s, hits[i]!.point.toArray())) hits[w++] = hits[i]!;
    hits.length = w;
  };
}

/**
 * How solid the placeholder ghost is when a board's own cuts have removed all
 * of its stock (`boardBodies` returning `[]` — follow-ups 48 and 49).
 *
 * Browser-settled by comparison, not derived. 0.1 was rendered against this
 * app's near-white ground and rejected: at that value the grid reads straight
 * through the fill and the ghost collapses to outline-only, which is exactly
 * what the fill exists to avoid — see invariant 21 for why an outline alone is
 * not enough. 0.22 gives it a discernible body while staying faint enough to
 * read as absent stock rather than as a board that is merely translucent.
 *
 * Two values compared in one browser on one background, not a sweep. A darker
 * theme would want this re-checked.
 */
const GHOST_OPACITY = 0.22;

/**
 * A part outside the open assembly (assemblies spec §3.3). Plain and nearly
 * grey (the material's hue at FADED_SATURATION of its saturation, no grain
 * map) so it reads as context, not as stock. Its edges stay a little stronger
 * than its faces so the shape still reads.
 *
 * It WRITES depth and draws at FADED_RENDER_ORDER, before the grid (also a
 * transparent object, at 0). Without both, three.js sorts transparent objects
 * by distance and, wherever the grid sorted later, painted grid lines over
 * the faded part. Drawn first with depth, the grid behind it is hidden, while
 * opaque parts (drawn in the earlier opaque pass) still show through.
 * Faded parts cast no shadow: a near-invisible ghost with a solid shadow
 * reads wrong.
 */
const FADED_OPACITY = 0.15;
const FADED_EDGE_OPACITY = 0.3;
/** A pane (glass spec G8). */
const GLASS_OPACITY = 0.35;
/** Glue seams (fu 562): this share of the edges' opacity. The user's ruling 2026-12-14: "keep them as strong as the edges". */
const SEAM_OPACITY = 1;
const FADED_SATURATION = 0.15;
const FADED_RENDER_ORDER = -1;
/**
 * A FADED part's drawn halves (through splines, keys, loose tenons; fu 1103): one step BEFORE every faded part. A half lies inside
 * its part, and faded parts still write depth; at the same render order three sorts transparent meshes by depth alone, and a
 * half whose centre is as far as its part's (a Front or Side view along the half's own section) could draw AFTER the part and
 * fail the depth test against the part's near face: the half vanished. Drawn first, it writes its depth and the part's faces in
 * front of it blend over it. AFTER the X-ray voids (`XRAY_VOID_RENDER_ORDER`, -2), which need a depth buffer holding only opaque
 * wood: hence between the two (three compares render orders as numbers). Opaque parts are untouched (0): the opaque pass precedes
 * every transparent one.
 *
 * A faded half takes NO polygon offset (fu 1103, the user's second finding). It draws first and writes depth, and the offset's slope term grows without bound
 * as a face turns edge-on: the half's mouth face, seen nearly edge-on (a few degrees off Front, zoomed out), was pulled in front of
 * the leg's corner edge and the apron's end edges (lines take no offset) and hid them across the tenon's band. It needs none: the
 * part's own faces (+1/+1) already lose to it where they coincide. An OPAQUE half keeps its -1/-4, which stops its far end showing
 * through its own part's face.
 */
const FADED_HALF_RENDER_ORDER = -1.5;
/** A biscuit's colour where a section cuts it (fu 838): pressed beech. Hardware, so no material of the catalog's. */
const BISCUIT_COLOR = '#d3ac7c';
/**
 * X-ray's "feature lines on top" (SM-R16, the user's ruling 2026-11-04): the SELECTED part's feature lines draw with no depth test,
 * after everything faded (FADED_RENDER_ORDER) and the grid (0), so a slot or mortise buried in a joint shows. Below the shadow
 * receiver (2), guides and axes (3) and the markers, which keep drawing over them. Amended by fu 830: a CLEAN hole's rims left the
 * set (`holeLines`, depth-tested; its void shows it instead), a faulted hole's stay.
 */
const XRAY_FEATURE_RENDER_ORDER = 1;
/**
 * X-ray hole voids (fu 830): the SELECTED part's clean holes as faint ghosts, drawn only where something opaque is NEARER
 * (`GreaterDepth`, no depth write): its own wood in front of the void. Before the faded parts (-1), so the depth buffer holds only
 * opaque wood when they draw. Built from the SAME rings as the real bore walls and pulled toward the camera by a polygon offset
 * (the spline halves' -1/-4, against the part's +1/+1), so where the real wall or bottom IS the nearest surface the ghost lies in
 * front of it and fails the test: a bore seen straight into gets no tint. `BackSide`: the void's inside, lit.
 */
const XRAY_VOID_RENDER_ORDER = -2;
const XRAY_VOID_COLOR = '#2b2b2b';
const XRAY_VOID_OPACITY = 0.35;
const NO_RAYCAST = (): void => {};

interface Props {
  /** View-only exploded translation (plans-sheet spec §4.3); never written back (invariant 1). */
  offset?: [number, number, number];
  board: Board;
  selected: boolean;
  // outside the open assembly: drawn faded, still clickable (a click closes the assembly), still a snap target
  faded: boolean;
  /** Double-click: open the assembly the part belongs to. */
  onOpen: (id: string) => void;
  /** Called with the click's modifiers: plain selects, Shift/Ctrl/Cmd toggles. */
  onSelect: (id: string, modifiers: ToggleModifiers) => void;
  /**
   * False while a viewport tool other than Select owns the pointer.
   *
   * Passed from Viewport rather than read from the store: it is one prop from
   * this component's own parent, not a thread from App, and it keeps BoardMesh
   * prop-driven the way it already is.
   *
   * Without it the Move tool's commit click — which lands ON a board, having
   * travelled ~0 px, so it passes the slop test below — would also select that
   * board, jumping the Properties panel to the part the user just snapped TO
   * rather than the one they moved.
   */
  selectable: boolean;
  /** The material's colour, from the document's catalog (custom materials spec §3) — Viewport reads it. */
  color: string;
  /** The section cut, or null (invariant 51). Clips this part's materials and edges; draws its cap. */
  section: Section | null;
  /** The document's band types (edge banding chunk 2): a band's look and its glue lines read them (inv 54). */
  bandTypes: readonly BandType[];
  /** The document's catalog: a solid band's colour is its own material's. */
  catalog: MaterialCatalog;
  /** The store's X-ray (view state, inv 43/47): a selected part's feature lines draw on top (SM-R16). Viewport reads it. */
  xray: boolean;
  /**
   * This part's through spline halves (through splines spec §5.2, C4): `throughSplineHalves`' entry for its flat id, each half's
   * convex pieces board-local, in the spline's material. Viewport computes the map ONCE per document; absent on a part with
   * none, which then draws exactly as before (no object, material or memo churn). A keyed miter's key halves (`keyHalves`,
   * keyed miters spec §5) ride the same prop and are drawn the same way, as do loose tenon halves; a ROUND one's `stadium`
   * (fu 1102) shades it as one surface (`halfGeometry`).
   */
  splineHalves?: readonly { pieces: ConvexPiece[]; material: string; stadium?: readonly V3[] }[];
  /** What fills this part's joined slots where the section cuts them (`jointInserts`' entry, fu 796, 805, 838), while a section
   *  is on: a cap over each slot's void. Absent on a part with none. */
  inserts?: readonly InsertHalf[];
}

/** One drawn geometry of a part, at `center` in its group. `wood` (fu 1085): a plugged counterbore's flush face, drawn in that
 *  wood's grain (absent: the part's own materials, bands included). */
type GeoItem = { geo: THREE.BufferGeometry; center: [number, number, number]; wood?: string };

/** A faded look (a part's, a spline half's): the material's hue at FADED_SATURATION of its saturation. */
function fadedOf(color: string): THREE.Color {
  const c = new THREE.Color(color);
  const hsl = { h: 0, s: 0, l: 0 };
  c.getHSL(hsl);
  return c.setHSL(hsl.h, hsl.s * FADED_SATURATION, hsl.l);
}

export function BoardMesh({ board, selected, faded, onOpen, onSelect, selectable, offset, color, section, bandTypes, catalog, xray, splineHalves, inserts }: Props) {
  // Geometry is derived from the document on every render — the mesh is never
  // the source of truth. Extents already account for rotation and posture,
  // so the mesh itself is axis-aligned and never carries a rotation.
  const extents = boardExtents(board);
  const center = boardCenter(board);
  const edgeColor = useMemo(
    () => new THREE.Color(color).multiplyScalar(EDGE_DARKEN),
    [color],
  );
  const fadedColor = useMemo(() => fadedOf(color), [color]);
  // Edge banding chunk 2 (Q2, Q3): each unfaulted band's look; none on a band-free part, which draws exactly as before.
  const bandSig = bandViewSignature(board, bandTypes);
  // Miter slots (splined miters spec §5) are lines only, never in the meshes, so they are not in boardUVSignature (inv 15); the
  // edge and cap memos take them as their own dep, '' on a slot-free part.
  const slotSig = miterSlotSignature(board) + miterKeySignature(board) + biscuitSlotSignature(board);
  // A mortise's, slot's or kerf's clean/faulted reading reads the bands, a FAULTED band included (`bandReadSignature`), which
  // neither boardUVSignature nor bandSig covers (fu 724): a part with a mortise keys its meshes on it, a part with any of them
  // its lines. '' on a part with none, or with no band.
  const mortised = mortisesOf(board).length > 0;
  const bandRead = mortised || slotSig !== '' ? bandReadSignature(board, bandTypes) : '';
  const looks = bandLooks(board, bandTypes);
  const fadedEdgeColor = useMemo(
    () => fadedColor.clone().multiplyScalar(EDGE_DARKEN),
    [fadedColor],
  );
  // A selected part's LINES (edges, feature lines, cap outline): dark or light by contrast with the wood (SM-R15).
  const selectedEdge = useMemo(() => selectedEdgeColor(color), [color]);

  // One geometry per solid — or, for a shaped part, one for all of them (chunk c2). Keyed on boardUVSignature — see its doc comment —
  // which now covers cuts, so adding a dado rebuilds these. extents stay in
  // the array for the same reason as before: the box's own size belongs on
  // the memo that builds the box.
  //
  // `boardBodies` can legitimately return `[]` — a board whose own cuts have
  // consumed all of its stock, reachable by shrinking a dimension past an
  // existing cut (follow-up 48) or by two individually-legal cuts that jointly
  // remove everything (49). Before this branch existed the board then drew
  // nothing at all: no meshes, and no edges either, since boardEdges' rule
  // draws nothing when every cell is empty. It stayed in the parts list showing
  // its dimensions while being invisible and unclickable in the viewport, and a
  // reload silently repaired it (validateCuts drops the offending cut), which
  // made the state look like a rendering glitch rather than something the user
  // did. So: fall back to one placeholder box at the board's own AABB.
  //
  // The fallback lives in THIS memo rather than a new one on purpose. A second
  // memo would need its own hand-written dependency list, which is exactly
  // invariant 15's failure mode; riding along here inherits the signature key
  // and the disposal effect below for free.
  const geometries = useMemo(() => {
    const { bodies, holes, mortises } = partGeometry(board);
    const checks = stockChecks(board);   // once per rebuild, for every hole's clean test (ruling R15)
    // A ghost has no holes to draw: the placeholder branch is unchanged.
    if (bodies.length === 0) {
      const { center, size } = solidWorldBox(board, wholeBoard(board));
      return {
        placeholder: true,
        items: [{ geo: new THREE.BoxGeometry(size[0], size[1], size[2]), center }] as GeoItem[],
      };
    }
    // Explicit normals: no computeVertexNormals.
    // `wood` (fu 1085): a plug face's wood, drawn with that wood's six grain materials; absent on every other item.
    const meshGeo = (m: { positions: Float32Array; normals: Float32Array; uvs: Float32Array; groups: { start: number; count: number; materialIndex: number }[] }, wood?: string) => {
      const geo = new THREE.BufferGeometry();
      geo.setAttribute('position', new THREE.BufferAttribute(m.positions, 3));
      geo.setAttribute('normal', new THREE.BufferAttribute(m.normals, 3));
      geo.setAttribute('uv', new THREE.BufferAttribute(m.uvs, 2));
      for (const g of m.groups) geo.addGroup(g.start, g.count, g.materialIndex);
      return { geo, center: [0, 0, 0] as [number, number, number], wood };
    };
    // Chunk c2 (stage 1, spec §2.1): a shaped part (curves or swept profiles) is ONE geometry, its bodies' meshes re-laid by
    // material (partMesh): one <mesh>, not one per body (313 for an ogee loop). Every other part is drawn as before.
    const shaped = shapedPart(geometryBoard(board));
    // A banded part (Q2): ONE geometry whose triangles on a banded side are moved into the look's group (6 + i), every body
    // through bodyMesh (a box cell's BoxGeometry draws the same faces and UVs, pinned in bandFaces.test). Holes stay apart.
    const banded = looks.length > 0 ? (() => {
      const m = bandedMesh(board, looks, shaped ? [partMesh(board, bodies, holes, { bandTypes })] : bodies.map((x) => bodyMesh(board, x, holes, bodies, { bandTypes })));
      const geo = new THREE.BufferGeometry();
      geo.setAttribute('position', new THREE.BufferAttribute(m.positions, 3));
      geo.setAttribute('uv', new THREE.BufferAttribute(m.uvs, 2));
      for (const g of m.groups) geo.addGroup(g.start, g.count, g.materialIndex);
      if (m.normals) geo.setAttribute('normal', new THREE.BufferAttribute(m.normals, 3));
      else geo.computeVertexNormals();
      return { geo, center: [0, 0, 0] as [number, number, number] };
    })() : null;
    return {
      placeholder: false,
      items: [
        ...(banded ? [banded] : shaped ? [meshGeo(partMesh(board, bodies, holes, { bandTypes }))] : bodies.map((body) => {
          if (drawsAsBox(board, body, holes)) {
            // Today's path, byte-for-byte (angle-cuts spec §3.3; holes spec §3.2: a part with no holes keeps it; a
            // curved part never takes it, so its box cells conform to the slices beside them — finding 1).
            const { center, size } = solidWorldBox(board, body.box);
            const geo = new THREE.BoxGeometry(size[0], size[1], size[2]);
            geo.setAttribute('uv', new THREE.BufferAttribute(boardUVs(board, body.box), 2));
            return { geo, center };
          }
          // Seams between holed bodies, and between a split curved part's bodies, skipped (ruling R11; curves spec §3.4).
          const m = bodyMesh(board, body, holes, bodies, { bandTypes });
          const geo = new THREE.BufferGeometry();
          geo.setAttribute('position', new THREE.BufferAttribute(m.positions, 3));
          geo.setAttribute('uv', new THREE.BufferAttribute(m.uvs, 2));
          for (const g of m.groups) geo.addGroup(g.start, g.count, g.materialIndex);
          // A curved part's normals are explicit (radial on an arc's facets: one smooth surface); any other part's are
          // computed, as they always were.
          if (m.normals) geo.setAttribute('normal', new THREE.BufferAttribute(m.normals, 3));
          else geo.computeVertexNormals();
          return { geo, center: [0, 0, 0] as [number, number, number] };
        })),
        // Every hole's wall and bottom (holes spec §3.2) in ONE geometry (final review 2: one mesh per part, not per
        // hole). A part with no holes adds nothing.
        ...[holesMesh(board, holes, bodies, checks)].flatMap((m) => (m ? [meshGeo(m)] : [])),
        // Every mortise's walls and bottom (apron tenons spec §5.2), beside the holes', in ONE geometry. A part with none
        // adds nothing.
        ...[mortisesMesh(board, mortises, bodies, bandTypes)].flatMap((m) => (m ? [meshGeo(m)] : [])),
        // Every PLUGGED counterbore's flush face (fu 1085, plug-drawn spec §2), one geometry per plug wood, after the rest (the
        // indices above unmoved). A part with no plugged row adds nothing. Its wood's colour is read in JSX, as a band's is.
        ...plugFacesMesh(board, holes, checks).map(({ material, mesh }) => meshGeo(mesh, material)),
      ] as GeoItem[],
    };
  }, [
    extents[0], extents[1], extents[2],
    boardUVSignature(board),
    bandSig,
    mortised ? bandRead : '',
  ]);

  // Every geometry, not just the first — disposing one of N leaks the rest
  // on every rebuild.
  useEffect(
    () => () => geometries.items.forEach(({ geo }) => geo.dispose()),
    [geometries],
  );

  // Edges come from the cell grid, not from the solids: the remainder around
  // a dado is L-shaped in section, so per-solid EdgesGeometry would draw
  // seams across the board's own uncut faces. See boardEdges.
  //
  // In the placeholder case boardEdges returns nothing — its rule draws a
  // segment only where filled and empty cells meet, and every cell is empty —
  // so the ghost's outline is taken from its own box instead. That outline is
  // what actually carries the part's shape; the translucent fill only makes it
  // pickable across its whole face rather than within a line's raycast
  // threshold.
  //
  // TWO geometries from ONE build (SM-R16): `edges` (the body's edges and glue lines) and `featureLines` (hole rims, mortise
  // mouth/step/exit, miter slot mouth/walls/floor), so X-ray can draw the selected part's feature lines on top while its body
  // edges stay depth-tested. The same segments as before, only split (inv 16); null when the part has no feature lines.
  const lines = useMemo(() => {
    if (geometries.placeholder) {
      return { edges: new THREE.EdgesGeometry(geometries.items[0].geo), holeLines: null, featureLines: null };
    }
    const points = partGeometry(board).edges.flatMap(([a, b]) => [
      ...pointToLocalXYZ(board, a),
      ...pointToLocalXYZ(board, b),
    ]);
    // Each hole's rims (holes spec §3.3, amended): the entry ring and the far ring.
    const toPt = (p: V3) => ({ length: p[0], width: p[1], thickness: p[2] });
    // A CLEAN hole's rims (fu 830, `drawsVoid`: the hole X-ray draws as a void) go to `holeLines`, always depth-tested; a
    // faulted hole's stay with the other features, on top in X-ray (SM-R16).
    const checks = stockChecks(board);
    const holeRims: number[] = [];
    const rims: number[] = [];
    for (const h of partGeometry(board).holes) {
      const out = drawsVoid(board, h, checks) ? holeRims : rims;
      for (const [a, b] of cutHoleRims(board, h, checks)) out.push(...pointToLocalXYZ(board, toPt(a)), ...pointToLocalXYZ(board, toPt(b)));
    }
    // Each mortise's MOUTH outline (apron tenons spec §5.2, inv 16: the mouth, no wall facets), beside the holes' rims; a
    // faulted one's clipped to the stock (`mortiseLines`), so no rim sits in air.
    for (const m of partGeometry(board).mortises) {
      const l = mortiseLines(board, m, mortiseInStock(board, m.id, bandTypes));
      // A through mortise's exit outline beside its mouth; a stepped one's step outline (haunched tenons spec §7.2).
      for (const [a, b] of [...l.mouth, ...l.step, ...l.exit]) {
        rims.push(...pointToLocalXYZ(board, toPt(a)), ...pointToLocalXYZ(board, toPt(b)));
      }
    }
    // Each miter slot's lines (splined miters spec §5, inv 16): its mouth on the miter face, its walls and its floor, so X-ray
    // shows its depth; a faulted one's clipped to the stock (`miterSlotLines`), as a faulted mortise's. A slot-free part: none.
    // The rectangular cut regions only a THROUGH slot reads (through splines spec §4a): computed once, and only when some slot is
    // through; a stopped slot's lines never read them (`[]` is miterSlotLines' own default).
    const slots = miterSlotsOf(board);
    const regions = slots.some(isThroughSlot) ? stockChecks(board).regions : [];
    for (const s of slots) {
      const l = slotDrawing(board, s, miterSlotInStock(board, s, bandTypes), regions);
      for (const [a, b] of [...l.mouth, ...l.walls, ...l.floor, ...l.openings.map((o) => o.seg)]) {
        rims.push(...pointToLocalXYZ(board, toPt(a)), ...pointToLocalXYZ(board, toPt(b)));
      }
    }
    // Each FACE biscuit slot's lines (butt biscuits spec §5, inv 16): its mouth on the face and the DRAWN arc on each wall, no floor
    // line; a faulted one's clipped to the stock (`faceSlotLines`). A part with none: nothing.
    for (const s of biscuitSlotsOf(board)) {
      const l = faceSlotLines(board, s, biscuitSlotInStock(board, s, bandTypes));
      for (const [a, b] of [...l.mouth, ...l.walls, ...l.floor]) {
        rims.push(...pointToLocalXYZ(board, toPt(a)), ...pointToLocalXYZ(board, toPt(b)));
      }
    }
    // Each miter key kerf's lines (keyed miters spec §5, inv 16): the nine prism segments in the FEATURE-line set (SM-R16's split, so
    // X-ray's on-top rule covers them); a faulted kerf's clipped to the stock. A key-free part: none.
    for (const k of miterKeysOf(board)) {
      for (const [a, b] of kerfLineSet(board, k, miterKeyInStock(board, k, bandTypes)).map((l) => l.seg)) {
        rims.push(...pointToLocalXYZ(board, toPt(a)), ...pointToLocalXYZ(board, toPt(b)));
      }
    }
    // A solid band's glue lines (edge banding chunk 2, Q4/Q5), board-local points like the part's own edges; the same
    // material, so the section plane clips them too (inv 51). A band-free part adds nothing.
    const glue = bandGlueLines(board, bandTypes).flatMap(({ a, b }) => [...pointToLocalXYZ(board, a), ...pointToLocalXYZ(board, b)]);
    const edges = new THREE.BufferGeometry();
    edges.setAttribute('position', new THREE.Float32BufferAttribute([...points, ...glue], 3));
    let featureLines: THREE.BufferGeometry | null = null;
    if (rims.length > 0) {
      featureLines = new THREE.BufferGeometry();
      featureLines.setAttribute('position', new THREE.Float32BufferAttribute(rims, 3));
    }
    let holeLines: THREE.BufferGeometry | null = null;
    if (holeRims.length > 0) {
      holeLines = new THREE.BufferGeometry();
      holeLines.setAttribute('position', new THREE.Float32BufferAttribute(holeRims, 3));
    }
    return { edges, holeLines, featureLines };
  }, [extents[0], extents[1], extents[2], boardUVSignature(board), geometries, bandSig, slotSig, bandRead]);

  useEffect(() => () => { lines.edges.dispose(); lines.holeLines?.dispose(); lines.featureLines?.dispose(); }, [lines]);

  // A stored glue-up's seams (glue seams spec §6, fu 562): their own line set, never the edges (inv 16). `glueSeams` is cached
  // by geometry and N, so the same array comes back until either changes; null on every other part.
  const seamSegs = geometries.placeholder ? null : glueSeams(board, bandTypes);
  const seamLines = useMemo(() => {
    if (!seamSegs || seamSegs.length === 0) return null;
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(
      seamSegs.flatMap(([a, b]) => [...pointToLocalXYZ(board, a), ...pointToLocalXYZ(board, b)]), 3));
    return g;
  }, [seamSegs, extents[0], extents[1], extents[2], boardUVSignature(board)]);
  useEffect(() => () => { seamLines?.dispose(); }, [seamLines]);

  // X-ray hole voids (fu 830): only for the selected, unfaded part in X-ray; keyed as the lines are on what the holes read
  // (inv 15: boardUVSignature carries every hole row and cut).
  const showVoids = xray && selected && !faded && !geometries.placeholder;
  const voids = useMemo(
    () => (showVoids ? holeVoidGeometry(board, partGeometry(board).holes) : null),
    // eslint-disable-next-line react-hooks/exhaustive-deps -- board: what the memo reads of it is its extents and boardUVSignature
    [showVoids, extents[0], extents[1], extents[2], boardUVSignature(board)],
  );
  useEffect(() => () => { voids?.dispose(); }, [voids]);

  // The through spline halves (through splines spec §5.2, C4): each convex piece a hull of its vertices, mapped into the group's
  // frame by `pointToLocalXYZ` FIRST (so a turn's or mirror's reflection never flips the winding: the hull is built where it is
  // drawn), inside the part's group so explode, hide, X-ray fade and the section plane follow. Not in the part's bodies (inv 48).
  // Keyed on what the pieces read (fu 814): the halves' CONTENT (`halvesSignature`: materials and part-local vertices), the part
  // (its frame maps them) and the catalog (colours). Viewport rebuilds the halves map per document, so its identity changed every
  // drag frame and rebuilt every half; now only a part whose halves or own record changed rebuilds (the dragged part does). Null with no halves:
  // no geometry, no material.
  const halvesSig = halvesSignature(splineHalves);
  const splines = useMemo(() => {
    if (!splineHalves || splineHalves.length === 0) return null;
    return splineHalves.flatMap((h) => {
      const splineColor = catalog.color(h.material);
      const faded = fadedOf(splineColor);
      return h.pieces.map((p) => ({ geo: halfGeometry(board, p, h.stadium), color: splineColor, faded }));
    });
  }, [halvesSig, board, catalog]); // eslint-disable-line react-hooks/exhaustive-deps -- splineHalves: what the memo reads of it is halvesSig
  useEffect(() => () => splines?.forEach(({ geo }) => geo.dispose()), [splines]);

  // One pair of handlers for the part's meshes AND its section cap, so a cap click selects exactly as a face does.
  const onClick = (e: ThreeEvent<MouseEvent>) => {
    if (!selectable) return;
    // Only a click that didn't travel selects. R3F fires onClick for any
    // release whose object was among the pointer-down hits, with no
    // drag threshold of its own (see initialHits in @react-three/fiber's
    // events module), so without this guard a gesture that merely ENDED
    // over a board selected it. Two ways that bit: dragging a board by
    // the gizmo while a second board sat behind the cursor put both in
    // initialHits, so releasing over the second one selected it; and
    // orbiting the camera from a board and releasing re-selected it.
    // e.delta is the pixel distance travelled since pointer-down, which
    // is exactly the drag-versus-click distinction, and 2px matches the
    // threshold R3F itself uses for its miss handling.
    if (e.delta > CLICK_DRAG_SLOP_PX) return;
    // stopPropagation is LOAD-BEARING since multi-select: a ray through
    // a board split by a dado hits two of its solids, R3F would deliver
    // onClick to each, and a toggle delivered twice is a no-op.
    e.stopPropagation();
    onSelect(board.id, e.nativeEvent);
  };
  const onDoubleClick = (e: ThreeEvent<MouseEvent>) => {
    if (!selectable) return;
    // An orbit and then a click is not a double-click (see
    // clickPairStartedWithDrag); the click already ran as a select.
    if (clickPairStartedWithDrag()) return;
    e.stopPropagation();
    onOpen(board.id);
  };

  // Never `undefined`: R3F would assign it to the mesh. With no section, three's own raycast.
  const raycast = useMemo(() => (section ? sectionRaycast(section) : THREE.Mesh.prototype.raycast), [section]);

  // The section cap (section-cut spec §3.1; invariant 51), in WORLD inches where drawn. Keyed on boardUVSignature,
  // which covers every geometry input partGeometry reads (dimensions, cuts, angle cuts, hole rows; inv 15), plus where
  // the part sits — unlike the meshes, a cap depends on the part's place relative to the plane. Rebuilt on a slider
  // move only for parts the plane crosses; the part meshes never rebuild (invariant 50). A move that keeps the plane's
  // place in the part (a drag across its direction) reruns this memo, but sectionCaps then only re-maps a cached local
  // cap (section.ts' LOCAL_CAPS). A leaning part's cap is in leaned world inches (drawn outside the group, below).
  const cap = useMemo(() => {
    if (!section) return null;
    const c = sectionCaps(board, section, offset);
    if (!c) return null;
    // The cap faces the removed side (the viewer): −sectionPlaneOf's normal.
    const { normal } = sectionPlaneOf(section);
    const capN: V3 = [-normal[0], -normal[1], -normal[2]];
    // Each piece fanned counter-clockwise about capN (front-facing to the viewer), a curved part's pieces conformed
    // first (no T-junction specks): capFill.
    const conform = shapedPart(geometryBoard(board));
    const fillOf = (pieces: V3[][]) => {
      const fill = capFill(pieces, capN, conform);
      const geo = new THREE.BufferGeometry();
      geo.setAttribute('position', new THREE.Float32BufferAttribute(fill, 3));
      // EXPLICIT normals (lit by meshStandardMaterial), all capN. Without them the normal is zero and the lighting
      // undefined — software GL may hide that (26a).
      const normals = new Float32Array(fill.length);
      for (let k = 0; k < normals.length; k += 3) {
        normals[k] = capN[0]; normals[k + 1] = capN[1]; normals[k + 2] = capN[2];
      }
      geo.setAttribute('normal', new THREE.BufferAttribute(normals, 3));
      return geo;
    };
    const fillGeo = fillOf(c.pieces);
    // A plug in a wood not the part's own (fu 1100 (a), plug-cap spec §2.4): its part of the cap, filled again in its wood and
    // drawn OVER the cap's fill (below). Empty for every other part.
    const plugGeos = (c.plugs ?? []).map((g) => ({ material: g.material, geo: fillOf(g.pieces) }));
    // The outline is lifted CAP_LINE_LIFT toward the viewer (fu 347, the real-hardware pass): the fill is pulled forward by its
    // polygonOffset and a line cannot take one, so an outline ON the plane lost the depth test to its own fill and a tenon or
    // tail inside its socket could not be seen.
    const lift = capN.map((v) => v * CAP_LINE_LIFT);
    // The glue line round every plug (fu 1100 (a)) rides the outline's lines: drawn only, never in `outline` (no snap reads it).
    const lineGeo = new THREE.BufferGeometry();
    lineGeo.setAttribute('position', new THREE.Float32BufferAttribute(
      [...c.outline, ...(c.plugLines ?? [])].flatMap(([a, b]) => [a[0] + lift[0]!, a[1] + lift[1]!, a[2] + lift[2]!, b[0] + lift[0]!, b[1] + lift[1]!, b[2] + lift[2]!]), 3));
    return { fillGeo, lineGeo, plugGeos };
  }, [section, offset?.[0], offset?.[1], offset?.[2], board.position[0], board.position[1], board.position[2],
    board.rotation, board.posture, extents[0], extents[1], extents[2], boardUVSignature(board),
    // The lean: not in boardUVSignature (UVs are part-local, splayed legs spec §6.2), but a leaning cap is cut by it.
    board.lean?.x, board.lean?.z, board.lean?.face, board.lean?.square, board.swing,
    // The miter slots: cut out of the cap (inv 51) but not in boardUVSignature (they are not in the meshes).
    slotSig]);
  useEffect(() => () => { cap?.fillGeo.dispose(); cap?.lineGeo.dispose(); cap?.plugGeos.forEach((g) => g.geo.dispose()); }, [cap]);
  // The joints' inserts on the cut (fu 796, 805, 838): splines, keys, loose tenons and biscuits, each in its own wood over the void
  // the part's cap leaves. Its own memo: it reads the partner's wood too, and is rebuilt only for a part that has inserts.
  const insertsSig = insertsSignature(inserts);
  const insertGeos = useMemo(() => {
    if (!section || !inserts) return null;
    const { normal } = sectionPlaneOf(section);
    const capN: V3 = [-normal[0], -normal[1], -normal[2]];
    return insertCaps(board, inserts, section, offset).map(({ material, pieces }) => {
      const fill = capFill(pieces, capN, false);
      const geo = new THREE.BufferGeometry();
      geo.setAttribute('position', new THREE.Float32BufferAttribute(fill, 3));
      geo.setAttribute('normal', new THREE.Float32BufferAttribute(fill.map((_, k) => capN[k % 3]!), 3));
      const wood = material === null ? BISCUIT_COLOR : catalog.color(material);
      return { geo, color: new THREE.Color(wood).multiplyScalar(CAP_DARKEN), faded: fadedOf(wood).multiplyScalar(CAP_DARKEN) };
    });
    // eslint-disable-next-line react-hooks/exhaustive-deps -- offset: its three numbers are what is read; inserts: insertsSig is
  }, [section, insertsSig, board, catalog, offset?.[0], offset?.[1], offset?.[2]]);
  useEffect(() => () => insertGeos?.forEach(({ geo }) => geo.dispose()), [insertGeos]);
  const capColor = useMemo(
    () => (faded ? fadedColor : new THREE.Color(color)).clone().multiplyScalar(CAP_DARKEN),
    [faded, fadedColor, color],
  );
  // Fu 347: the cap's outline stands out from the cap (a tenon or tail inside its socket is legible); unchanged on a light cap.
  const capOutline = useMemo(() => capOutlineColor(color), [color]);
  // Every part and edge material clips by the ONE shared plane while a section is on; three recompiles on a
  // plane-count change by itself, so `clip` keys nothing.
  const clip = section ? SECTION_PLANES : NO_PLANES;

  const kinds = faceGrainKinds(board);
  const family = grainFamily(board.material);
  // Glass (glass spec G8): see-through, smooth, no figure and no shadow; X-ray's fade wins over it.
  const glass = !faded && isGlass(board.material);

  // A leaning part's group (splayed legs spec §6.2): the lean as a DERIVED rotation about its pivot, composed on top of
  // today's placement — world = T(pivot) · M · T(−pivot) · (today's group at `center`), then the explode offset. Its
  // local point q lands on `leanMap(board).apply(center + q) + offset`, the same map `toWorld` composes (R1), so the
  // drawn part, its edges and its picking agree with the document's world crossings. Written as ONE translation and
  // ONE rotation, `T(t) · M` with t = pivot + M · (center − pivot) + offset, because a group's matrix is position ·
  // quaternion (matrixAutoUpdate stays on, so the raycast's matrixWorld follows). Derived, never written back (inv 1);
  // the meshes, UVs and band groups stay in the pre-lean frame (inv 12, 15, 35: the lean is not in boardUVSignature),
  // so the figure rides with the wood and no geometry rebuilds (inv 50). Null for an unleaned part, whose group keeps
  // today's props exactly. Keyed on everything leanMap reads: the lean, the turn and posture, the corner and extents.
  const leaned = useMemo(() => {
    if (!leans(board)) return null;
    const map = leanMap(board);
    if (!map) return null;
    const { m, pivot } = map;
    const d = [center[0] - pivot[0], center[1] - pivot[1], center[2] - pivot[2]];
    const o = offset ?? [0, 0, 0];
    const t: [number, number, number] = [0, 1, 2].map((i) =>
      pivot[i]! + m[i]![0] * d[0]! + m[i]![1] * d[1]! + m[i]![2] * d[2]! + o[i]!) as [number, number, number];
    // Matrix4.set is row-major, as `Mat3` is.
    const rot = new THREE.Matrix4().set(
      m[0][0], m[0][1], m[0][2], 0,
      m[1][0], m[1][1], m[1][2], 0,
      m[2][0], m[2][1], m[2][2], 0,
      0, 0, 0, 1,
    );
    return { position: t, quaternion: new THREE.Quaternion().setFromRotationMatrix(rot) };
  }, [board.lean?.x, board.lean?.z, board.lean?.face, board.lean?.square, board.swing, board.rotation, board.posture,
    board.position[0], board.position[1], board.position[2], extents[0], extents[1], extents[2],
    offset?.[0], offset?.[1], offset?.[2]]);

  // The cap: already in world inches where drawn (offset included), so undo the group's own translation. Its
  // materials take NO clippingPlanes (it lies ON the plane) and its mesh keeps three's default raycast (a hit on
  // the plane, in float32, would fail a 1e-7 side test). castShadow closes the kept half's shadow where the cut
  // opened it; receiveShadow, as the part's faces do. The fill is wound counter-clockwise about the cap normal
  // (front-facing to the viewer, see the memo); DoubleSide stays as a fallback for a camera on the removed side.
  // A leaning part's cap is drawn OUTSIDE its leaned group, at the world origin: `sectionCaps` hands back world
  // points (the leaning cap is mapped by the lean itself, Task 10), so it must not be leaned a second time.
  const capNode = cap && (
    <>
      <mesh geometry={cap.fillGeo} onClick={onClick} onDoubleClick={onDoubleClick} userData={PART_MESH_DATA}
        renderOrder={faded ? FADED_RENDER_ORDER : 0} castShadow={!faded && !isGlass(board.material)} receiveShadow>
        {/* Keyed on `faded`, as the grain materials are: three bakes `transparent` into the program (the OPAQUE
            define) and a prop change alone does not recompile it, so a cap drawn opaque would stay opaque. */}
        <meshStandardMaterial key={`cap-${faded}`} color={capColor} roughness={0.9} metalness={0} side={THREE.DoubleSide}
          shadowSide={THREE.BackSide}
          emissive={selected ? SELECTED : '#000000'} emissiveIntensity={selected ? 0.16 : 0}
          transparent={faded} opacity={faded ? FADED_OPACITY : 1}
          polygonOffset polygonOffsetFactor={-1} polygonOffsetUnits={-1} />
      </mesh>
      {/* The plugs in their own wood (fu 1100 (a)): coplanar with the cap, pulled one step further forward (−2 against its −1),
          the cap's colour rule on the plug's wood. Not on a faded part: it is one faded colour throughout, as the plug's face,
          and a second transparent layer would darken the plug. */}
      {!faded && cap.plugGeos.map(({ material, geo }) => (
        // No castShadow: the cap beneath already casts this area (a second coplanar caster is fu 347's speckle).
        <mesh key={`plug-cap-${material}`} geometry={geo} onClick={onClick} onDoubleClick={onDoubleClick} userData={PART_MESH_DATA}
          receiveShadow>
          <meshStandardMaterial color={new THREE.Color(catalog.color(material)).multiplyScalar(CAP_DARKEN)} roughness={0.9} metalness={0}
            side={THREE.DoubleSide} shadowSide={THREE.BackSide}
            emissive={selected ? SELECTED : '#000000'} emissiveIntensity={selected ? 0.16 : 0}
            polygonOffset polygonOffsetFactor={-2} polygonOffsetUnits={-2} />
        </mesh>
      ))}
      <lineSegments geometry={cap.lineGeo}>
        <lineBasicMaterial color={selected ? selectedEdge : faded ? fadedEdgeColor : capOutline}
          transparent opacity={faded ? FADED_EDGE_OPACITY : selected ? 1 : 0.8} />
      </lineSegments>
    </>
  );

  // Nothing lies under an insert's fill (the cap has the slot's void there), so unlike a plug's it casts, and a faded part's is
  // drawn faded. Pulled forward past the cap's fill as a plug's is: a plane flush with a slot's wall leaves both on it. Clickable
  // as the part, as its halves are.
  const insertNode = insertGeos && insertGeos.length > 0 && insertGeos.map(({ geo, color: c, faded: fc }, n) => (
    <mesh key={`insert-${n}`} geometry={geo} onClick={onClick} onDoubleClick={onDoubleClick} userData={PART_MESH_DATA}
      renderOrder={faded ? FADED_RENDER_ORDER : 0} castShadow={!faded} receiveShadow>
      <meshStandardMaterial key={`insert-${faded}`} color={faded ? fc : c} roughness={0.9} metalness={0} side={THREE.DoubleSide}
        shadowSide={THREE.BackSide}
        emissive={selected ? SELECTED : '#000000'} emissiveIntensity={selected ? 0.16 : 0}
        transparent={faded} opacity={faded ? FADED_OPACITY : 1}
        polygonOffset polygonOffsetFactor={-2} polygonOffsetUnits={-2} />
    </mesh>
  ));
  const cutNode = (capNode || insertNode) && <>{capNode}{insertNode}</>;

  // Today's group props, byte for byte, for an unleaned part. A leaning part's adds `quaternion`; the key is OMITTED
  // (never `undefined`) otherwise, so clearing a lean makes R3F reset the rotation to its default.
  const groupProps = leaned
    ? { position: leaned.position, quaternion: leaned.quaternion }
    : { position: offset ? [center[0] + offset[0], center[1] + offset[1], center[2] + offset[2]] as [number, number, number] : center };

  return (
    <>
    <group {...groupProps}>
      {geometries.items.map(({ geo, center: offset, wood }, index) => (
        <mesh
          key={index}
          geometry={geo}
          position={offset}
          // A ghost casts no shadow and receives none — there is no stock here
          // to do either, and a shadow would assert the part is solid.
          castShadow={!geometries.placeholder && !faded && !glass}
          receiveShadow={!geometries.placeholder}
          renderOrder={faded ? FADED_RENDER_ORDER : 0}
          raycast={raycast}
          onClick={onClick}
          onDoubleClick={onDoubleClick}
          // The ghost is translucent and writes no depth, so a line behind it stays visible: it stays clickable too (inv 21).
          userData={geometries.placeholder ? NOT_PART_DATA : PART_MESH_DATA}
        >
          {/* The ghost takes ONE plain material rather than the six grain
              materials: per-face grain describes how stock was sawn, and this
              board has no stock left to have been sawn from anything. Its job
              is only to be visible and pickable. depthWrite stays off so the
              ghost never occludes real boards standing behind it — a part with
              no stock must not hide one that has some. */}
          {geometries.placeholder ? (
            <meshStandardMaterial
              color={selected ? SELECTED : color}
              roughness={0.9}
              metalness={0}
              transparent
              opacity={GHOST_OPACITY}
              depthWrite={false}
              clippingPlanes={clip}
              clipShadows
            />
          ) : [...kinds.map((kind, i) => (
            // Keyed on `faded` so the material remounts when the grain map
            // comes or goes: three.js compiles map use into the shader and
            // a prop change alone would not recompile it.
            <meshStandardMaterial
              key={`${i}-${kind}-${faded}-${glass}`}
              attach={`material-${i}`}
              // A plug face (fu 1085) in its wood's grain and colour, as a band's look (below); the part's own otherwise.
              map={faded || glass ? null : grainTexture(wood ? grainFamily(wood) : family, kind)}
              color={faded ? fadedColor : wood && wood !== board.material ? catalog.color(wood) : color}
              roughness={glass ? 0.15 : 0.72}
              metalness={0}
              emissive={selected ? SELECTED : '#000000'}
              emissiveIntensity={selected ? 0.16 : 0}
              transparent={faded || glass}
              opacity={faded ? FADED_OPACITY : glass ? GLASS_OPACITY : 1}
              depthWrite={!glass}
              polygonOffset
              polygonOffsetFactor={1}
              polygonOffsetUnits={1}
              clippingPlanes={clip}
              // Without it the removed half still casts its shadow (Material.clipShadows defaults to false).
              clipShadows
            />
          )), ...(wood ? [] : looks).map((look, i) => (
            // A band's look (Q3), group 6 + i: tape in the part's own colour, a solid band in its material's. Keyed as the
            // six are, so the map's coming and going recompiles.
            <meshStandardMaterial
              key={`${6 + i}-${look.kind}-${faded}`}
              attach={`material-${6 + i}`}
              map={faded ? null : grainTexture(look.family, look.kind)}
              color={faded ? fadedColor : look.material === board.material ? color : catalog.color(look.material)}
              roughness={0.72}
              metalness={0}
              emissive={selected ? SELECTED : '#000000'}
              emissiveIntensity={selected ? 0.16 : 0}
              transparent={faded}
              opacity={faded ? FADED_OPACITY : 1}
              polygonOffset
              polygonOffsetFactor={1}
              polygonOffsetUnits={1}
              clippingPlanes={clip}
              clipShadows
            />
          ))]}
        </mesh>
      ))}

      {/* The through spline halves (spec §5.2): flat colour, no grain (C5), pulled toward the camera by a polygon offset so a half
          wins where it shows on the part's width faces; inside the wood the part's faces hide it. Front faces only; where a section
          cuts it, `insertNode` fills the cut (fu 796). Clickable as the part (the same handlers, raycast and tag). Keyed on `faded`, as the grain
          materials are (three bakes `transparent` into the program). */}
      {splines?.map(({ geo, color: c, faded: fc }, index) => (
        <mesh key={`spline-${index}`} geometry={geo} receiveShadow renderOrder={faded ? FADED_HALF_RENDER_ORDER : 0}
          raycast={raycast} onClick={onClick} onDoubleClick={onDoubleClick} userData={PART_MESH_DATA}>
          <meshStandardMaterial key={`spline-${faded}`} color={faded ? fc : c} roughness={0.72} metalness={0}
            emissive={selected ? SELECTED : '#000000'} emissiveIntensity={selected ? 0.16 : 0}
            transparent={faded} opacity={faded ? FADED_OPACITY : 1}
            polygonOffset={!faded} polygonOffsetFactor={-1} polygonOffsetUnits={-4}
            clippingPlanes={clip} clipShadows />
        </mesh>
      ))}

      {/* THREE.Color cannot parse 8-digit hex — it warns and falls back — so
          the edge's softness lives on the material, not in the colour string. */}
      <lineSegments geometry={lines.edges}>
        <lineBasicMaterial
          color={selected ? selectedEdge : faded ? fadedEdgeColor : edgeColor}
          transparent
          opacity={faded ? FADED_EDGE_OPACITY : selected ? 1 : 0.8}
          clippingPlanes={clip}
        />
      </lineSegments>

      {/* Glue seams (fu 562): the edges' colour and opacity (the user's ruling), clipped like them. */}
      {seamLines && (
        <lineSegments geometry={seamLines}>
          <lineBasicMaterial
            color={selected ? selectedEdge : faded ? fadedEdgeColor : edgeColor}
            transparent
            opacity={(faded ? FADED_EDGE_OPACITY : selected ? 1 : 0.8) * SEAM_OPACITY}
            clippingPlanes={clip}
          />
        </lineSegments>
      )}

      {/* The feature lines (SM-R16): in X-ray, the SELECTED part's draw on top (no depth test, after everything faded), so a
          slot buried in a joint shows; still clipped by a section (inv 51). Otherwise exactly the edges' material. */}
      {/* A clean hole's rims (fu 830): always depth-tested, exactly the edges' material; X-ray shows the hole as a void. */}
      {lines.holeLines && (
        <lineSegments geometry={lines.holeLines}>
          <lineBasicMaterial
            color={selected ? selectedEdge : faded ? fadedEdgeColor : edgeColor}
            transparent
            opacity={faded ? FADED_EDGE_OPACITY : selected ? 1 : 0.8}
            clippingPlanes={clip}
          />
        </lineSegments>
      )}

      {/* The X-ray hole voids (fu 830, XRAY_VOID_RENDER_ORDER): never picked or snapped, no shadow; clipped by a section (inv 51). */}
      {voids && (
        <mesh key="xray-voids" geometry={voids} renderOrder={XRAY_VOID_RENDER_ORDER} raycast={NO_RAYCAST}
          castShadow={false} receiveShadow={false} userData={NOT_PART_DATA}>
          <meshStandardMaterial color={XRAY_VOID_COLOR} roughness={1} metalness={0} side={THREE.BackSide}
            transparent opacity={XRAY_VOID_OPACITY} depthWrite={false} depthFunc={THREE.GreaterDepth}
            polygonOffset polygonOffsetFactor={-1} polygonOffsetUnits={-4} clippingPlanes={clip} />
        </mesh>
      )}

      {lines.featureLines && (xray && selected && !faded ? (
        // Keyed, so leaving X-ray remounts the plain line and no depthTest/renderOrder lingers on a reused object.
        <lineSegments key="feature-top" geometry={lines.featureLines} renderOrder={XRAY_FEATURE_RENDER_ORDER}>
          <lineBasicMaterial color={selectedEdge} transparent opacity={1} depthTest={false} clippingPlanes={clip} />
        </lineSegments>
      ) : (
        <lineSegments key="feature" geometry={lines.featureLines}>
          <lineBasicMaterial
            color={selected ? selectedEdge : faded ? fadedEdgeColor : edgeColor}
            transparent
            opacity={faded ? FADED_EDGE_OPACITY : selected ? 1 : 0.8}
            clippingPlanes={clip}
          />
        </lineSegments>
      ))}

      {cutNode && !leaned && (
        <group position={offset
          ? [-center[0] - offset[0], -center[1] - offset[1], -center[2] - offset[2]]
          : [-center[0], -center[1], -center[2]]}>
          {cutNode}
        </group>
      )}
    </group>
    {leaned && cutNode}
    </>
  );
}
