import type { BandType, Board } from './types';
import type { V3 } from './angleCuts';
import { DIMENSION_ORDER } from './geometry';
import { partGeometry } from './bodies';
import { camGroove, camGrooveRims, camLoop, coneSilhouettes, FLOOR_SNAP, headsMeet, holeBottom, holePieces, holeRing, pieceRole, tiltedHole, type CamGroove, type HeadsMeet, type Hole } from './holes';
import { hasPlugs } from './plugs';
import { boxPlanes, cutEntry, holeInStock, notchLines, openNotch, pluggedEnds, slideToCut, stockChecks, type CutEntry, type PluggedEnds } from './holeFaults';
import { fromWorld, toWorld } from './snapPoints';
import { flushEdge, mortiseInStock, mortiseLines, mouthRing, type MortiseShape } from './mortises';
import { clipSegment, stadiumRings } from './hulls';
import { biscuitLens, hasMiterSlots, isThroughSlot, miterSlotLines, miterSlotsOf, slotPrism } from './miterSlots';
import { miterSlotInStock } from './miterSlotFaults';
import { isBiscuitSlot } from './biscuitModel';
import { biscuitSlotsOf, faceBiscuitLens, faceSlotLines, faceSlotPrism, hasBiscuitSlots } from './biscuitSlots';
import { biscuitSlotInStock } from './biscuitSlotFaults';
import { hasMiterKeys, miterKeysOf } from './miterKeys';
import { kerfLineSet } from './keySolids';
import { slotDrawing } from './slotSolids';
import { roundMouthOnSurface } from './roundTenons';
import { boreSpan, cavitySpan, crossingLoops } from './pinCrossings';
import { miterKeyInStock } from './miterKeyFaults';
import { cross, dot } from './vec';

type Vec3 = [number, number, number];

/** The polygon a hole's rim is DRAWN as on the sheet (print scale; spec §3.4). The viewport keeps HOLE_SEGMENTS (48). */
export const DRAWING_HOLE_SEGMENTS = 96;


/**
 * One part's hole lines for a view looking along `toward` (from the model to the viewer), in world space, no explode
 * offset (spec §3.4): every hole's entry rim and far rim (a through hole's exit, a blind hole's bottom) as
 * DRAWING_HOLE_SEGMENTS-gons — a rim whose plane is edge-on to the view as the ONE segment it projects to (ruling R2) —
 * and, unless the view looks down the axis, the wall's two silhouette generators, the lines where the cylinder's surface turns away from the viewer. Built only from `toWorld` of board-local points
 * (invariant 44): the radial directions U, V and the axis A are differences of mapped points, so every turn, posture and
 * mirror is the one composition's. The silhouette's radial r = (V·T)·U − (U·T)·V, scaled to the radius, is the one
 * direction in the disc plane perpendicular to T. drawView decides what is hidden; this module decides nothing about it.
 * Rims come first, then the silhouettes.
 *
 * `visibleOnly` (fu 344: a view that draws no hidden lines, the Plans sheet's exploded isometric): a CLEAN hole's
 * (holeInStock) blind bottom rim and wall silhouettes are left out — they lie inside the hole-free occluding body, so they
 * are always hidden, and the hidden-line pass only threw them away. A faulted hole keeps every line (its wall can run
 * into air).
 */
export function holeDrawingSegments(b: Board, toward: readonly number[], visibleOnly = false): [Vec3, Vec3][] {
  return holeDrawingTagged(b, toward, visibleOnly).map(({ A, E }) => [A, E]);
}

/** `holeDrawingSegments` with each segment's ROW id, so the Plans sheet can key a row's lines (feature callouts spec §4.1). */
export function holeDrawingTagged(b: Board, toward: readonly number[], visibleOnly = false): Line[] {
  const holes = partGeometry(b).holes;
  if (holes.length === 0) return [];
  const checks = visibleOnly ? stockChecks(b) : null;
  const inside = (h: (typeof holes)[number]) => checks !== null && holeInStock(b, h, checks);
  // A plugged counterbore (fu 1085): the checks are computed only when a row asks for them, so an unplugged board pays nothing.
  const plugRows = hasPlugs(b);
  const plugChecks = plugRows ? (checks ?? stockChecks(b)) : undefined;
  const P = (p: readonly number[]): Vec3 => toWorld(b, { length: p[0]!, width: p[1]!, thickness: p[2]! });
  // Per hole: its rims, then its wall silhouettes; the sheet takes every hole's rims first, then every wall.
  const lines = holes.map((h): { rims: Line[]; walls: Line[] } => {
    // A round tenon's pin bore (fu 1110 (a)): its lines moved along the pin onto the tenon's round surface (true saddle mouths).
    const onSurface = roundMouthOnSurface(b, h);
    if (onSurface) {
      const local = (v: Vec3): V3 => { const q = fromWorld(b, v); return [q.length, q.width, q.thickness]; };
      const lift = (ls: Line[]) => ls.map((l) => ({ ...l, A: P(onSurface(local(l.A))), E: P(onSurface(local(l.E))) }));
      // The mouths as the saddle curves they are, never `squareLines`' edge-on segment (a saddle is not flat: seen along the tenon
      // that segment is a chord inside the tenon); the wall generators run along the pin, so lifting them along it is exact.
      const rims = [0, h.depth].flatMap((t) => {
        const ring = holeRing(h, t, DRAWING_HOLE_SEGMENTS).map((p) => P(onSurface(p)));
        return ring.map((A, k): Line => ({ A, E: ring[(k + 1) % ring.length]!, row: h.row }));
      });
      if (!tiltedHole(h)) return { rims, walls: lift(squareLines(h, P, toward, false).walls) };
      // An OBLIQUE pin (fu 1106; final review, Important 3): its two silhouette generators run along the bit, r either side of the
      // bore's centre line square to the view, each end then carried along the bore onto the round surface.
      const C = P(h.centre), F = P([0, 1, 2].map((i) => h.centre[i]! + h.bit[i]!));
      const B: Vec3 = [F[0] - C[0], F[1] - C[1], F[2] - C[2]];
      const g = cross(B, toward), gn = Math.hypot(g[0], g[1], g[2]);
      if (gn <= 1e-9) return { rims, walls: [] };   // looking down the bore: the rims cover its wall
      const walls = [1, -1].map((sg): Line => {
        const w = [0, 1, 2].map((i) => (sg * h.radius * g[i]!) / gn);
        const at = (t: number): Vec3 => P(onSurface(local([C[0] + w[0]! + t * B[0], C[1] + w[1]! + t * B[1], C[2] + w[2]! + t * B[2]])));
        return { A: at(0), E: at(h.depth), row: h.row };
      });
      return { rims, walls };
    }
    // A reamed bore (fu 449, tapered sockets spec §4), square or tilted: its own rims and cone silhouettes; one entering
    // through an end cut (fu 1099 (e)) from the cut plane, as the mesh cuts it.
    if (h.taper !== undefined && !h.mate) return taperedLines(b, h, P, toward, inside(h), b.angleCuts.length > 0 ? cutEntry(b, h) : null);
    if (h.mate && !h.head && !tiltedHole(h)) return h.mate.role === 'cam' ? boltLines(h, P, toward, inside(h)) : camLines(h, P, toward, inside(h));
    if (tiltedHole(h)) {
      const l = tiltedLines(h, P, toward, inside(h), b.angleCuts.length > 0 ? cutEntry(b, h) : null);
      if (h.point === undefined) return l;
      // A tilted point (fu 1079, tilted-point spec §5): the bore as before, then the cone's two silhouette generators.
      return { rims: l.rims, walls: [...l.walls, ...tiltedPointLines(holePieces(h).find((p) => pieceRole(p) === 'point')!, P, toward, inside(h))] };
    }
    // A bore entering through an end cut's face (aprons spec §3.4) draws its mouth on the cut plane; every other hole is as ever.
    if (h.head) return headedLines(h, P, toward, inside(h), plugRows ? pluggedEnds(b, h, plugChecks) : NO_PLUG);
    // Open holes spec §5 (fu 331): an open notch's lines clipped to the stock box (no arc in air), and its side-face lines.
    const edge = openNotch(b, h);
    if (edge) {
      const box = boxPlanes(b);
      const local = (v: Vec3): V3 => { const q = fromWorld(b, v); return [q.length, q.width, q.thickness]; };
      const clip = (ls: Line[]): Line[] => ls.flatMap((l) => {
        const c = clipSegment(box, local(l.A), local(l.E));
        return c ? [{ ...l, A: P(c[0]), E: P(c[1]) }] : [];
      });
      const l = squareLines(h, P, toward, false, true, null);
      return { rims: [...clip(l.rims), ...notchLines(b, h, edge).map(([a, e]): Line => ({ A: P(a), E: P(e), row: h.row }))], walls: clip(l.walls) };
    }
    const l = squareLines(h, P, toward, inside(h), true, b.angleCuts.length > 0 ? cutEntry(b, h) : null);
    if (h.point === undefined) return l;
    // Pointed bottoms spec §7: the bore as before, then the cone's two generators to the apex (no rim of its own).
    return { rims: l.rims, walls: [...l.walls, ...pointLines(holePieces(h).find((p) => pieceRole(p) === 'point')!, P, toward, inside(h))] };
  });
  // A pin crossing its socket or mortise (fu 1122 D6, pin crossings drawn spec E2): its walls stop at the cavity's air, its two
  // loops are drawn, and a crossed socket's walls stop at the pin's bore. Read only through `pinCrossings.ts` (inv 50).
  const crossed = holes.filter((h) => h.crossing);
  if (crossed.length > 0) {
    const local = (v: Vec3): V3 => { const q = fromWorld(b, v); return [q.length, q.width, q.thickness]; };
    holes.forEach((h, i) => {
      const l = lines[i]!;
      if (h.crossing) {
        l.walls = l.walls.flatMap((w) => cutOut(w, cavitySpan(h, local(w.A), local(w.E))));
        if (!inside(h)) l.rims.push(...loopLines(h, P, toward));   // a clean pin's loops lie inside the occluder (visibleOnly)
      } else if (h.windows) {
        const pins = crossed.filter((p) => { const c = p.crossing!.cavity; return 'socket' in c && c.socket.row === h.row && c.socket.index === h.index; });
        l.walls = pins.reduce((ws, p) => ws.flatMap((w) => cutOut(w, boreSpan(p, local(w.A), local(w.E)))), l.walls);
      }
    });
  }
  return [...lines.flatMap((l) => l.rims), ...lines.flatMap((l) => l.walls)];
}

/** A line with the span [f0, f1] (fractions of A → E) left out: the pieces either side, a piece of no length dropped. The
 *  world map is affine, so a fraction of the board-local segment is the same fraction of the world one. */
function cutOut<T extends { A: Vec3; E: Vec3 }>(l: T, span: [number, number] | null): T[] {
  if (!span) return [l];
  const at = (f: number): Vec3 => [l.A[0] + f * (l.E[0] - l.A[0]), l.A[1] + f * (l.E[1] - l.A[1]), l.A[2] + f * (l.E[2] - l.A[2])];
  const out: T[] = [];
  if (span[0] > 1e-12) out.push({ ...l, E: at(span[0]) });
  if (span[1] < 1 - 1e-12) out.push({ ...l, A: at(span[1]) });
  return out;
}

/** A crossed pin's two loops at the drawing's segment count (`crossingLoops`), each a closed rim; a loop on a mortise's flat
 *  cheek seen edge-on is the ONE segment it projects to (ruling R2), between its extremes along the in-plane line square to the
 *  view. A socket's loop is a saddle, never flat. */
function loopLines(h: Hole, P: ToWorld, toward: readonly number[]): Line[] {
  const loops = crossingLoops(h, DRAWING_HOLE_SEGMENTS);
  const flat = 'mortise' in h.crossing!.cavity;
  const C = P(h.centre), F = P([0, 1, 2].map((i) => h.centre[i]! + h.bit[i]!));
  const n: Vec3 = [F[0] - C[0], F[1] - C[1], F[2] - C[2]];   // a cheek's normal is the pin's bit
  const s = cross(n, toward), sn = Math.hypot(s[0], s[1], s[2]);
  const edgeOn = flat && Math.abs(dot(n, toward)) <= 1e-9 * Math.hypot(n[0], n[1], n[2]) && sn > 0;
  return [loops.entry, loops.exit].flatMap((loop): Line[] => {
    const ring = loop.map(P);
    if (edgeOn) {
      const along = ring.map((p) => dot(p, s) / sn);
      return [{ A: ring[along.indexOf(Math.min(...along))]!, E: ring[along.indexOf(Math.max(...along))]!, row: h.row }];
    }
    return ring.map((A, k) => ({ A, E: ring[(k + 1) % ring.length]!, row: h.row }));
  });
}

/** `into` (code review R9, the user's ruling 2026-11-24): on a headed hole's INNER ring only (the mouth of every piece past
 *  the head: a counterbore's step ring r, a countersink's cone foot r), the unit axis from the mouth into the stock. Looking
 *  into the mouth along it, the sight line from that ring runs up the head's own open void, so drawView does not let the
 *  part's own wood hide it. Absent on every other line. */
type Line = { A: Vec3; E: Vec3; row: string; into?: Vec3 };
type ToWorld = (p: readonly number[]) => Vec3;
/** How a plugged counterbore (fu 1085) changes `squareLines`: `mouthOnly` draws a plugged piece as its mouth ring alone (the
 *  plug's visible edge: no wall, no ring at its step); `noInto` leaves the `into` tag off a bore's mouth ring when the head
 *  above it is plugged (no open void to see into). Absent: as ever. */
type SquarePlug = { mouthOnly?: boolean; noInto?: boolean; skipFar?: boolean };
const NO_PLUG: PluggedEnds = { head: false, exit: false };

/** A square hole's lines, as they always were (drawingIdentity): its world frame from mapped points only — centre C,
 *  axis A (entry to far rim), silhouette radial r (null when the view looks down the axis), and whether the rim's plane
 *  is edge-on to the view. */
function squareLines(h: Hole, P: ToWorld, toward: readonly number[], clean: boolean, mouth = true, cut: CutEntry | null = null, farInner = false, plug: SquarePlug = {}): { rims: Line[]; walls: Line[] } {
  const rims: Line[] = [];
  const walls: Line[] = [];
  const f = frameLines(h, P, toward);
  const { C, A, r, edgeOn } = f;
  // A headed bore's mouth is the head's inner ring (`!mouth`): seen INTO the head along the axis it is visible (code review R9).
  const len = Math.hypot(A[0]!, A[1]!, A[2]!);
  const into: Vec3 | null = !mouth && !plug.noInto && len > 0 ? [A[0]! / len, A[1]! / len, A[2]! / len] : null;
  const intoView = into !== null && into[0] * toward[0]! + into[1] * toward[1]! + into[2] * toward[2]! <= -(1 - 1e-9);
  const tag = (l: Line): Line => (into ? { ...l, into } : l);
  // R9 mirrored (fu 572): a bore under a far-side counterbore (`farInner`) has its FAR ring as the exit step's inner ring,
  // seen into the exit head along the axis from the far face into the stock (−A).
  const farInto: Vec3 | null = farInner && len > 0 ? [-A[0]! / len + 0, -A[1]! / len + 0, -A[2]! / len + 0] : null;
  const farIntoView = farInto !== null && farInto[0] * toward[0]! + farInto[1] * toward[1]! + farInto[2] * toward[2]! <= -(1 - 1e-9);
  const farTag = (l: Line): Line => (farInto ? { ...l, into: farInto } : l);
  const tagAt = (t: number, l: Line): Line => (t === 0 ? tag(l) : farTag(l));
  for (const t of [0, h.depth]) {
    if (plug.mouthOnly && t !== 0) continue;   // a plugged counterbore: the plug's edge only, no ring at the step
    if (clean && !h.through && t === h.depth) continue;   // visibleOnly: a clean blind bottom is always hidden
    if (clean && !mouth && t === 0 && !intoView) continue;   // visibleOnly: a head's inner ring is inside the stock, unless seen into the head
    if (clean && plug.skipFar && t === h.depth) continue;   // a plugged exit: the bore's far ring is inside the wood, culled anyway
    if (clean && farInto && t === h.depth && !farIntoView) continue;   // likewise the exit step's inner ring, unless seen into the exit head
    if (cut && t === 0) { rims.push(...cutMouthLines(h, cut, P, toward)); continue; }   // the mouth is the ring ON the cut plane
    if (edgeOn && r) {
      // Edge-on, the rim projects to exactly the diameter across r (ruling R2): ONE segment, not 96 chords folded back
      // along one line, so a hidden rim reads dashed on the sheet.
      const k = t / h.depth;
      const c = [C[0] + k * A[0]!, C[1] + k * A[1]!, C[2] + k * A[2]!];
      const l: Line = {
        A: [c[0]! - r[0]!, c[1]! - r[1]!, c[2]! - r[2]!],
        E: [c[0]! + r[0]!, c[1]! + r[1]!, c[2]! + r[2]!],
        row: h.row,
      };
      rims.push(tagAt(t, l));
      continue;
    }
    const ring = holeRing(h, t, DRAWING_HOLE_SEGMENTS).map(P);
    for (let i = 0; i < ring.length; i += 1) {
      const l: Line = { A: ring[i]!, E: ring[(i + 1) % ring.length]!, row: h.row };
      rims.push(tagAt(t, l));
    }
  }
  if (r && !clean && cut) {
    // Each silhouette generator runs from where it meets the cut plane to the bottom (the stock end's run is air).
    const a = DIMENSION_ORDER.indexOf(h.axis);
    for (const s of silhouetteOffsets(h, P, toward) ?? []) {
      const p: V3 = [h.centre[0], h.centre[1], h.centre[2]];
      p[s.u] += s.o[0]; p[s.v] += s.o[1];
      const q: V3 = [p[0], p[1], p[2]];
      q[a] += h.dir * h.depth;
      walls.push({ A: P(slideToCut(cut, h, p)), E: P(q), row: h.row });
    }
  } else if (r && !clean && !plug.mouthOnly) {   // visibleOnly: a clean hole's wall is always hidden
    for (const s of [1, -1]) {
      const p0: Vec3 = [C[0] + s * r[0]!, C[1] + s * r[1]!, C[2] + s * r[2]!];
      walls.push({ A: p0, E: [p0[0] + A[0]!, p0[1] + A[1]!, p0[2] + A[2]!], row: h.row });
    }
  }
  return { rims, walls };
}

/**
 * An entering bore's mouth rim (aprons spec §3.4): the mouth ring with each point slid along the axis onto the cut plane
 * (`slideToCut`, board-local), then mapped through the one composition. The slid ring is an ellipse (centre c, ring[0] - c
 * and ring[¼] - c its conjugate half-axes); seen edge-on (the plane's normal square to the view) it is the ONE segment
 * between its extremes along the in-plane line square to the view (ruling R2), as `tiltedLines` draws an edge-on rim.
 */
function cutMouthLines(h: Hole, cut: CutEntry, P: ToWorld, toward: readonly number[]): Line[] {
  const ring = holeRing(h, 0, DRAWING_HOLE_SEGMENTS).map((p) => P(slideToCut(cut, h, p)));
  const n = ring.length;
  const c = ring[0]!.map((x, i) => (x + ring[n / 2]![i]!) / 2);
  const P0 = ring[0]!.map((x, i) => x - c[i]!);
  const Q0 = ring[n / 4]!.map((x, i) => x - c[i]!);
  const normal = cross(P0, Q0);
  const nn = Math.hypot(normal[0], normal[1], normal[2]);
  const s = cross(normal, toward);
  const sn = Math.hypot(s[0], s[1], s[2]);
  if (Math.abs(dot(normal, toward)) <= 1e-9 * nn && sn > 0) {
    const ps = dot(P0, s) / sn; const qs = dot(Q0, s) / sn;
    const m = Math.hypot(ps, qs);
    const e = [0, 1, 2].map((i) => (ps * P0[i]! + qs * Q0[i]!) / m);
    return [{ A: [c[0]! - e[0]!, c[1]! - e[1]!, c[2]! - e[2]!], E: [c[0]! + e[0]!, c[1]! + e[1]!, c[2]! + e[2]!], row: h.row }];
  }
  return ring.map((a, i) => ({ A: a, E: ring[(i + 1) % n]!, row: h.row }));
}

/** The local offset of a silhouette generator from the axis (in-plane, board-local), by the same tu/tv weights `frameLines` uses
 *  for the world radial r = (tv·U − tu·V)/n, so the generator is found through the one composition (inv 44). Null looking down the axis. */
function silhouetteOffsets(h: Hole, P: ToWorld, toward: readonly number[]): { u: number; v: number; o: [number, number] }[] | null {
  const a = DIMENSION_ORDER.indexOf(h.axis);
  const [u, v] = [0, 1, 2].filter((i) => i !== a) as [number, number];
  const at = (du: number, dv: number): Vec3 => {
    const p: V3 = [h.centre[0], h.centre[1], h.centre[2]];
    p[u] += du; p[v] += dv;
    return P(p);
  };
  const C = at(0, 0);
  const tu = dot(at(h.radius, 0).map((x, i) => x - C[i]!), toward);
  const tv = dot(at(0, h.radius).map((x, i) => x - C[i]!), toward);
  const n = Math.hypot(tu, tv);
  if (n <= 1e-9 * h.radius) return null;
  return [1, -1].map((s) => ({ u, v, o: [(s * h.radius * tv) / n, (-s * h.radius * tu) / n] as [number, number] }));
}

/** A cam pair's BOLT (spec §6.1): the mouth rim as `squareLines` draws it, NO bottom rim, the intersection loop `camLoop` as a
 *  closed rim (a clean pair's is inside the stock: left out under visibleOnly), and each wall silhouette run from the mouth to
 *  where it meets the cam's cylinder, local b = F.b − dir·√(R² − o_c²) (a dipping pair's generator past the cam's floor runs
 *  to the bolt's bottom instead). A touching or dipping pair's loop and groove edges: `camGrooveRims`, spec §5.3. */
function boltLines(h: Hole, P: ToWorld, toward: readonly number[], clean: boolean): { rims: Line[]; walls: Line[] } {
  const F = h.mate!;
  const a = DIMENSION_ORDER.indexOf(h.axis);
  const c = 3 - DIMENSION_ORDER.indexOf(F.axis) - a;
  const rims = squareLines(h, P, toward, true).rims;   // clean: the mouth rim only (the blind bottom and the walls are left out)
  const walls: Line[] = [];
  if (!clean) {
    // A touching or dipping pair (fu 599, spec §5.3): the groove's rims at the drawing's segment count, the SAME set the
    // viewport draws (`camGrooveRims`); a clear pair is as ever (drawingIdentity).
    const groove = camGroove(h, DRAWING_HOLE_SEGMENTS);
    if (groove) rims.splice(0, rims.length, ...grooveRimLines(h, groove, P, toward, rims));
    else {
      const loop = camLoop(h, DRAWING_HOLE_SEGMENTS).map(P);
      for (let i = 0; i < loop.length; i += 1) rims.push({ A: loop[i]!, E: loop[(i + 1) % loop.length]!, row: h.row });
    }
    const fa = DIMENSION_ORDER.indexOf(F.axis);
    const floor = F.centre[fa]! + F.dir * F.depth;
    for (const s of silhouetteOffsets(h, P, toward) ?? []) {
      const p: V3 = [h.centre[0], h.centre[1], h.centre[2]];
      p[s.u] += s.o[0]; p[s.v] += s.o[1];
      const q: V3 = [p[0], p[1], p[2]];
      // A generator past the cam's floor (a dipping pair's groove) runs on to the bolt's bottom; any other stops on the cylinder.
      if (groove?.case === 'dipping' && F.dir * (p[fa]! - floor) > FLOOR_SNAP) q[a] = h.centre[a]! + h.dir * h.depth;
      else q[a] = F.centre[a]! - h.dir * Math.sqrt(Math.max(0, F.radius * F.radius - (p[c]! - F.centre[c]!) ** 2));
      walls.push({ A: P(p), E: P(q), row: h.row });
    }
  }
  return { rims, walls };
}

/**
 * A touching or dipping BOLT's groove rims (fu 599, spec §5.3): `camGrooveRims` at the drawing's segment count, each projected
 * line drawn ONCE (the sheet does not merge coincident segments; a hidden rim must read dashed, not near-solid). The bottom
 * plane's run `Q₁ … Q₂` and chord `Q₁Q₂` lie in one plane square to the bolt's axis: seen edge-on (R2) they are the ONE segment
 * spanning the run's extent across the view. A line parallel to the view is a point and is dropped (the slot lines looking
 * down the bolt). What remains, the `mouth` rim included, and coincides EXACTLY in projection (the slot lines, and the loop's two
 * halves, in the view along the third axis; the loop and the bottom run on the mouth's circle looking down the bolt) keeps the
 * one nearer the viewer: whatever hides it hides the one behind it.
 */
function grooveRimLines(h: Hole, g: CamGroove, P: ToWorld, toward: readonly number[], mouth: readonly Line[]): Line[] {
  const a = DIMENSION_ORDER.indexOf(h.axis);
  const bottomA = h.centre[a]! + h.dir * h.depth;   // as ringOf writes the bottom ring's `a`, bit for bit
  const { C, A, r, edgeOn } = frameLines(h, P, toward);
  const segs = camGrooveRims(h, g, DRAWING_HOLE_SEGMENTS);
  const onBottom = (p: readonly number[]) => p[a] === bottomA;
  const out: Vec3[][] = mouth.map((l) => [l.A, l.E]);
  const bottom = segs.filter(([p, q]) => onBottom(p) && onBottom(q));
  for (const [p, q] of segs) if (!(onBottom(p) && onBottom(q)) || !(edgeOn && r)) out.push([P(p), P(q)]);
  if (edgeOn && r && bottom.length > 0) {
    const rn = Math.hypot(r[0]!, r[1]!, r[2]!);
    const fc = [C[0] + A[0]!, C[1] + A[1]!, C[2] + A[2]!];
    const xs = bottom.flatMap(([p, q]) => [p, q].map((v) => { const w = P(v); return ((w[0] - fc[0]!) * r[0]! + (w[1] - fc[1]!) * r[1]! + (w[2] - fc[2]!) * r[2]!) / rn; }));
    const at = (x: number): Vec3 => [fc[0]! + (x * r[0]!) / rn, fc[1]! + (x * r[1]!) / rn, fc[2]! + (x * r[2]!) / rn];
    out.push([at(Math.min(...xs)), at(Math.max(...xs))]);
  }
  // Projection basis square to the view.
  const tn = toward.map((x) => x / Math.hypot(toward[0]!, toward[1]!, toward[2]!));
  const pick = Math.abs(tn[0]!) < 0.9 ? [1, 0, 0] : [0, 1, 0];
  const u1 = cross(tn, pick); const un = Math.hypot(u1[0], u1[1], u1[2]);
  const e1 = [u1[0] / un, u1[1] / un, u1[2] / un];
  const e2 = cross(tn, e1);
  const proj = (v: Vec3): [number, number] => [dot(v, e1), dot(v, e2)];
  type Seg = { s: Vec3[]; p: [number, number]; q: [number, number] };
  const mk = (s: Vec3[]): Seg => ({ s, p: proj(s[0]!), q: proj(s[1]!) });
  const long = (g: Seg) => Math.hypot(g.p[0] - g.q[0], g.p[1] - g.q[1]) > 1e-9;
  const lerp = (g: Seg, t: number): Vec3 => [0, 1, 2].map((i) => g.s[0]![i]! + t * (g.s[1]![i]! - g.s[0]![i]!)) as Vec3;
  /** The parameter interval of `o` along `g`, when the two are collinear in projection and overlap by more than 1e-9; else null. */
  const overlap = (g: Seg, o: Seg): [number, number] | null => {
    const d = [g.q[0] - g.p[0], g.q[1] - g.p[1]];
    const L = Math.hypot(d[0]!, d[1]!);
    const off = (x: [number, number]) => Math.abs((x[0] - g.p[0]) * d[1]! - (x[1] - g.p[1]) * d[0]!) / L;
    if (off(o.p) > 1e-9 || off(o.q) > 1e-9) return null;
    const par = (x: [number, number]) => ((x[0] - g.p[0]) * d[0]! + (x[1] - g.p[1]) * d[1]!) / (L * L);
    const lo = Math.max(0, Math.min(par(o.p), par(o.q)));
    const hi = Math.min(1, Math.max(par(o.p), par(o.q)));
    return (hi - lo) * L > 1e-9 ? [lo, hi] : null;
  };
  /** `g` without [t0, t1]: up to two pieces. */
  const without = (g: Seg, t0: number, t1: number): Seg[] => {
    const L = Math.hypot(g.q[0] - g.p[0], g.q[1] - g.p[1]);
    const pieces: Seg[] = [];
    if (t0 * L > 1e-9) pieces.push(mk([g.s[0]!, lerp(g, t0)]));
    if ((1 - t1) * L > 1e-9) pieces.push(mk([lerp(g, t1), g.s[1]!]));
    return pieces;
  };
  const kept: Seg[] = [];
  const queue: Seg[] = out.map(mk).filter(long);
  for (let g = queue.shift(); g !== undefined; g = queue.shift()) {
    let dropped = false;
    for (let i = 0; i < kept.length && !dropped; i += 1) {
      const f = kept[i]!;
      const t = overlap(g, f);
      if (!t) continue;
      // Which lies nearer the viewer over the shared stretch (the middle of it, on each)?
      const mid = lerp(g, (t[0] + t[1]) / 2);
      const L = Math.hypot(f.q[0] - f.p[0], f.q[1] - f.p[1]);
      const tf = ((((proj(mid)[0] - f.p[0]) * (f.q[0] - f.p[0]) + (proj(mid)[1] - f.p[1]) * (f.q[1] - f.p[1])) / (L * L)));
      if (dot(mid, tn) > dot(lerp(f, tf), tn)) {   // g is nearer: f gives up the stretch
        const tf0 = overlap(f, g)!;
        kept.splice(i, 1);
        kept.push(...without(f, tf0[0], tf0[1]));
        i = -1;
      } else {   // f is nearer (or level): g gives it up
        queue.push(...without(g, t[0], t[1]));
        dropped = true;
      }
    }
    if (!dropped) kept.push(g);
  }
  return kept.map((k) => ({ A: k.s[0]!, E: k.s[1]!, row: h.row }));
}

/** A cam pair's CAM (spec §6.1): `squareLines`' rims, its two walls but each generator on the bolt's side that runs across the
 *  bolt's opening split in two pieces either side of the window `a ∈ E.a ± √(r² − o_c²)` (the bolt's air). */
function camLines(h: Hole, P: ToWorld, toward: readonly number[], clean: boolean): { rims: Line[]; walls: Line[] } {
  const E = h.mate!;
  const a = DIMENSION_ORDER.indexOf(h.axis);
  const bi = DIMENSION_ORDER.indexOf(E.axis);
  const ci = 3 - a - bi;
  const groove = clean ? null : camGroove(h, DRAWING_HOLE_SEGMENTS);
  // A groove pair draws its own floor rim (`farRimLines`): `squareLines` supplies the mouth only (the walls it returns are unused here).
  // A TOUCHING pair seen edge-on keeps `squareLines`' whole-diameter segment, as before.
  const own = groove !== null && (groove.case === 'dipping' || !frameLines(h, P, toward).edgeOn);
  const { rims } = squareLines(h, P, toward, clean || own);
  const walls: Line[] = [];
  if (!clean) {
    if (groove && own) farRimLines(h, groove, P, toward, rims);
    for (const s of silhouetteOffsets(h, P, toward) ?? []) {
      const p: V3 = [h.centre[0], h.centre[1], h.centre[2]];
      p[s.u] += s.o[0]; p[s.v] += s.o[1];
      const ob = p[bi]! - h.centre[bi]!;
      const oc = p[ci]! - E.centre[ci]!;
      const at = (t: number): Vec3 => { const q: V3 = [p[0], p[1], p[2]]; q[a] += h.dir * t; return P(q); };
      if (ob * E.dir < 0 && Math.abs(oc) < E.radius) {
        const w = Math.sqrt(E.radius * E.radius - oc * oc);
        const te = h.dir * (E.centre[a]! - h.centre[a]!);
        const lo = te - w;
        const hi = te + w;
        if (lo > 0) walls.push({ A: at(0), E: at(Math.min(lo, h.depth)), row: h.row });
        if (hi < h.depth) walls.push({ A: at(Math.max(hi, 0)), E: at(h.depth), row: h.row });
      } else walls.push({ A: at(0), E: at(h.depth), row: h.row });
    }
  }
  return { rims, walls };
}

/**
 * A touching or dipping cam's FLOOR rim (fu 599, spec §5.3), replacing the full far ring `squareLines` pushed: the viewport's
 * set at the drawing's segment count (`camGrooveRims`; dipping: P₁ … P₂ with the window's run left out, touching: P inserted).
 * Seen edge-on (R2) a DIPPING rim is the ONE segment spanning the kept points' extent across the view, so the window's end
 * shows (a touching ring is the whole diameter, as before: `squareLines`' segment stands).
 */
function farRimLines(h: Hole, g: CamGroove, P: ToWorld, toward: readonly number[], rims: Line[]): void {
  const { C, A, r, edgeOn } = frameLines(h, P, toward);
  const segs = camGrooveRims(h, g, DRAWING_HOLE_SEGMENTS);
  if (edgeOn && r) {
    const rn = Math.hypot(r[0]!, r[1]!, r[2]!);
    const fc = [C[0] + A[0]!, C[1] + A[1]!, C[2] + A[2]!];
    const along = (p: readonly number[]) => { const w = P(p); return ((w[0] - fc[0]!) * r[0]! + (w[1] - fc[1]!) * r[1]! + (w[2] - fc[2]!) * r[2]!) / rn; };
    const xs = segs.flatMap(([p, q]) => [along(p), along(q)]);
    const lo = Math.min(...xs); const hi = Math.max(...xs);
    const at = (x: number): Vec3 => [fc[0]! + (x * r[0]!) / rn, fc[1]! + (x * r[1]!) / rn, fc[2]! + (x * r[2]!) / rn];
    rims.push({ A: at(lo), E: at(hi), row: h.row });
    return;
  }
  for (const [p, q] of segs) rims.push({ A: P(p), E: P(q), row: h.row });
}

/** A headed hole's lines (counterbores spec §8), piece by piece: a cylinder piece through `squareLines` unchanged, a frustum
 *  through `coneLines`. A counterbore draws the mouth rim R, the step's outer rim R and inner rim r, the bore's far rim r,
 *  with R walls over the head and r walls past it; a countersink the mouth rim R and the bore's mouth (the cone's far rim,
 *  drawn once, by the bore). A bore with no depth (a through counterbore deeper than the part: faulted) is skipped. A
 *  far-side counterbore (fu 572, spec §7) is a second MOUTH piece: its far-face rim R₂ is never `into`-tagged, and the bore's
 *  far ring, the exit step's inner ring, is R9 mirrored (`into` along the axis into the exit head). */
function headedLines(h: Hole, P: ToWorld, toward: readonly number[], clean: boolean, plugged: PluggedEnds = NO_PLUG): { rims: Line[]; walls: Line[] } {
  const meet = headsMeet(h);
  if (meet) return meetLines(h, meet, P, toward, clean);
  const rims: Line[] = [];
  const walls: Line[] = [];
  const exit = h.exit !== undefined;
  for (const q of holePieces(h)) {
    if (q.depth <= 0) continue;
    const role = pieceRole(q);
    if (role === 'point') { walls.push(...pointLines(q, P, toward, clean)); continue; }
    // A head or exit that outruns the part (a kept too-deep fault) is drawn to the far face only (fu 577 (1)'s clamp, as
    // `holeRims`): no ring or wall in air. A clean row's piece is passed as it is. A clamped frustum (an over-deep
    // countersink) keeps its slope: its `tip` becomes the cone's radius at the far face, not the bore's.
    const p = q.depth > h.depth
      ? { ...q, depth: h.depth, reach: h.depth, ...(q.tip !== undefined ? { tip: q.radius + ((q.tip - q.radius) * h.depth) / q.depth } : {}) }
      : q;
    // The MOUTH pieces: the head (on the entry face) and the exit (fu 572, on the far face): neither is `into`-tagged.
    // A plugged end (fu 1085) is its mouth ring alone, and never `into`-tagged: the sight line from the bore's step-end ring
    // (or, under an exit, its far ring) no longer runs up an open head void.
    const plug: SquarePlug = { mouthOnly: (role === 'head' && plugged.head) || (role === 'exit' && plugged.exit), noInto: role === 'bore' && plugged.head, skipFar: role === 'bore' && exit && plugged.exit };
    const l = p.tip !== undefined ? coneLines(p, P, toward, clean) : squareLines(p, P, toward, clean, role === 'head' || role === 'exit', null, exit && !plugged.exit && role === 'bore', plug);
    rims.push(...l.rims);
    walls.push(...l.walls);
  }
  return { rims, walls };
}

/** Heads that meet (fu 1091, heads-meet spec §3): the union's rings (`headsMeetRings`' set) and each piece's own walls (a
 *  cylinder's or a cone's silhouettes over its span). The two mouths are never `into`-tagged; a step's two rings are, along
 *  the axis from the mouth whose side the step faces (R9: seen into that head the part's wood does not hide them), and a
 *  crease's ring from the entry (the cone side). Nothing is drawn where one head lies in the other's air. */
function meetLines(h: Hole, m: HeadsMeet, P: ToWorld, toward: readonly number[], clean: boolean): { rims: Line[]; walls: Line[] } {
  const rims: Line[] = [];
  const walls: Line[] = [];
  const { A } = frameLines(h, P, toward);
  const len = Math.hypot(A[0]!, A[1]!, A[2]!);
  const down: Vec3 = [A[0]! / len + 0, A[1]! / len + 0, A[2]! / len + 0];
  const up: Vec3 = [-down[0] + 0, -down[1] + 0, -down[2] + 0];
  const ring = (p: Hole, t: number, into?: Vec3) => {
    // A cone piece's ring at t is a cylinder's of the cone's radius there (one frame, so the edge-on segment is its diameter).
    const { tip, ...rest } = p;
    const cyl: Hole = { ...rest, radius: tip === undefined ? p.radius : p.radius + ((tip - p.radius) * t) / p.depth };
    const tag = (l: Line): Line => (into ? { ...l, into } : l);
    const f = frameLines(cyl, P, toward);
    if (f.edgeOn && f.r) {
      const k = t / cyl.depth;
      const c = [0, 1, 2].map((i) => f.C[i]! + k * f.A[i]!);
      rims.push(tag({ A: [c[0]! - f.r![0]!, c[1]! - f.r![1]!, c[2]! - f.r![2]!], E: [c[0]! + f.r![0]!, c[1]! + f.r![1]!, c[2]! + f.r![2]!], row: h.row }));
      return;
    }
    const pts = holeRing(cyl, t, DRAWING_HOLE_SEGMENTS).map(P);
    for (let i = 0; i < pts.length; i += 1) rims.push(tag({ A: pts[i]!, E: pts[(i + 1) % pts.length]!, row: h.row }));
  };
  const { near, far } = m;
  if (near) ring(near, 0); else ring(far!, far!.depth);
  if (far) ring(far, 0); else ring(near!, near!.depth);
  if (m.step) {
    const into = m.step.toward === 'entry' ? down : up;
    ring(near!, near!.depth, into);
    ring(far!, far!.depth, into);
  } else if (m.crease) ring(far!, far!.depth, down);
  for (const p of [near, far]) if (p) walls.push(...(p.tip !== undefined ? coneLines(p, P, toward, clean) : squareLines(p, P, toward, clean)).walls);
  return { rims, walls };
}

/** A countersink's cone piece: its MOUTH rim (the far rim is the bore's mouth, drawn by the bore) and two silhouette lines
 *  from radius R at the mouth to r at `reach`, along the same generators a cylinder's walls use (r̂ scaled to each end). */
function coneLines(h: Hole, P: ToWorld, toward: readonly number[], clean: boolean): { rims: Line[]; walls: Line[] } {
  const rims: Line[] = [];
  const walls: Line[] = [];
  const { C, A, r, edgeOn } = frameLines(h, P, toward);
  if (edgeOn && r) {
    rims.push({ A: [C[0] - r[0]!, C[1] - r[1]!, C[2] - r[2]!], E: [C[0] + r[0]!, C[1] + r[1]!, C[2] + r[2]!], row: h.row });
  } else {
    const ring = holeRing(h, 0, DRAWING_HOLE_SEGMENTS).map(P);
    for (let i = 0; i < ring.length; i += 1) rims.push({ A: ring[i]!, E: ring[(i + 1) % ring.length]!, row: h.row });
  }
  if (r && !clean) {
    const k = h.tip! / h.radius;
    for (const s of [1, -1]) {
      walls.push({
        A: [C[0] + s * r[0]!, C[1] + s * r[1]!, C[2] + s * r[2]!],
        E: [C[0] + A[0]! + s * k * r[0]!, C[1] + A[1]! + s * k * r[1]!, C[2] + A[2]! + s * k * r[2]!],
        row: h.row,
      });
    }
  }
  return { rims, walls };
}

/** A pointed hole's cone piece (pointed bottoms spec §7): no rim (its base is the bore's far rim, drawn by the bore; its apex
 *  is a point), and the two silhouette generators from radius r at the base to the apex — hidden in the elevations, left out
 *  under visibleOnly (`clean`) as a clean hole's walls are. */
function pointLines(h: Hole, P: ToWorld, toward: readonly number[], clean: boolean): Line[] {
  const { C, A, r } = frameLines(h, P, toward);
  if (!r || clean) return [];
  const apex: Vec3 = [C[0] + A[0]!, C[1] + A[1]!, C[2] + A[2]!];
  return [1, -1].map((s) => ({ A: [C[0] + s * r[0]!, C[1] + s * r[1]!, C[2] + s * r[2]!] as Vec3, E: apex, row: h.row }));
}

/**
 * A TILTED point piece's two silhouette generators (fu 1079, tilted-point spec §5), hidden as `pointLines`' are: from the
 * base ring (centre c, radius r, square to the unit bit b̂) to the apex `h = depth` along it. The cone's outward normal on
 * the generator at radial ρ̂ is `ρ̂ + (r/h)·b̂`; it is a silhouette where that is square to the view `d`. With
 * `e = d − (d·b̂)b̂`, `k = |e|`, `w1 = e/k`, `w2 = b̂ × w1`: `cos θ = −(r/h)(b̂·d)/k`, the generators from `c + r(cos θ·w1 ±
 * sin θ·w2)`. None when the apex projects inside the base (|cos θ| > 1: looking nearly down the bit). Square to the bit
 * (b̂·d = 0) it is `c ± r·w2`, the straight path's. In world coordinates throughout: `P` is rigid.
 */
function tiltedPointLines(h: Hole, P: ToWorld, toward: readonly number[], clean: boolean): Line[] {
  if (clean) return [];
  const l = Math.hypot(h.bit[0], h.bit[1], h.bit[2]);
  const C = P(h.centre);
  const apex = P([0, 1, 2].map((i) => h.centre[i]! + (h.depth * h.bit[i]!) / l));
  const B: Vec3 = [apex[0] - C[0], apex[1] - C[1], apex[2] - C[2]];
  const bn = Math.hypot(B[0], B[1], B[2]);
  const b: Vec3 = [B[0] / bn, B[1] / bn, B[2] / bn];
  const db = dot(b, toward);
  const e = [0, 1, 2].map((i) => toward[i]! - db * b[i]!);
  const k = Math.hypot(e[0]!, e[1]!, e[2]!);
  const co = k <= 1e-12 ? Infinity : (-(h.radius / h.depth) * db) / k;
  if (!(Math.abs(co) <= 1)) return [];
  const w1: Vec3 = [e[0]! / k, e[1]! / k, e[2]! / k];
  const w2 = cross(b, w1);
  const si = Math.sqrt(1 - co * co);
  return [1, -1].map((s) => ({ A: [0, 1, 2].map((i) => C[i]! + h.radius * (co * w1[i]! + s * si * w2[i]!)) as Vec3, E: apex, row: h.row }));
}

/**
 * A REAMED bore's lines (fu 449, tapered sockets spec §4), square or tilted, in world coordinates (`P` is rigid): the mouth rim
 * and the far rim (a through bore's on the far face; a blind bottom square to the bit, hidden as ever under `clean`), each as its
 * ring's chords or, edge-on (ruling R2), the ONE segment between its extreme vertices; then the two silhouette generators
 * (`coneSilhouettes`), hidden as a clean hole's walls are. A bore ENTERING through its end cut (`cut`, fu 1099 (e)): its mouth
 * is the ring slid along each generator onto the cut plane (`slideToCut`), edge-on the ONE segment between its extreme vertices
 * along the cut plane's in-plane line square to the view; each silhouette runs from where its generator meets that plane.
 * Nothing is drawn in the waste (inv 16). Without `cut`, as before.
 */
function taperedLines(board: Board, h: Hole, P: ToWorld, toward: readonly number[], clean: boolean, cut: CutEntry | null = null): { rims: Line[]; walls: Line[] } {
  const rims: Line[] = [];
  const walls: Line[] = [];
  const a = DIMENSION_ORDER.indexOf(h.axis);
  const C = P(h.centre);
  const minus = (p: readonly number[], q: readonly number[]): Vec3 => [p[0]! - q[0]!, p[1]! - q[1]!, p[2]! - q[2]!];
  const unit = (p: readonly number[]): Vec3 => { const m = Math.hypot(p[0]!, p[1]!, p[2]!); return [p[0]! / m, p[1]! / m, p[2]! / m]; };
  const b = unit(minus(P([h.centre[0] + h.bit[0], h.centre[1] + h.bit[1], h.centre[2] + h.bit[2]]), C));
  const ax: V3 = [h.centre[0], h.centre[1], h.centre[2]]; ax[a] += h.dir;
  const N = minus(P(ax), C);                                  // the face normal, mouth toward the far face (unit: P is rigid)
  const onCut = (p: readonly number[]): readonly number[] => (cut ? slideToCut(cut, h, p) : p);
  const cutNormal = (): Vec3 => { const q: V3 = [h.centre[0] + cut!.n[0], h.centre[1] + cut!.n[1], h.centre[2] + cut!.n[2]]; return minus(P(q), C); };
  const rings: { ring: Vec3[]; normal: Vec3 }[] = [{ ring: holeRing(h, 0, DRAWING_HOLE_SEGMENTS).map((p) => P(onCut(p))), normal: cut ? cutNormal() : N }];
  if (h.through) rings.push({ ring: holeRing(h, h.reach, DRAWING_HOLE_SEGMENTS).map(P), normal: N });
  else if (!clean) rings.push({ ring: holeBottom(h, DRAWING_HOLE_SEGMENTS).map(P), normal: b });
  for (const { ring, normal } of rings) {
    const s = cross(normal, toward);
    if (Math.abs(dot(normal, toward)) <= 1e-9 && Math.hypot(s[0], s[1], s[2]) > 0) {
      let lo = ring[0]!, hi = ring[0]!;
      for (const p of ring) { if (dot(p, s) < dot(lo, s)) lo = p; if (dot(p, s) > dot(hi, s)) hi = p; }
      rims.push({ A: lo, E: hi, row: h.row });
      continue;
    }
    for (let i = 0; i < ring.length; i += 1) rims.push({ A: ring[i]!, E: ring[(i + 1) % ring.length]!, row: h.row });
  }
  if (clean) return { rims, walls };
  // The silhouettes in the part's own frame (`coneSilhouettes`, THE one home), the view carried back through the rigid map.
  const o = fromWorld(board, [0, 0, 0]);
  const t = fromWorld(board, [toward[0]!, toward[1]!, toward[2]!]);
  for (const [p, q] of coneSilhouettes(h, [t.length - o.length, t.width - o.width, t.thickness - o.thickness])) walls.push({ A: P(onCut(p)), E: P(q), row: h.row });
  return { rims, walls };
}

/** A square piece's world frame from mapped points only: centre C, axis A (mouth to far rim), the silhouette radial r (length
 *  `radius`; null when the view looks down the axis) and whether the rim's plane is edge-on to the view. */
function frameLines(h: Hole, P: ToWorld, toward: readonly number[]): { C: Vec3; A: number[]; r: number[] | null; edgeOn: boolean } {
  const a = DIMENSION_ORDER.indexOf(h.axis);
  const [u, v] = [0, 1, 2].filter((i) => i !== a) as [number, number];
  const at = (du: number, dv: number, t: number): Vec3 => {
    const p: V3 = [h.centre[0], h.centre[1], h.centre[2]];
    p[u] += du; p[v] += dv; p[a] += h.dir * t;
    return P(p);
  };
  const C = at(0, 0, 0);
  const U = at(h.radius, 0, 0).map((x, i) => x - C[i]!);
  const V = at(0, h.radius, 0).map((x, i) => x - C[i]!);
  const A = at(0, 0, h.depth).map((x, i) => x - C[i]!);
  const tu = dot(U, toward);
  const tv = dot(V, toward);
  const n = Math.hypot(tu, tv);
  // Looking down the axis: the rim covers the wall, no silhouettes.
  const r = n <= 1e-9 * h.radius ? null : [0, 1, 2].map((i) => (tv * U[i]! - tu * V[i]!) / n);
  const edgeOn = Math.abs(dot(A, toward)) <= 1e-9 * Math.hypot(A[0]!, A[1]!, A[2]!);
  return { C, A, r, edgeOn };
}

/**
 * A tilted bore's lines (angled holes spec §8), from mapped points only as the square path's: the mouth and the exit
 * (through) are ellipses on face-parallel planes, `holeRing` at axial 0 and `reach`; a blind bottom is the disc square to
 * the bit, `holeBottom`. The edge-on single-segment rule reads each RIM PLANE's normal — the face axis for a mouth and a
 * through exit, the unit bit b̂ for a blind bottom — never the bit for a face-parallel rim. Edge-on, the rim (centre c,
 * world half-axes P0 = ring vertex θ 0 − c and Q0 = vertex θ π/2 − c) projects to its extent along s, the in-plane line
 * square to the view: the two rim points `c ± (P0·s P0 + Q0·s Q0) / hypot(P0·s, Q0·s)`. The silhouettes are the general
 * cylinder's: the generators at `±r·(b̂ × toward)/|b̂ × toward|` off the bit's line (none looking down the bit), each run
 * from the mouth plane to the far rim's plane — slid along the bit onto a face plane, square to the bit already on a
 * bottom disc. A tilted bore ENTERING through its end miter (`cut`, dowelled miters spec §5): its mouth is the ring slid
 * along the bit onto the cut plane (`cutMouthLines`, as a square entering bore's), and each silhouette runs from where it
 * meets that plane — slid along the bit onto it, the plane through the slid mouth's centre with the slid ring's own normal,
 * all from mapped points — to the bottom. Nothing is drawn in the waste (inv 16). Without `cut`, as before.
 */
function tiltedLines(h: Hole, P: ToWorld, toward: readonly number[], clean: boolean, cut: CutEntry | null = null): { rims: Line[]; walls: Line[] } {
  const rims: Line[] = [];
  const walls: Line[] = [];
  const a = DIMENSION_ORDER.indexOf(h.axis);
  const local = (t: number, scale: number): V3 => [h.centre[0] + t * scale * h.bit[0], h.centre[1] + t * scale * h.bit[1], h.centre[2] + t * scale * h.bit[2]];
  const C = P(h.centre);
  const minus = (p: readonly number[], q: readonly number[]): Vec3 => [p[0]! - q[0]!, p[1]! - q[1]!, p[2]! - q[2]!];
  const unit = (p: readonly number[]): Vec3 => { const m = Math.hypot(p[0]!, p[1]!, p[2]!); return [p[0]! / m, p[1]! / m, p[2]! / m]; };
  const B = minus(P(local(1, 1)), C);                       // the bit in world: axial component ±1 along the face normal
  const bHat = unit(B);
  const axisLocal: V3 = [h.centre[0], h.centre[1], h.centre[2]]; axisLocal[a] += h.dir;
  const N = minus(P(axisLocal), C);                         // the face normal, entry toward the far face (unit)
  const far = minus(P(local(h.reach, 1)), C);               // mouth centre → far rim's centre, `reach` along the bit
  const rimsOf: { ring: Vec3[]; centre: Vec3; normal: Vec3 }[] = cut ? [] : [
    { ring: holeRing(h, 0, DRAWING_HOLE_SEGMENTS).map(P), centre: C, normal: N },
  ];
  if (cut) rims.push(...cutMouthLines(h, cut, P, toward));
  const farCentre: Vec3 = [C[0] + far[0], C[1] + far[1], C[2] + far[2]];
  if (h.through) rimsOf.push({ ring: holeRing(h, h.reach, DRAWING_HOLE_SEGMENTS).map(P), centre: farCentre, normal: N });
  else if (!clean) rimsOf.push({ ring: holeBottom(h, DRAWING_HOLE_SEGMENTS).map(P), centre: farCentre, normal: bHat });   // visibleOnly: a clean blind bottom is always hidden
  for (const { ring, centre, normal } of rimsOf) {
    const s = cross(normal, toward);
    const sn = Math.hypot(s[0], s[1], s[2]);
    if (Math.abs(dot(normal, toward)) <= 1e-9 && sn > 0) {
      // Edge-on (ruling R2): ONE segment between the rim's two extremes along s.
      const P0 = minus(ring[0]!, centre);
      const Q0 = minus(ring[DRAWING_HOLE_SEGMENTS / 4]!, centre);
      const ps = dot(P0, s) / sn; const qs = dot(Q0, s) / sn;
      const m = Math.hypot(ps, qs);
      const e = [0, 1, 2].map((i) => (ps * P0[i]! + qs * Q0[i]!) / m);
      rims.push({ A: [centre[0] - e[0]!, centre[1] - e[1]!, centre[2] - e[2]!], E: [centre[0] + e[0]!, centre[1] + e[1]!, centre[2] + e[2]!], row: h.row });
      continue;
    }
    for (let i = 0; i < ring.length; i += 1) rims.push({ A: ring[i]!, E: ring[(i + 1) % ring.length]!, row: h.row });
  }
  const g = cross(bHat, toward);
  const gn = Math.hypot(g[0], g[1], g[2]);
  if (gn > 1e-9 && !clean) {   // looking down the bit: the rims cover the wall; visibleOnly: a clean hole's wall is hidden
    const bn = dot(B, N);                                   // ±… exactly the bit's axial component, through the map
    // An entering bore's start plane (`cut`): through the slid mouth centre E, normal M from two slid ring points.
    const E = cut ? P(slideToCut(cut, h, h.centre)) : null;
    const M = cut ? (() => {
      const ring = holeRing(h, 0, DRAWING_HOLE_SEGMENTS);
      return cross(minus(P(slideToCut(cut, h, ring[0]!)), E!), minus(P(slideToCut(cut, h, ring[DRAWING_HOLE_SEGMENTS / 4]!)), E!));
    })() : null;
    for (const sg of [1, -1]) {
      const w = [0, 1, 2].map((i) => (sg * h.radius * g[i]!) / gn);
      // Slid along the bit onto the entry plane (and onto a through exit's): λ with (w + λB)·N = 0; an entering bore's
      // onto the cut plane: λ with (C + w + λB − E)·M = 0.
      const lam = M ? -dot(minus([C[0] + w[0]!, C[1] + w[1]!, C[2] + w[2]!], E!), M) / dot(B, M) : -dot(w, N) / bn;
      const p0: Vec3 = [C[0] + w[0]! + lam * B[0], C[1] + w[1]! + lam * B[1], C[2] + w[2]! + lam * B[2]];
      const k = h.through ? lam : 0;                        // a blind bottom is square to the bit: w is already in it
      const p1: Vec3 = [farCentre[0] + w[0]! + k * B[0], farCentre[1] + w[1]! + k * B[1], farCentre[2] + w[2]! + k * B[2]];
      walls.push({ A: p0, E: p1, row: h.row });
    }
  }
  return { rims, walls };
}



/**
 * One part's mortise lines for a view looking along `toward` (apron tenons spec §5.2, beside `holeDrawingSegments`), in
 * world space, no explode offset, each with its mortise's id: per mortise its MOUTH outline (the four edges on the entry
 * face), then its four WALL edges (mouth corner to bottom corner) and its BOTTOM outline (a THROUGH mortise's: its EXIT outline, which `visibleOnly` also draws). Built only from `toWorld` of the
 * shape's board-local corners (inv 44). drawView decides what is hidden — the occluders are the mortise-free bodies, so
 * the walls and bottom of a clean mortise are always hidden and the mouth is visible where the face is. An outline whose
 * plane is edge-on to the view is the ONE segment it projects to (ruling R2), between its extremes along the in-plane line
 * square to the view. `visibleOnly` (fu 344): a CLEAN mortise (`mortiseInStock`, judged with `bandTypes`) draws its mouth only (a through mortise: its mouth and its exit).
 * A FAULTED one draws every line clipped to the stock (`mortiseLines`: no line in air, inv 16), edges as they are.
 */
export function mortiseDrawingSegments(b: Board, toward: readonly number[], visibleOnly = false, bandTypes?: readonly BandType[]): { A: Vec3; E: Vec3; id: string }[] {
  const shapes = partGeometry(b).mortises;
  if (shapes.length === 0) return [];
  const P = (p: readonly number[]): Vec3 => toWorld(b, { length: p[0]!, width: p[1]!, thickness: p[2]! });
  const all: { A: Vec3; E: Vec3; id: string }[] = [];
  // A mouth's outline; in a groove (fu 759) without the edges whose wall goes on from the groove's (`flushEdge`), its lines edge by edge.
  const mouthLines = (m: MortiseShape, ring: readonly V3[]): [Vec3, Vec3][] => (m.groove
    ? ring.map((p, i) => [p, ring[(i + 1) % ring.length]!] as const).filter(([A, E]) => !flushEdge(m, A, E)).map(([A, E]) => [P(A), P(E)] as [Vec3, Vec3])
    : outline(ring.map(P), toward));
  for (const m of shapes) {
    // Each mortise's lines, then drawn once on the sheet when its mouth is seen edge-on (fu 723).
    const out: { A: Vec3; E: Vec3; id: string }[] = [];
    // A mortise a pin crosses (fu 1122 D6) needs no cut here: `withCrossings` attaches a crossing only when every loop vertex
    // lies strictly inside its cheek's rectangle (within the flat run), and every line drawn below lies on a cheek's boundary or
    // off the cheeks, so none can enter the pin's bore (pin crossings drawn spec, Amended at build).
    const flush = () => all.push(...(edgeOn(m.mouth.map(P), toward) ? onceOnSheet(out, toward) : out));
    const clean = mortiseInStock(b, m.id, bandTypes);
    const push = (segs: [V3, V3][]) => out.push(...segs.map(([A, E]) => ({ A: P(A), E: P(E), id: m.id })));
    if (!clean) {
      // A faulted mortise (inv 16): every line clipped to the stock (`mortiseLines`), none in air; nothing hidden by default.
      const l = mortiseLines(b, m, false);
      push(l.mouth);
      push(l.step);   // a stepped mortise's step outline (haunched tenons spec §7.2); a step-free one's is empty
      push(l.walls);
      push(l.bottom);
      push(l.exit);   // a through mortise's exit outline (its bottom list is empty); a blind one's is empty
      flush();
      continue;
    }
    if (m.round) {
      // A clean ROUND-ENDED mortise (fu 898, C11): its stadium at the drawings' chord count, mouth and bottom (or exit) as outlines,
      // and, as a bore draws its two tangent lines, the SILHOUETTE generators: ring vertex i, from mouth to bottom, where the two
      // wall facets meeting there face opposite ways to the view, or where a run of facets square to the view begins (a straight
      // wall seen edge-on is the outline's side). Down the axis every facet is square to the view, with no run to enter: none. A
      // silhouette is not a facet edge (inv 16).
      const r = stadiumRings(m.mouth, m.bottom, DRAWING_HOLE_SEGMENTS / 2);
      const mouth = r.mouth.map(P), bottom = r.bottom.map(P);
      out.push(...mouthLines(m, r.mouth).map(([A, E]) => ({ A, E, id: m.id })));
      if (visibleOnly) {
        if (m.through) out.push(...outline(bottom, toward).map(([A, E]) => ({ A, E, id: m.id })));
        flush();
      continue;
      }
      const n = mouth.length;
      const minus = (p: readonly number[], q: readonly number[]): Vec3 => [p[0]! - q[0]!, p[1]! - q[1]!, p[2]! - q[2]!];
      const axis = minus(bottom[0]!, mouth[0]!);
      const facing = (i: number) => {
        const a = mouth[i]!, b = mouth[(i + 1) % n]!;
        const d = dot(cross(minus(b, a), axis), toward);
        return Math.abs(d) <= 1e-9 * Math.hypot(...minus(b, a)) * Math.hypot(...axis) ? 0 : Math.sign(d);
      };
      const f = mouth.map((_, i) => facing(i));
      for (let i = 0; i < n; i += 1) {
        const before = f[(i + n - 1) % n]!, after = f[i]!;
        // Opposite ways: a silhouette. Entering a run of facets square to the view (a straight wall seen edge-on, along `long`): that
        // run IS the outline's side, drawn once, at its first vertex (its last projects onto the same line).
        if ((before !== 0 && after !== 0 && before !== after) || (before !== 0 && after === 0)) out.push({ A: mouth[i]!, E: bottom[i]!, id: m.id });
      }
      out.push(...outline(bottom, toward).map(([A, E]) => ({ A, E, id: m.id })));
      flush();
      continue;
    }
    // A FLARED through mortise looked straight into from its wide side (flared mortises spec M5): the exit's outline, and inside it the entry's
    // two short edges, seen through the opening and so drawn on the exit's plane; every other line runs under the outline's long sides.
    if (m.flared && m.through) {
      const sum = (q: readonly V3[], k: number) => q.reduce((s, p) => s + P(p)[k]!, 0);
      const axis = [0, 1, 2].map((k) => (sum(m.bottom, k) - sum(m.mouth, k)) / 4) as Vec3;
      if (dot(axis, toward) >= (1 - 1e-9) * Math.hypot(...axis) * Math.hypot(...toward)) {
        const lift = (p: V3): Vec3 => P(p).map((x, k) => x + axis[k]!) as Vec3;
        out.push(...outline(m.bottom.map(P), toward).map(([A, E]) => ({ A, E, id: m.id })));
        for (const [i, j] of [[1, 2], [3, 0]] as const) out.push({ A: lift(m.mouth[i]), E: lift(m.mouth[j]), id: m.id });
        flush();
        continue;
      }
    }
    // A stepped mortise's mouth is its whole opening (`mouthRing`: main and step as one outline, the shared edge not drawn).
    out.push(...mouthLines(m, mouthRing(m)).map(([A, E]) => ({ A, E, id: m.id })));
    // A clean THROUGH mortise's exit is a drawn mouth too (through-tenons spec §7.2): seen from the far face it is visible.
    if (visibleOnly) {
      if (m.through) out.push(...outline(m.bottom.map(P), toward).map(([A, E]) => ({ A, E, id: m.id })));
      flush();
      continue;
    }
    if (m.haunch) {
      // A clean stepped mortise (haunched tenons spec §7.2): its creases (`mortiseLines`' walls: none down the flat L-shaped
      // side walls), the main's floor or exit, and the step's floor, each outline as one segment when edge-on.
      const l = mortiseLines(b, m, true);
      out.push(...l.walls.map(([A, E]) => ({ A: P(A), E: P(E), id: m.id })));
      out.push(...outline(m.bottom.map(P), toward).map(([A, E]) => ({ A, E, id: m.id })));
      out.push(...outline(m.haunch.bottom.map(P), toward).map(([A, E]) => ({ A, E, id: m.id })));
      flush();
      continue;
    }
    const bottom = m.bottom.map(P);
    for (let i = 0; i < 4; i += 1) out.push({ A: P(m.mouth[i]!), E: bottom[i]!, id: m.id });
    out.push(...outline(bottom, toward).map(([A, E]) => ({ A, E, id: m.id })));
    flush();
  }
  return all;
}

/**
 * One part's miter slot lines for a view looking along `toward` (splined miters spec §5, beside `mortiseDrawingSegments`), in
 * world space, no explode offset, each with its slot's id: per slot its MOUTH outline (the four edges on the miter face), then
 * its four WALL edges and its FLOOR outline. Built only from `toWorld` of the prism's board-local corners (inv 44). drawView
 * decides what is hidden: the occluders are the slot-free bodies, so a clean slot's walls and floor are always hidden and the
 * mouth is visible where the face is. An outline edge-on to the view is the ONE segment it projects to (ruling R2).
 * `visibleOnly` (fu 344): a CLEAN slot (`miterSlotInStock`, judged with `bandTypes`) draws its mouth only. A FAULTED one draws
 * every line clipped to the stock (`miterSlotLines`: no line in air, inv 16), edges as they are. A slot-free part: `[]`.
 * A BISCUIT slot (biscuits spec §5) draws its mouth and then, unless `visibleOnly`, its two DRAWN arcs (`miterSlotLines`' walls;
 * an arc whose plane is edge-on to the view is the ONE segment it projects to, `arcOutline`, ruling R2's rule for an outline):
 * no box wall or floor. A faulted one takes the clipped path above, whose lines are already the lens's, edges as they are.
 */
export function miterSlotDrawingSegments(b: Board, toward: readonly number[], visibleOnly = false, bandTypes?: readonly BandType[]): { A: Vec3; E: Vec3; id: string }[] {
  if (!hasMiterSlots(b)) return [];
  const P = (p: readonly number[]): Vec3 => toWorld(b, { length: p[0]!, width: p[1]!, thickness: p[2]! });
  const out: { A: Vec3; E: Vec3; id: string }[] = [];
  for (const s of miterSlotsOf(b)) {
    const prism = slotPrism(b, s);
    if (!prism) continue;   // no usable miter: no face, nothing drawn
    const push = (segs: [V3, V3][]) => out.push(...segs.map(([A, E]) => ({ A: P(A), E: P(E), id: s.id })));
    if (isThroughSlot(s)) {
      // A THROUGH slot opens into a rectangular cut and exits on the width faces (through splines spec §4a, C11): always the
      // lines minus the cut regions, or its outline in a shaped edge (`slotDrawing`, fu 790), never the raw prism. Visible-only keeps
      // the mouth and the `exits` (the edges where it comes out of the part), which no-hidden-line views would otherwise lose.
      const clean = miterSlotInStock(b, s, bandTypes);
      const l = slotDrawing(b, s, clean, stockChecks(b).regions);
      push(l.mouth);
      push(visibleOnly ? l.exits : [...l.walls, ...l.floor]);
      // Its outline on a rabbet's faces (fu 791): with no hidden lines, only on a face turned to the viewer.
      const O = P([0, 0, 0]);
      const seen = (n: V3) => dot(P(n).map((x, i) => x - O[i]!), toward) > 1e-9;
      push(l.openings.filter((g) => !visibleOnly || seen(g.n)).map((g) => g.seg));
      continue;
    }
    if (!miterSlotInStock(b, s, bandTypes)) {
      const l = miterSlotLines(b, s, false);
      push(l.mouth);
      push(l.walls);
      push(l.floor);
      continue;
    }
    out.push(...outline(prism.mouth.map(P), toward).map(([A, E]) => ({ A, E, id: s.id })));
    if (visibleOnly) continue;
    // A clean BISCUIT slot (biscuits spec §5): after its mouth, its two DRAWN arcs (`miterSlotLines`' walls, `arcOutline`'s
    // edge-on rule), never the box's walls and floor. Every other slot's segments are byte for byte as before.
    if (isBiscuitSlot(s)) {
      const lens = biscuitLens(b, s, 'drawn')!;
      for (const arc of [lens.near, lens.far]) out.push(...arcOutline(arc.map(P), toward).map(([A, E]) => ({ A, E, id: s.id })));
      continue;
    }
    const floor = prism.floor.map(P);
    for (let i = 0; i < 4; i += 1) out.push({ A: P(prism.mouth[i]!), E: floor[i]!, id: s.id });
    out.push(...outline(floor, toward).map(([A, E]) => ({ A, E, id: s.id })));
  }
  return out;
}

/**
 * One part's FACE biscuit slot lines for a view looking along `toward` (butt biscuits spec §5, beside `miterSlotDrawingSegments`),
 * in world space, no explode offset, each with its slot's id: per slot its MOUTH outline on the face (four edges) and then, unless
 * `visibleOnly`, its two DRAWN arcs (`arcOutline`: an arc edge-on to the view is the ONE segment it projects to), never a box wall
 * or floor line. A FAULTED slot draws `faceSlotLines` (each line clipped to the stock, inv 16). Built only from `toWorld` of
 * board-local points (inv 44). A part with no face slot: `[]`, so a face-slot-free drawing is byte for byte as before.
 */
export function biscuitSlotDrawingSegments(b: Board, toward: readonly number[], visibleOnly = false, bandTypes?: readonly BandType[]): { A: Vec3; E: Vec3; id: string }[] {
  if (!hasBiscuitSlots(b)) return [];
  const P = (p: readonly number[]): Vec3 => toWorld(b, { length: p[0]!, width: p[1]!, thickness: p[2]! });
  const out: { A: Vec3; E: Vec3; id: string }[] = [];
  for (const s of biscuitSlotsOf(b)) {
    if (!biscuitSlotInStock(b, s, bandTypes)) {
      const l = faceSlotLines(b, s, false);
      for (const [A, E] of [...l.mouth, ...l.walls, ...l.floor]) out.push({ A: P(A), E: P(E), id: s.id });
      continue;
    }
    out.push(...outline(faceSlotPrism(b, s).mouth.map(P), toward).map(([A, E]) => ({ A, E, id: s.id })));
    if (visibleOnly) continue;
    const lens = faceBiscuitLens(b, s, 'drawn');
    for (const arc of [lens.near, lens.far]) out.push(...arcOutline(arc.map(P), toward).map(([A, E]) => ({ A, E, id: s.id })));
  }
  return out;
}

/**
 * One part's miter KEY kerf lines for a view looking along `toward` (keyed miters spec §5, beside `miterSlotDrawingSegments`), in
 * world space, no explode offset, each with its kerf's id: the nine prism segments, or an eased kerf's (`kerfLineSet`; inv 44: only `toWorld` of
 * board-local points). drawView decides what is hidden: the occluders are the kerf-free bodies. `visibleOnly` (no hidden lines):
 * a CLEAN kerf draws the edges lying ON the outside face (they show; TS's C11 for through slots), a FAULTED one every line clipped
 * to the stock. A key-free part: `[]` (drawingIdentity).
 */
export function miterKeyDrawingSegments(b: Board, visibleOnly = false, bandTypes?: readonly BandType[]): { A: Vec3; E: Vec3; id: string }[] {
  if (!hasMiterKeys(b)) return [];
  const P = (p: readonly number[]): Vec3 => toWorld(b, { length: p[0]!, width: p[1]!, thickness: p[2]! });
  const out: { A: Vec3; E: Vec3; id: string }[] = [];
  for (const k of miterKeysOf(b)) {
    const clean = miterKeyInStock(b, k, bandTypes);
    for (const l of kerfLineSet(b, k, clean)) {
      if (visibleOnly && clean && !l.outside) continue;
      out.push({ A: P(l.seg[0]), E: P(l.seg[1]), id: k.id });
    }
  }
  return out;
}

/** A planar ARC polyline's sides, chord end to chord end (a biscuit lens's near or far polygon, its chord left to the mouth), or —
 *  its plane edge-on to the view — the ONE segment between its extremes along the in-plane direction square to the view (ruling
 *  R2's rule, as `outline`'s: no sides folded back along one line). The plane's normal is the chord's cross the middle vertex's. */
function arcOutline(q: Vec3[], toward: readonly number[]): [Vec3, Vec3][] {
  const a = q[0]!, m = q[q.length >> 1]!, z = q[q.length - 1]!;
  const n = cross([z[0] - a[0], z[1] - a[1], z[2] - a[2]], [m[0] - a[0], m[1] - a[1], m[2] - a[2]]);
  const nn = Math.hypot(n[0], n[1], n[2]);
  const s = cross(n, toward);
  const sn = Math.hypot(s[0], s[1], s[2]);
  if (nn > 0 && Math.abs(dot(n, toward)) <= 1e-9 * nn && sn > 0) {
    const along = q.map((p) => dot(p, s) / sn);
    const lo = along.indexOf(Math.min(...along));
    const hi = along.indexOf(Math.max(...along));
    return [[q[lo]!, q[hi]!]];
  }
  return q.slice(0, -1).map((p, i) => [p, q[i + 1]!] as [Vec3, Vec3]);
}

/** A planar quadrilateral's edges, or — its plane edge-on to the view — the ONE segment between its extremes along the
 *  in-plane direction square to the view (ruling R2: no edges folded back along one line). */
/** A planar quad (a mortise's mouth) seen edge-on: its normal square to the view (`outline()`'s test). */
function edgeOn(q: Vec3[], toward: readonly number[]): boolean {
  const n = cross([q[1]![0] - q[0]![0], q[1]![1] - q[0]![1], q[1]![2] - q[0]![2]], [q[3]![0] - q[0]![0], q[3]![1] - q[0]![1], q[3]![2] - q[0]![2]]);
  return Math.abs(dot(n, toward)) <= 1e-9 * Math.hypot(n[0], n[1], n[2]);
}

/**
 * One mortise's lines drawn ONCE on the sheet (fu 723), for a mortise seen edge-on, where its wall edges come in coincident
 * pairs and a faulted one's clipped outlines overlap: segments collinear in projection whose runs overlap merge into one, its
 * ends the run's extreme points (`outline()`'s rule for a quad), and of pieces that coincide END TO END the NEARER to the viewer
 * is kept whole, so a visible line is never replaced by a hidden one behind it. A segment seen end-on (a point) is left as is.
 */
function onceOnSheet<T extends { A: Vec3; E: Vec3 }>(segs: readonly T[], toward: readonly number[]): T[] {
  const tn = Math.hypot(toward[0]!, toward[1]!, toward[2]!);
  const t = [toward[0]! / tn, toward[1]! / tn, toward[2]! / tn];
  const flat = (p: Vec3): Vec3 => { const d = dot(p, t); return [p[0] - d * t[0]!, p[1] - d * t[1]!, p[2] - d * t[2]!]; };
  const EPS = 1e-9;
  const out: T[] = [];
  const merged = new Set<number>();
  for (let i = 0; i < segs.length; i += 1) {
    if (merged.has(i)) continue;
    let cur = segs[i]!;
    const a = flat(cur.A), e = flat(cur.E);
    const u: Vec3 = [e[0] - a[0], e[1] - a[1], e[2] - a[2]];
    const len = Math.hypot(...u);
    if (len <= EPS) { out.push(cur); continue; }
    const dir: Vec3 = [u[0] / len, u[1] / len, u[2] / len];
    const along = (p: Vec3) => { const f = flat(p); return dot([f[0] - a[0], f[1] - a[1], f[2] - a[2]], dir); };
    const off = (p: Vec3) => { const f = flat(p); const w: Vec3 = [f[0] - a[0], f[1] - a[1], f[2] - a[2]]; const d = dot(w, dir); return Math.hypot(w[0] - d * dir[0], w[1] - d * dir[1], w[2] - d * dir[2]); };
    let lo = Math.min(along(cur.A), along(cur.E)), hi = Math.max(along(cur.A), along(cur.E));
    for (let j = i + 1; j < segs.length; j += 1) {
      if (merged.has(j)) continue;
      const o = segs[j]!;
      if (off(o.A) > EPS || off(o.E) > EPS) continue;
      const olo = Math.min(along(o.A), along(o.E)), ohi = Math.max(along(o.A), along(o.E));
      if (Math.min(hi, ohi) - Math.max(lo, olo) <= EPS) continue;
      merged.add(j);
      if (Math.abs(olo - lo) <= EPS && Math.abs(ohi - hi) <= EPS) {
        // End to end: the nearer whole (toward points from the model TO the viewer).
        if (dot(o.A, t) + dot(o.E, t) > dot(cur.A, t) + dot(cur.E, t)) cur = o;
        continue;
      }
      // A partial overlap: one segment over the union, between its extreme points.
      const pts = [cur.A, cur.E, o.A, o.E];
      const at = pts.map(along);
      const nlo = pts[at.indexOf(Math.min(...at))]!, nhi = pts[at.indexOf(Math.max(...at))]!;
      cur = { ...cur, A: nlo, E: nhi };
      lo = Math.min(lo, olo); hi = Math.max(hi, ohi);
    }
    out.push(cur);
  }
  return out;
}

function outline(q: Vec3[], toward: readonly number[]): [Vec3, Vec3][] {
  const e1 = [q[1]![0] - q[0]![0], q[1]![1] - q[0]![1], q[1]![2] - q[0]![2]];
  const e3 = [q[3]![0] - q[0]![0], q[3]![1] - q[0]![1], q[3]![2] - q[0]![2]];
  const n = cross(e1, e3);
  const nn = Math.hypot(n[0], n[1], n[2]);
  const s = cross(n, toward);
  const sn = Math.hypot(s[0], s[1], s[2]);
  if (Math.abs(dot(n, toward)) <= 1e-9 * nn && sn > 0) {
    const along = q.map((p) => dot(p, s) / sn);
    const lo = along.indexOf(Math.min(...along));
    const hi = along.indexOf(Math.max(...along));
    return [[q[lo]!, q[hi]!]];
  }
  return q.map((p, i) => [p, q[(i + 1) % q.length]!] as [Vec3, Vec3]);
}
