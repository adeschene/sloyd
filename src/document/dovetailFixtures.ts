// TEST-ONLY. The world partition of a dovetailed corner (dovetails spec §10): the two parts' wood inside the corner square is
// exactly the square, and no tail-part body shares volume with a pin-part body. Lifted from `dovetailGeometry.test.ts`'s
// hand-built corner check (left there unedited: no existing test is edited), for the planner's tests (`dovetailPlan.test.ts`),
// which read the square off the INPUT fixture's outside faces (inv 23: never a value the planner produced). Never import a
// test module instead.
import { expect } from 'vitest';
import type { Board, Dimension, Dovetail } from './types';
import type { V3 } from './angleCuts';
import { bodyVolume, clipConvex, partGeometry, type BodyFace } from './bodies';
import { axisFrame, boardExtents, DIMENSION_ORDER, endFacing } from './geometry';
import { fromWorld, toWorld } from './snapPoints';
import { dovetailJLips, dovetailSpan, withDovetails } from './dovetailModel';
import { worldBodies } from './drawing';
import { builtDovetails, dovetailLayout, dovetailZone, jointLineOf } from './dovetails';

export type Vec = [number, number, number];
export interface WorldBox { min: Vec; max: Vec }

/** A part's bodies as world faces (true outward world normals: the turn table's per-axis sign; no lean here). */
function worldFaces(b: Board): BodyFace[][] {
  const frame = axisFrame(b);
  const W = (v: readonly number[]): V3 => toWorld(b, { length: v[0]!, width: v[1]!, thickness: v[2]! }) as V3;
  const dir = (n: readonly number[]): V3 => [0, 1, 2].map((i) => n[DIMENSION_ORDER.indexOf(frame[i]!.dim)]! * (frame[i]!.reversed ? -1 : 1)) as V3;
  return partGeometry(b).bodies.map((body) => body.faces.map((f) => ({ n: dir(f.n), verts: f.verts.map(W) })));
}
/** `worldBodies`' inside half-spaces of each body (a box's six when it took the box path). */
function insidePlanes(b: Board): { n: V3; d: number }[][] {
  return worldBodies(b).map((wb) => {
    if (!wb.box) return wb.planes.map(({ m, c }) => ({ n: [...m] as V3, d: c }));
    const out: { n: V3; d: number }[] = [];
    for (let i = 0; i < 3; i += 1) {
      const n: V3 = [0, 0, 0]; n[i] = 1;
      const m: V3 = [0, 0, 0]; m[i] = -1;
      out.push({ n, d: -wb.box.min[i]! }, { n: m, d: wb.box.max[i]! });
    }
    return out;
  });
}
const clipAll = (faces: BodyFace[], planes: readonly { n: V3; d: number }[]) => {
  let f = faces;
  for (const h of planes) { f = clipConvex(f, h); if (f.length === 0) break; }
  return f;
};
const vol = (faces: BodyFace[]) => (faces.length >= 4 ? bodyVolume({ box: null, faces }) : 0);
const boxPlanes = (box: WorldBox) => [0, 1, 2].flatMap((i) => {
  const n: V3 = [0, 0, 0]; n[i] = 1;
  const m: V3 = [0, 0, 0]; m[i] = -1;
  return [{ n, d: -box.min[i]! }, { n: m, d: box.max[i]! }];
});

/**
 * The partition (spec §10) of the corner `box` (world) between the WORLD parts `tails` and `pins`: their wood inside it is
 * exactly the box (1e-9 relative); the tail part's share is its tails, from the layout by hand (N tails of mean width
 * Te − X/s, X the pin part's thickness deep, through the tail part's thickness); no tail-part body shares volume with a
 * pin-part body (pairwise, < 1e-12). `Te` is the layout's over the tails entry's ONE J span (`dovetailSpan`: exactly `b[J]`,
 * `b[J] − 0`, on every part without J lips or plain margins, so every even caller reads what it read before; on an uneven
 * corner's taller tail part, the shared span, uneven corners Task 1).
 */
export function expectPartition(tails: Board, pins: Board, box: WorldBox) {
  expect(builtDovetails(tails).length).toBeGreaterThan(0);
  expect(builtDovetails(pins).length).toBeGreaterThan(0);
  const square = boxPlanes(box);
  const ext = [0, 1, 2].map((i) => box.max[i]! - box.min[i]!);
  const V = ext[0]! * ext[1]! * ext[2]!;
  const inT = worldFaces(tails).map((f) => clipAll(f, square)).filter((f) => vol(f) > 0);
  const inP = worldFaces(pins).map((f) => clipAll(f, square)).filter((f) => vol(f) > 0);
  const total = [...inT, ...inP].reduce((s, f) => s + vol(f), 0);
  expect(Math.abs(total - V) / V).toBeLessThanOrEqual(1e-9);
  // The tails entry of THIS corner: its depth is the pin part's thickness, less the lap on a half-blind corner (exact: the
  // builder writes `pins.thickness - lap`, and `pins.thickness - 0` is `pins.thickness`).
  // The entry at the box's end of the run (uneven corners Task 3: a side with an even corner at one end and an uneven one at
  // the other carries two tails entries of the same depth over different spans); on every even caller both read the same.
  const centre = [0, 1, 2].map((i) => (box.min[i]! + box.max[i]!) / 2);
  const at = localOf(tails, centre);
  const t = builtDovetails(tails).find((d) => d.role === 'tails' && d.depth === pins.thickness - (d.lap ?? 0)
    && (d.end === 'max' ? at[d.dim] > tails[d.dim] / 2 : at[d.dim] < tails[d.dim] / 2))!;
  const [j0, j1] = dovetailSpan(tails, t);
  const { Te } = dovetailLayout(j1 - j0, t.count, t.slope, t.pin);
  const expected = t.count * (Te - t.depth / t.slope) * t.depth * tails.thickness;
  const tVol = inT.reduce((s, f) => s + vol(f), 0);
  expect(Math.abs(tVol - expected) / V).toBeLessThanOrEqual(1e-9);
  const pinPlanes = insidePlanes(pins);
  let worst = 0;
  for (const f of inT) for (const h of pinPlanes) worst = Math.max(worst, vol(clipAll(f, h)));
  expect(worst).toBeLessThan(1e-12);
}

// ---- Through (uneven corners Task 1: lifted from `dovetailGeometry.test.ts`' `dovetail`, left there unedited) --------

/** A through corner: the two parts' dovetailed boards and the corner `box` (the intersection of their world boxes,
 *  `tT × tP × H`). */
export interface ThroughCorner { tails: Board; pins: Board; box: WorldBox }

/**
 * Dovetail one corner of two plain parts BY HAND (through): `tailDim`/`pinDim` the run dimensions. The corner square is the
 * intersection of the two world boxes; each part's `end` is the end of its run dimension the square lies at; the pins'
 * `outside` is the pin part's thickness face where the tail part's END face lies. Tails' depth = the pin part's thickness;
 * pins' depth = the tail part's thickness. Asserted off the INPUT parts (inv 23): the square is `tT × tP × H` and each part
 * runs out (its end face on the other's outside face).
 */
export function throughCorner(tail: Board, tailDim: Dovetail['dim'], pin: Board, pinDim: Dovetail['dim'], N: number, s: number, p: number): ThroughCorner {
  const box = meet(worldBoxOf(tail), worldBoxOf(pin));
  const ext = [0, 1, 2].map((i) => box.max[i]! - box.min[i]!);
  const H = tail[jointLineOf(tailDim)];
  expect(pin[jointLineOf(pinDim)]).toBe(H);
  expect(ext[0]! * ext[1]! * ext[2]!).toBeCloseTo(tail.thickness * pin.thickness * H, 12);
  const centre = [0, 1, 2].map((i) => (box.min[i]! + box.max[i]!) / 2);
  const endOf = (x: Board, dim: Dovetail['dim']): Dovetail['end'] => (localOf(x, centre)[dim] > x[dim] / 2 ? 'max' : 'min');
  const tEnd = endOf(tail, tailDim), pEnd = endOf(pin, pinDim);
  const faceAt = (b: Board, dim: Dovetail['dim'], end: Dovetail['end']) =>
    toWorld(b, { [dim]: end === 'max' ? b[dim] : 0, [jointLineOf(dim)]: H / 2, thickness: b.thickness / 2 } as Record<Dimension, number>);
  const onPin = localOf(pin, faceAt(tail, tailDim, tEnd)).thickness;
  const outside: 'min' | 'max' = near(onPin, 0) ? 'min' : 'max';
  expect(near(onPin, outside === 'min' ? 0 : pin.thickness)).toBe(true);
  const onTail = localOf(tail, faceAt(pin, pinDim, pEnd)).thickness;
  expect(near(onTail, 0) || near(onTail, tail.thickness)).toBe(true);
  const t: Dovetail = { id: `d${tEnd}`, dim: tailDim, end: tEnd, role: 'tails', count: N, slope: s, pin: p, depth: pin.thickness };
  const q: Dovetail = { id: `d${pEnd}`, dim: pinDim, end: pEnd, role: 'pins', count: N, slope: s, pin: p, depth: tail.thickness, outside };
  return { tails: withDovetails(tail, [...(tail.dovetails ?? []), t]), pins: withDovetails(pin, [...(pin.dovetails ?? []), q]), box };
}

// ---- Half-blind (half-blind dovetails spec §3, Task 1) ------------------------------------------------------------

const worldBoxOf = (b: Board): WorldBox => {
  const e = boardExtents(b);
  return { min: [...b.position] as Vec, max: [0, 1, 2].map((i) => b.position[i]! + e[i]!) as Vec };
};
const meet = (a: WorldBox, b: WorldBox): WorldBox => ({
  min: [0, 1, 2].map((i) => Math.max(a.min[i]!, b.min[i]!)) as Vec, max: [0, 1, 2].map((i) => Math.min(a.max[i]!, b.max[i]!)) as Vec,
});
const near = (x: number, y: number) => Math.abs(x - y) <= 1e-9;
const localOf = (b: Board, w: readonly number[]) => fromWorld(b, w) as Record<Dimension, number>;

/** A half-blind corner: the two parts' dovetailed boards, the corner `box` (the tail part's world box within the pin part:
 *  `tT × (tP − lap) × H`) and the lap `slab` (the pin part's box from its outside face to the lap plane, over the corner's J
 *  span and the tail part's thickness). */
export interface HalfBlindCorner { tails: Board; pins: Board; box: WorldBox; slab: WorldBox }

/**
 * Half-blind one corner of two plain parts BY HAND (the through builder's twin, `dovetailGeometry.test.ts`' `dovetail`, with a
 * `lap`): the parts come in run out to each other's outside faces (the through corner); the tail part is then shortened by
 * `lap` at its corner end, in WORLD terms (its other end's world face stays put, so a corner end at the world min moves the
 * min corner, inv 2), so its end face sits on the lap plane. Asserted off the INPUT parts (inv 23): the shortened end face
 * lies exactly `lap` inside the pin part's outside face, and the pin part's end face still lies on the tail part's outside
 * face. Tails: `depth = tP − lap`; pins: `depth = tT`, `outside` the face the tail part's end used to land on; both carry `lap`.
 */
export function halfBlindCorner(
  tail: Board, tailDim: Dovetail['dim'], pin: Board, pinDim: Dovetail['dim'], N: number, s: number, p: number, lap: number,
): HalfBlindCorner {
  const J = (dim: Dovetail['dim']) => (dim === 'length' ? 'width' : 'length');
  const full = meet(worldBoxOf(tail), worldBoxOf(pin));
  const H = tail[J(tailDim)];
  expect(pin[J(pinDim)]).toBe(H);
  const fe = [0, 1, 2].map((i) => full.max[i]! - full.min[i]!);
  expect(fe[0]! * fe[1]! * fe[2]!).toBeCloseTo(tail.thickness * pin.thickness * H, 12);
  const centre = [0, 1, 2].map((i) => (full.min[i]! + full.max[i]!) / 2);
  const endOf = (x: Board, dim: Dovetail['dim']): Dovetail['end'] => (localOf(x, centre)[dim] > x[dim] / 2 ? 'max' : 'min');
  const tEnd = endOf(tail, tailDim), pEnd = endOf(pin, pinDim);
  const faceAt = (b: Board, dim: Dovetail['dim'], end: Dovetail['end']) =>
    toWorld(b, { [dim]: end === 'max' ? b[dim] : 0, [J(dim)]: H / 2, thickness: b.thickness / 2 } as Record<Dimension, number>);
  // Through: the tail part's end face lies on the pin part's outside face.
  const onPin = localOf(pin, faceAt(tail, tailDim, tEnd)).thickness;
  const outside: 'min' | 'max' = near(onPin, 0) ? 'min' : 'max';
  expect(near(onPin, outside === 'min' ? 0 : pin.thickness)).toBe(true);
  // Shorten the tail part by `lap` at the corner end, in world terms.
  const k = axisFrame(tail).findIndex((a) => a.dim === tailDim);
  const endW = faceAt(tail, tailDim, tEnd)[k]!;
  const tb = worldBoxOf(tail);
  const atWorldMin = near(endW, tb.min[k]!);
  expect(atWorldMin || near(endW, tb.max[k]!)).toBe(true);
  const position = [...tail.position] as Vec;
  if (atWorldMin) position[k] += lap;
  const short: Board = { ...tail, [tailDim]: tail[tailDim] - lap, position };
  // The shortened end face is `lap` inside the pin part's outside face; the far end has not moved.
  const onPin2 = localOf(pin, faceAt(short, tailDim, tEnd)).thickness;
  expect(near(onPin2, outside === 'min' ? lap : pin.thickness - lap)).toBe(true);
  const far = (b: Board) => faceAt(b, tailDim, tEnd === 'max' ? 'min' : 'max')[k]!;
  expect(near(far(short), far(tail))).toBe(true);
  // And the pin part's end face still lies on the tail part's outside face (P runs out as before).
  const onTail = localOf(short, faceAt(pin, pinDim, pEnd)).thickness;
  expect(near(onTail, 0) || near(onTail, short.thickness)).toBe(true);
  const box = meet(worldBoxOf(short), worldBoxOf(pin));
  const be = [0, 1, 2].map((i) => box.max[i]! - box.min[i]!);
  expect(be[0]! * be[1]! * be[2]!).toBeCloseTo(tail.thickness * (pin.thickness - lap) * H, 12);
  const slab: WorldBox = { min: [...box.min] as Vec, max: [...box.max] as Vec };
  if (atWorldMin) { slab.min[k] = full.min[k]!; slab.max[k] = box.min[k]!; } else { slab.min[k] = box.max[k]!; slab.max[k] = full.max[k]!; }
  const t: Dovetail = { id: `d${tEnd}`, dim: tailDim, end: tEnd, role: 'tails', count: N, slope: s, pin: p, depth: pin.thickness - lap, lap };
  const q: Dovetail = { id: `d${pEnd}`, dim: pinDim, end: pEnd, role: 'pins', count: N, slope: s, pin: p, depth: tail.thickness, outside, lap };
  return {
    tails: withDovetails(short, [...(short.dovetails ?? []), t]), pins: withDovetails(pin, [...(pin.dovetails ?? []), q]), box, slab,
  };
}

/** The lap slab (half-blind spec §10) is the PIN part's wood to its full volume (1e-9 relative), and none of the tail part's. */
export function expectLapSlab(tails: Board, pins: Board, slab: WorldBox) {
  const planes = boxPlanes(slab);
  const ext = [0, 1, 2].map((i) => slab.max[i]! - slab.min[i]!);
  const V = ext[0]! * ext[1]! * ext[2]!;
  expect(V).toBeGreaterThan(0);
  const inP = worldFaces(pins).map((f) => clipAll(f, planes)).reduce((sum, f) => sum + vol(f), 0);
  const inT = worldFaces(tails).map((f) => clipAll(f, planes)).reduce((sum, f) => sum + vol(f), 0);
  expect(Math.abs(inP - V) / V).toBeLessThanOrEqual(1e-9);
  expect(inT / V).toBeLessThanOrEqual(1e-12);
}

// ---- Lipped (lipped fronts spec §3.2, Task 1) ---------------------------------------------------------------------

/** A lipped corner: `halfBlindCorner`'s, the pin part grown by the lip; `rabbet` the end rabbet's air (world: the last `lip`
 *  of the pin part's run, from its inside face to the lap plane, all of the pin part's J) and `lipBox` the lip's wood (the same
 *  run, from the outside face to the lap plane). With lips on the edges (Task 8), `jRabbets` and `jLips` hold, per lipped J
 *  face, the J rabbet's air (the pin part's whole run, the `lip` strip inside that face, inside face to lap plane) and the J
 *  lip's wood (the same, outside face to lap plane); both empty without. */
export type LippedCorner = HalfBlindCorner & { rabbet: WorldBox; lipBox: WorldBox; jRabbets: WorldBox[]; jLips: WorldBox[] };

/** `b` with its part-local `dim` faces moved OUTWARD by `dMin` (the min face) and `dMax` (the max face), in WORLD terms: the
 *  rest of the part stays where it is (a face at the world min moves the min corner, inv 2). Negative values move a face in.
 *  Asserted: each face lands exactly where it was moved to, read back through `toWorld`. */
function growFaces(b: Board, dim: Dimension, dMin: number, dMax: number): Board {
  if (dMin === 0 && dMax === 0) return b;
  const k = axisFrame(b).findIndex((a) => a.dim === dim);
  const mid = { length: b.length / 2, width: b.width / 2, thickness: b.thickness / 2 };
  const faceW = (x: Board, end: 'min' | 'max') => toWorld(x, { ...mid, length: x.length / 2, width: x.width / 2, [dim]: end === 'max' ? x[dim] : 0 })[k]!;
  const lo = faceW(b, 'min'), hi = faceW(b, 'max');
  const minAtWorldMin = lo < hi;
  const position = [...b.position] as Vec;
  position[k] -= minAtWorldMin ? dMin : dMax;
  const out: Board = { ...b, [dim]: b[dim] + dMin + dMax, position };
  const sign = minAtWorldMin ? 1 : -1;
  expect(near(faceW(out, 'min'), lo - sign * dMin)).toBe(true);
  expect(near(faceW(out, 'max'), hi + sign * dMax)).toBe(true);
  return out;
}

/**
 * Lip one corner BY HAND (`halfBlindCorner`'s twin, lipped fronts spec §3.2): the half-blind corner, then the PIN part grown
 * by `lip` at its corner end, in WORLD terms (its far end's world face stays put, so a corner end at the world min moves the
 * min corner, inv 2), and `lip` added to BOTH entries. Asserted off the INPUT parts (inv 23): the grown end face lies exactly
 * `lip` past the tail part's outside face (outside its thickness slab), and the far end has not moved. `rabbet` and `lipBox`
 * are the half-blind `box` and `slab` with the pin part's run axis replaced by `[end − lip, end]`, its end read off the
 * INPUT pin part's end face (the tail part's outside face) moved `lip` outward, and its J axis the whole grown pin part's.
 *
 * `edges` (lips on the edges, spec §3.5, Task 8): the pin part ALSO grows `lip` on each chosen part-local J face, in world
 * terms, and its new pins entry carries `lipEdges`. A pin part that already has J lips (its other corner, built first, with
 * the same `edges`) is first brought back to the tail part's J extent, so the half-blind corner is built on the joint's own
 * J span and the J faces grow once. Asserted (inv 23): the tail part's J extent, read in the pin part's local J, is exactly
 * `[lips on min, pin J − lips on max]`.
 */
export function lippedCorner(
  tail: Board, tailDim: Dovetail['dim'], pin: Board, pinDim: Dovetail['dim'], N: number, s: number, p: number, lap: number, lip: number,
  edges?: 'min' | 'max' | 'both',
): LippedCorner {
  const J = (dim: Dovetail['dim']) => (dim === 'length' ? 'width' : 'length');
  const pj = J(pinDim);
  const had = dovetailJLips(pin);
  if (had.min > 0 || had.max > 0) {
    const first = pin.dovetails!.find((d) => d.lipEdges !== undefined)!;
    expect(first.lipEdges).toBe(edges);
    expect(first.lip).toBe(lip);
  }
  // Back to the joint's J extent: the tail part's J size exactly (halfBlindCorner asserts it with `toBe`; `+ L − L` may be an
  // ulp off), the faces where growFaces put them (asserted there to 1e-9).
  const back = growFaces(pin, pj, -had.min, -had.max);
  if (back !== pin) expect(near(back[pj], tail[J(tailDim)])).toBe(true);
  const base: Board = back === pin ? pin : { ...back, [pj]: tail[J(tailDim)] };
  const hb = halfBlindCorner(tail, tailDim, base, pinDim, N, s, p, lap);
  const oldIds = (b: Board) => new Set((b.dovetails ?? []).map((d) => d.id));
  const tOld = oldIds(tail), pOld = oldIds(base);
  const q = hb.pins.dovetails!.find((d) => !pOld.has(d.id))!;
  const pEnd = q.end;
  const faceAt = (b: Board, end: Dovetail['end']) =>
    toWorld(b, { [pinDim]: end === 'max' ? b[pinDim] : 0, [pj]: b[pj] / 2, thickness: b.thickness / 2 } as Record<Dimension, number>);
  const k = axisFrame(base).findIndex((a) => a.dim === pinDim);
  // The INPUT pin part's end face: on the tail part's outside face (halfBlindCorner asserted it).
  const endW = faceAt(base, pEnd)[k]!;
  const pb = worldBoxOf(base);
  const atWorldMin = near(endW, pb.min[k]!);
  expect(atWorldMin || near(endW, pb.max[k]!)).toBe(true);
  const position = [...hb.pins.position] as Vec;
  if (atWorldMin) position[k] -= lip;
  const grownRun: Board = { ...hb.pins, [pinDim]: hb.pins[pinDim] + lip, position };
  // The grown end face lies `lip` past the tail part's outside face; the far end has not moved.
  const onTail = localOf(hb.tails, faceAt(grownRun, pEnd)).thickness;
  expect(near(onTail, -lip) || near(onTail, hb.tails.thickness + lip)).toBe(true);
  const farEnd = pEnd === 'max' ? 'min' : 'max';
  expect(near(faceAt(grownRun, farEnd)[k]!, faceAt(base, farEnd)[k]!)).toBe(true);
  // The J faces (Task 8): each chosen one grows `lip` outward.
  const lips = { min: edges === 'min' || edges === 'both' ? lip : 0, max: edges === 'max' || edges === 'both' ? lip : 0 };
  const grown = growFaces(grownRun, pj, lips.min, lips.max);
  // Inv 23: the tail part's J extent, in the pin part's local J, is exactly [lips.min, pin J − lips.max].
  const kJ = axisFrame(grown).findIndex((a) => a.dim === pj);
  const tb = worldBoxOf(hb.tails);
  const tj = [tb.min[kJ]!, tb.max[kJ]!].map((w) => {
    const at = [...grown.position] as number[];
    at[kJ] = w;
    return localOf(grown, at)[pj];
  }).sort((a, b) => a - b);
  expect(near(tj[0]!, lips.min) && near(tj[1]!, grown[pj] - lips.max)).toBe(true);
  const gb = worldBoxOf(grown);
  const run: [number, number] = atWorldMin ? [endW - lip, endW] : [endW, endW + lip];
  const swapRun = (b: WorldBox): WorldBox => {
    const out: WorldBox = { min: [...b.min] as Vec, max: [...b.max] as Vec };
    out.min[k] = run[0]; out.max[k] = run[1];
    out.min[kJ] = gb.min[kJ]!; out.max[kJ] = gb.max[kJ]!;
    return out;
  };
  const rabbet = swapRun(hb.box), lipBox = swapRun(hb.slab);
  // Per lipped J face: the strip `lip` inside it, over the pin part's whole run.
  const jFaceW = (end: 'min' | 'max') => toWorld(grown, { length: grown.length / 2, width: grown.width / 2, thickness: grown.thickness / 2, [pj]: end === 'max' ? grown[pj] : 0 })[kJ]!;
  const strips = (['min', 'max'] as const).filter((e) => lips[e] > 0).map((e): [number, number] => {
    const w = jFaceW(e);
    return near(w, gb.min[kJ]!) ? [w, w + lip] : [w - lip, w];
  });
  const jBox = (b: WorldBox, strip: [number, number]): WorldBox => {
    const out: WorldBox = { min: [...b.min] as Vec, max: [...b.max] as Vec };
    out.min[k] = gb.min[k]!; out.max[k] = gb.max[k]!;
    out.min[kJ] = strip[0]; out.max[kJ] = strip[1];
    return out;
  };
  const addLip = (b: Board, old: Set<string>, pinsEntry: boolean) => withDovetails(b, (b.dovetails ?? []).map((d) =>
    (old.has(d.id) ? d : { ...d, lip, ...(pinsEntry && edges !== undefined ? { lipEdges: edges } : {}) })));
  return {
    tails: addLip(hb.tails, tOld, false), pins: addLip(grown, pOld, true), box: hb.box, slab: hb.slab, rabbet, lipBox,
    jRabbets: strips.map((st) => jBox(rabbet, st)), jLips: strips.map((st) => jBox(lipBox, st)),
  };
}

/** The end rabbet and the lip of a lipped corner (lipped fronts spec §3.2; `lippedCorner`'s `rabbet` and `lipBox`, or the
 *  same boxes read off a planner test's INPUT fixture, inv 23): the rabbet is neither part's wood (1e-9 relative), and the
 *  lip is the pin part's wood, whole. */
export function expectLipRabbet(tails: Board, pins: Board, rabbet: WorldBox, lipBox: WorldBox) {
  const boxVolume = (box: WorldBox) => [0, 1, 2].reduce((v, i) => v * (box.max[i]! - box.min[i]!), 1);
  const woodIn = (b: Board, box: WorldBox) => worldFaces(b).map((f) => clipAll(f, boxPlanes(box))).reduce((sum, f) => sum + vol(f), 0);
  const R = boxVolume(rabbet);
  expect(R).toBeGreaterThan(0);
  expect(woodIn(pins, rabbet) / R).toBeLessThanOrEqual(1e-9);
  expect(woodIn(tails, rabbet) / R).toBeLessThanOrEqual(1e-9);
  const V = boxVolume(lipBox);
  expect(V).toBeGreaterThan(0);
  expect(Math.abs(woodIn(pins, lipBox) - V) / V).toBeLessThanOrEqual(1e-9);
}

// ---- Uneven (uneven corners spec §3.3, §3.4; Task 1, the proof) ------------------------------------------------------

/**
 * Make one EVEN corner (`throughCorner`'s, `halfBlindCorner`'s or `lippedCorner`'s output) uneven BY HAND: the `hi` part
 * grows along the corner's joint line J in WORLD terms, its world-min J face moving `below` down (so its min corner moves,
 * inv 2) and its world-max J face `above` up; its entry at this corner (the one whose zone holds the corner `box`'s centre)
 * gets the part-local margins by `endFacing` (inv 44: never a branch on `rotation`): `plainMin`/`plainMax` = `[below,
 * above]` when the part's J min faces the world min, else `[above, below]`, each written only when > 1e-9. The other part
 * (Lo) is returned as it came, so the shared span is Lo's J extent and the corner `box` is unchanged.
 *
 * Asserted off the INPUTS (inv 23): the input corner is even (Hi's and Lo's world J spans agree, 1e-9); Hi carries this one
 * dovetail only (its other features would move with its J min face); Hi's new world J span is the old one widened by exactly
 * `below` and `above` (1e-9, `growFaces`), its other two world extents unmoved; Lo is the same object. `plain` holds one world
 * box per non-zero margin: that J band (Hi's old world J face to its new one) × the corner `box`'s other two extents.
 */
export function unevenCorner<C extends { tails: Board; pins: Board; box: WorldBox }>(
  c: C, hi: 'tails' | 'pins', below: number, above: number,
): C & { plain: WorldBox[] } {
  const Hi = c[hi], Lo = c[hi === 'tails' ? 'pins' : 'tails'];
  expect(Hi.dovetails).toHaveLength(1);
  const d = Hi.dovetails![0]!;
  const centre = [0, 1, 2].map((i) => (c.box.min[i]! + c.box.max[i]!) / 2);
  const at = localOf(Hi, centre);
  const z = dovetailZone(Hi, d);
  expect((['length', 'width', 'thickness'] as const).every((x) => at[x] >= z[x][0] - 1e-9 && at[x] <= z[x][1] + 1e-9)).toBe(true);
  const J = jointLineOf(d.dim);
  const k = axisFrame(Hi).findIndex((a) => a.dim === J);
  const hb = worldBoxOf(Hi), lb = worldBoxOf(Lo);
  expect(near(hb.min[k]!, lb.min[k]!) && near(hb.max[k]!, lb.max[k]!)).toBe(true);
  expect(near(c.box.min[k]!, lb.min[k]!) && near(c.box.max[k]!, lb.max[k]!)).toBe(true);
  const [dMin, dMax] = endFacing(Hi, k, -1) === 'min' ? [below, above] : [above, below];
  const grown = growFaces(Hi, J, dMin, dMax);
  const entry: Dovetail = { ...d, ...(dMin > 1e-9 ? { plainMin: dMin } : {}), ...(dMax > 1e-9 ? { plainMax: dMax } : {}) };
  const out = withDovetails(grown, [entry]);
  const gb = worldBoxOf(out);
  expect(near(gb.min[k]!, hb.min[k]! - below) && near(gb.max[k]!, hb.max[k]! + above)).toBe(true);
  for (const i of [0, 1, 2]) if (i !== k) expect(near(gb.min[i]!, hb.min[i]!) && near(gb.max[i]!, hb.max[i]!)).toBe(true);
  const band = (lo: number, hi_: number): WorldBox => {
    const b: WorldBox = { min: [...c.box.min] as Vec, max: [...c.box.max] as Vec };
    b.min[k] = lo; b.max[k] = hi_;
    return b;
  };
  const plain: WorldBox[] = [];
  if (below > 1e-9) plain.push(band(hb.min[k]! - below, hb.min[k]!));
  if (above > 1e-9) plain.push(band(hb.max[k]!, hb.max[k]! + above));
  return { ...c, [hi]: out, plain };
}
