import type { Board, CutFrom, Dimension, MiterKey } from './types';
import { miterLongSide, type V3 } from './angleCuts';
import { at, cross, dot, unit, type Hull } from './hulls';
import { PRISM_EPS, type Plane } from './holes';
import { slotFace, slotMiter } from './miterSlots';

/**
 * Every field of `MiterKey` that decides "same kerf": all but `id` (keyed miters spec §3, invariant 40). A TABLE CHECKED
 * AGAINST THE TYPE: a new `MiterKey` field fails `tsc` here until it is listed.
 */
export const MITER_KEY_FIELDS = {
  end: true, line: true, from: true, at: true, kerf: true, depth: true, material: true,
} as const satisfies Record<Exclude<keyof MiterKey, 'id'>, true>;

/** The keys every kerf reads positionally; `material` is the OPTIONAL key, appended by name only when present
 *  (`MITER_SLOT_FIELDS`' rule). */
const BASE_KEYS = ['end', 'line', 'from', 'at', 'kerf', 'depth'] as const;
const OPTIONAL_KEYS = ['material'] as const;
// Every table key is read by one of the two lists: a new field fails `tsc` here until it joins one.
const _covered: Exclude<keyof typeof MITER_KEY_FIELDS, (typeof BASE_KEYS)[number] | (typeof OPTIONAL_KEYS)[number]> extends never ? true : never = true;
void _covered;

/** One kerf's comparable values as a string, exact: `String()` round-trips a double and `-0` is told apart from 0. */
export function miterKeyValues(k: Omit<MiterKey, 'id'>): string {
  const text = (v: unknown) => (typeof v === 'number' && Object.is(v, -0) ? '-0' : String(v));
  const base = BASE_KEYS.map((f) => text(k[f])).join('|');
  return OPTIONAL_KEYS.reduce((acc, f) => (k[f] === undefined ? acc : `${acc}|${f}:${text(k[f])}`), base);
}

/** Exact equality on every MITER_KEY_FIELDS field (stored values, invariant 18). */
export function sameMiterKey(a: Omit<MiterKey, 'id'>, b: Omit<MiterKey, 'id'>): boolean {
  return miterKeyValues(a) === miterKeyValues(b);
}

/** A copy that is not the same object, so no two parts ever hold one kerf. */
export function copyMiterKey(k: MiterKey): MiterKey {
  return { ...k };
}

/** A kerf fault (keyed miters spec §4), in the decider's order (`miterKeyFaults`, in `miterKeyFaults.ts`). */
export type MiterKeyFault = 'size' | 'no-miter' | 'off-face' | 'breaks-out' | 'meets';

const NONE: readonly MiterKey[] = [];

/** The part's key kerfs in stored order; an absent key reads as none. */
export function miterKeysOf(b: Pick<Board, 'miterKeys'>): readonly MiterKey[] {
  return b.miterKeys ?? NONE;
}

export function hasMiterKeys(b: Pick<Board, 'miterKeys'>): boolean {
  return (b.miterKeys?.length ?? 0) > 0;
}

const endRank = (e: CutFrom): number => (e === 'min' ? 0 : 1);

/** The ONE canonical order: by `end`, min first, then `at`; a stable sort, so ties keep their order. A new array. */
function canonical(ks: readonly MiterKey[]): MiterKey[] {
  return [...ks].sort((x, y) => endRank(x.end) - endRank(y.end) || (x.at === y.at ? 0 : x.at < y.at ? -1 : 1));
}

/** The part with these kerfs, canonical order. An empty list REMOVES the key (never `[]`, never `undefined`). */
export function withMiterKeys<B extends Pick<Board, 'miterKeys'>>(b: B, ks: readonly MiterKey[]): B {
  const { miterKeys: _drop, ...rest } = b;
  if (ks.length === 0) return rest as B;
  return { ...rest, miterKeys: canonical(ks) } as B;
}

const flip = (f: CutFrom): CutFrom => (f === 'min' ? 'max' : 'min');

/** A kerf reflected along dimension `d` (keyed miters spec §3, inv 44), by ONE flag flip: along `length` the `end`, along its
 *  own `line` `from`; along the third dimension nothing (the miter's own flags flip, and the long point follows them). Every
 *  number stays. Its own inverse. */
export function mirrorMiterKey(k: MiterKey, d: Dimension): MiterKey {
  if (d === 'length') return { ...k, end: flip(k.end) };
  if (d === k.line) return { ...k, from: flip(k.from) };
  return { ...k };
}

/** Kerfs reflected along `d`, then re-sorted canonically (an `end` flip changes the order); the SAME array when empty. */
export function mirrorMiterKeys(ks: MiterKey[], d: Dimension): MiterKey[] {
  return ks.length === 0 ? ks : canonical(ks.map((k) => mirrorMiterKey(k, d)));
}

/**
 * A part's kerfs lowered back through ONE mirror along `d` (inv 44, 46; `lowerMiterSlots`' pattern): `mirrorMiterKeys`, its own
 * inverse; a kerf equal to the stored one with the same id maps back to THAT object, and when all are reused in the stored
 * (canonical) order, the stored array. A draft with none adds no key.
 */
export function lowerMiterKeys(stored: MiterKey[] | undefined, draft: Pick<Board, 'miterKeys'>, d: Dimension): { miterKeys?: MiterKey[] } {
  if (!draft.miterKeys || draft.miterKeys.length === 0) return {};
  const byId = new Map((stored ?? []).map((k) => [k.id, k]));
  const out = mirrorMiterKeys(draft.miterKeys, d).map((k) => {
    const s = byId.get(k.id);
    return s && sameMiterKey(s, k) ? s : k;
  });
  return { miterKeys: stored && out.length === stored.length && out.every((k, i) => k === stored[i]) ? stored : out };
}

/*
 * ---- The corner's edge and the kerf's prism (keyed miters spec §3) ----
 */

type Part = Pick<Board, Dimension | 'angleCuts'>;

/** The corner's edge of the end's usable miter (spec §3, "The corner's edge"), part-local in DIMENSION_ORDER. */
export interface KeyEdge {
  /** The dimension the edge runs along: the miter's OTHER cross dimension (`thickness` on a frame miter, `width` on a case miter). */
  line: 'width' | 'thickness';
  /** The edge's point at `line` coordinate 0: EXACTLY on the length end face (0 or `b.length`) and on the long point's outside
   *  face (0 or `b[along]`), since a usable miter is canonical (`depthAt` 0 at the long point). */
  p0: V3;
  /** The unit +`line` axis. */
  l: V3;
  /** In the miter face, square to the edge, away from it (toward the short point): `slotFace`'s ±u (frame) or ±v (case). */
  e: V3;
  /** In the outside face, square to the edge, into the part: ±length. */
  w: V3;
  /** The angle between e and w, the wedge of wood at the long point: 90° − the miter angle (radians). */
  theta: number;
  /** The face run along e: `slotFace`'s U (frame) or V (case). A kerf needs `depth < R`. */
  R: number;
  /** The edge's length, `b[line]`. */
  L: number;
}

const ORDER = ['length', 'width', 'thickness'] as const;

/**
 * The corner's edge (spec §3) of the miter at `end`, null without a usable miter (`slotMiter`). The LONG POINT is
 * `miterLongSide`'s side of `c.along`; there the miter face meets the outside face in the edge. `e` is `slotFace`'s u (frame
 * miter, `along` width) or v (case miter, `along` thickness), signed away from the long point: u's width component and v's
 * thickness component are positive by `slotFace`'s construction, so `+` exactly when the long point is on `min`. `w` and `l` are
 * literal axis vectors and `p0`'s coordinates are set directly, so `e·l` and `w·l` are exactly 0 and every point `p0 + s·w`
 * keeps p0's `along` coordinate bit for bit (on the outside face exactly).
 */
export function keyEdge(b: Part, end: CutFrom): KeyEdge | null {
  const c = slotMiter(b, end);
  const f = c && slotFace(b, end);
  if (!c || !f) return null;
  const along = c.along as 'width' | 'thickness';
  const line = along === 'width' ? 'thickness' : 'width';
  const long = miterLongSide(c, b);
  const axis = along === 'width' ? f.u : f.v;
  const s = long === 'min' ? 1 : -1;
  const e: V3 = [s * axis[0] + 0, s * axis[1] + 0, s * axis[2] + 0];
  const w: V3 = [end === 'min' ? 1 : -1, 0, 0];
  const l: V3 = [0, 0, 0];
  l[ORDER.indexOf(line)] = 1;
  const p0: V3 = [end === 'min' ? 0 : b.length, 0, 0];
  p0[ORDER.indexOf(along)] = long === 'min' ? 0 : b[along];
  return { line, p0, l, e, w, theta: Math.acos(dot(e, w)), R: along === 'width' ? f.U : f.V, L: b[line] };
}

/** The kerf's two triangles, `[P, P + depth·e, P + (depth / cos θ)·w]`, at the run's near face `a0` and far face `a0 + kerf`. */
export interface KeyPrism { near: [V3, V3, V3]; far: [V3, V3, V3] }

/**
 * The kerf's prism (spec §3, "The kerf's triangle"), the ONE reader of a kerf's geometry, part-local: the triangle P (on the
 * edge), P + depth·e (the bottom on the miter face), P + (depth / cos θ)·w (the bottom on the outside face; the bottom is square
 * to e), swept along `line` over `[a0, a0 + kerf]`, `a0 = at` from `min`, else `L − at − kerf`. Null with no usable miter or when
 * the kerf's `line` is not its edge's dimension (Task 4's `no-miter`). Numbers are not judged here.
 */
export function keyPrism(b: Part, k: MiterKey): KeyPrism | null {
  const g = keyEdge(b, k.end);
  if (!g || k.line !== g.line) return null;
  const a0 = k.from === 'min' ? k.at : g.L - k.at - k.kerf;
  const tri = (t: number): [V3, V3, V3] => {
    const P = at(g.p0, t, g.l);
    return [P, at(P, k.depth, g.e), at(P, k.depth / dot(g.e, g.w), g.w)];
  };
  return { near: tri(a0), far: tri(a0 + k.kerf) };
}

const sub = (a: V3, b: V3): V3 => [a[0] - b[0], a[1] - b[1], a[2] - b[2]];

/** The kerf's prism as a hull for the separating-axis test (`hulls.ts`): its six vertices and its four edge directions, `l`
 *  (along the run), `Q − P` (e), `S − P` (w) and the bottom's `S − Q`. Built directly, never through `hullOf` (which takes quads
 *  and would drop the bottom's direction, so its normal would never be tried as an axis). Null when `keyPrism` is. */
export function keyHull(b: Part, k: MiterKey): Hull | null {
  const p = keyPrism(b, k);
  if (!p) return null;
  const [P, Q, S] = p.near;
  return { verts: [...p.near, ...p.far], edges: [sub(p.far[0], P), sub(Q, P), sub(S, P), sub(S, Q)] };
}

/**
 * The kerf's prism as half-spaces (`n·x + d ≥ 0` inside, unit n, oriented by the centroid: `prismPlanes`' convention), for the
 * section (inv 51). Order: the miter-face wall (P, Q), the outside-face wall (P, S), the bottom (Q, S), then the near and far kerf
 * walls. The two walls lying ON the stock (the miter face and the outside face) are pushed OUT by `push` (PRISM_EPS by default, `0`
 * for the exact prism), so a cap lying on either face to rounding is still opened; the bottom and the two kerf walls are interior
 * and exact (my call: `prismPlanes`' push-out is for the faces on the stock). Null when `keyPrism` is.
 */
export function keyPlanes(b: Part, k: MiterKey, push = PRISM_EPS): Plane[] | null {
  const p = keyPrism(b, k);
  if (!p) return null;
  const [P, Q, S] = p.near;
  const verts = [...p.near, ...p.far];
  const c: V3 = [0, 0, 0];
  for (const v of verts) for (let i = 0; i < 3; i += 1) c[i] += v[i]! / 6;
  const run = sub(p.far[0], P);
  const plane = (n0: V3, on: V3, out: number): Plane => {
    const u = unit(n0);
    const s = dot(u, c) - dot(u, on) < 0 ? -1 : 1;
    const n: V3 = [s * u[0] + 0, s * u[1] + 0, s * u[2] + 0];
    return { n, d: -dot(n, on) + out };
  };
  const tri = cross(sub(Q, P), sub(S, P));
  return [
    plane(cross(sub(Q, P), run), P, push),
    plane(cross(sub(S, P), run), P, push),
    plane(cross(sub(S, Q), run), Q, 0),
    plane(tri, P, 0),
    plane(tri, p.far[0], 0),
  ];
}

/** The kerf's volume, `½·depth²·tan θ·kerf` (spec §3: the right triangle at Q, legs `depth` and `depth·tan θ`, times the run).
 *  0 when the kerf has no prism (`keyPrism` null): there is no void. */
export function keyVolume(b: Part, k: MiterKey): number {
  const g = keyEdge(b, k.end);
  if (!g || k.line !== g.line) return 0;
  return 0.5 * k.depth * k.depth * Math.tan(g.theta) * k.kerf;
}
