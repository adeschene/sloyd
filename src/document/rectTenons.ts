import type { Board, CutFrom, Dimension, RectTenon } from './types';

/**
 * Every field of `RectTenon` that decides "same tenon": all but `id` (apron tenons spec §3.1). A TABLE CHECKED AGAINST THE
 * TYPE (invariant 40's pattern): a new `RectTenon` field fails `tsc` here until it is listed.
 */
export const RECT_TENON_FIELDS = {
  end: true, length: true, width: true, widthFrom: true, widthInset: true, thickness: true, thicknessFrom: true, thicknessInset: true,
} as const satisfies Record<Exclude<keyof RectTenon, 'id'>, true>;

const KEYS = Object.keys(RECT_TENON_FIELDS) as (keyof typeof RECT_TENON_FIELDS)[];

/** One tenon's comparable values as a string, exact: `String()` round-trips a double, and `-0` is told apart from 0. */
export function rectTenonValues(t: Omit<RectTenon, 'id'>): string {
  return KEYS.map((k) => {
    const v = t[k];
    return typeof v === 'number' && Object.is(v, -0) ? '-0' : String(v);
  }).join('|');
}

/** Exact equality on every RECT_TENON_FIELDS field (stored values, invariant 18). */
export function sameRectTenon(a: Omit<RectTenon, 'id'>, b: Omit<RectTenon, 'id'>): boolean {
  return rectTenonValues(a) === rectTenonValues(b);
}

/** A copy that is not the same object, so no two parts ever hold one tenon. */
export function copyRectTenon(t: RectTenon): RectTenon {
  return { ...t };
}

const NONE: readonly RectTenon[] = [];

/** Canonical order: `min` first. */
const byEnd = (p: RectTenon, q: RectTenon) => (p.end === q.end ? 0 : p.end === 'min' ? -1 : 1);

/** The part's rectangular tenons, canonical order; an absent key reads as none. */
export function rectTenonsOf(b: Pick<Board, 'rectTenons'>): readonly RectTenon[] {
  return b.rectTenons ?? NONE;
}

export function hasRectTenons(b: Pick<Board, 'rectTenons'>): boolean {
  return (b.rectTenons?.length ?? 0) > 0;
}

/** The rectangular tenon on an end of the part's length, if any. */
export function rectTenonAt(b: Pick<Board, 'rectTenons'>, end: RectTenon['end']): RectTenon | undefined {
  return b.rectTenons?.find((t) => t.end === end);
}

/** The part with these tenons, `min` first. An empty list REMOVES the key (a tenon-free part has none: never `[]`, never
 *  `undefined`). */
export function withRectTenons<B extends Pick<Board, 'rectTenons'>>(b: B, ts: readonly RectTenon[]): B {
  const { rectTenons: _drop, ...rest } = b;
  if (ts.length === 0) return rest as B;
  return { ...rest, rectTenons: [...ts].sort(byEnd) } as B;
}

const flip = (f: CutFrom): CutFrom => (f === 'min' ? 'max' : 'min');

/** Rectangular tenons reflected along dimension `d` (apron tenons spec §3.1, inv 44): a FLAG FLIP, never arithmetic. Along the
 *  length each `end` swaps and the list is re-sorted, `min` first; along the width the `widthFrom` flips, along the thickness
 *  the `thicknessFrom`. The SAME array comes back when there is nothing to change. Its own inverse. */
export function mirrorRectTenons(ts: RectTenon[], d: Dimension): RectTenon[] {
  if (ts.length === 0) return ts;
  if (d === 'length') return ts.map((t): RectTenon => ({ ...t, end: flip(t.end) })).sort(byEnd);
  if (d === 'width') return ts.map((t): RectTenon => ({ ...t, widthFrom: flip(t.widthFrom) }));
  return ts.map((t): RectTenon => ({ ...t, thicknessFrom: flip(t.thicknessFrom) }));
}

/**
 * A part's rectangular tenons lowered back through ONE mirror along `d` (treeEdit's lowerTenons, inv 44, 46):
 * `mirrorRectTenons`, its own inverse; a tenon equal to the stored one with the same id maps back to THAT object, and when
 * all are reused, the stored array (an untouched list is never rewritten). A draft with none adds no key.
 */
export function lowerRectTenons(stored: RectTenon[] | undefined, draft: Pick<Board, 'rectTenons'>, d: Dimension): { rectTenons?: RectTenon[] } {
  if (!draft.rectTenons || draft.rectTenons.length === 0) return {};
  const byId = new Map((stored ?? []).map((t) => [t.id, t]));
  const out = mirrorRectTenons(draft.rectTenons, d).map((t) => {
    const s = byId.get(t.id);
    return s && sameRectTenon(s, t) ? s : t;
  });
  return { rectTenons: stored && out.length === stored.length && out.every((t, i) => t === stored[i]) ? stored : out };
}
