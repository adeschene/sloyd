import type { Board, CutFrom, Dimension, Mortise } from './types';

/**
 * Every field of `Mortise` that decides "same mortise": all but `id` (apron tenons spec §3.3). A TABLE CHECKED AGAINST THE
 * TYPE (invariant 40's pattern): a new `Mortise` field fails `tsc` here until it is listed.
 */
export const MORTISE_FIELDS = {
  face: true, from: true, along: true, alongFrom: true, station: true, acrossFrom: true, inset: true,
  long: true, short: true, depth: true, tiltAlong: true, tiltAcross: true, twist: true,
} as const satisfies Record<Exclude<keyof Mortise, 'id'>, true>;

const KEYS = Object.keys(MORTISE_FIELDS) as (keyof typeof MORTISE_FIELDS)[];

/** One mortise's comparable values as a string, exact: `String()` round-trips a double, `-0` is told apart from 0, and an
 *  absent optional reads `undefined` (told apart from every number). */
export function mortiseValues(m: Omit<Mortise, 'id'>): string {
  return KEYS.map((k) => {
    const v = m[k];
    return typeof v === 'number' && Object.is(v, -0) ? '-0' : String(v);
  }).join('|');
}

/** Exact equality on every MORTISE_FIELDS field (stored values, invariant 18). */
export function sameMortise(a: Omit<Mortise, 'id'>, b: Omit<Mortise, 'id'>): boolean {
  return mortiseValues(a) === mortiseValues(b);
}

/** A copy that is not the same object, so no two parts ever hold one mortise. */
export function copyMortise(m: Mortise): Mortise {
  return { ...m };
}

const NONE: readonly Mortise[] = [];

/** The part's mortises in stored order; an absent key reads as none. */
export function mortisesOf(b: Pick<Board, 'mortises'>): readonly Mortise[] {
  return b.mortises ?? NONE;
}

export function hasMortises(b: Pick<Board, 'mortises'>): boolean {
  return (b.mortises?.length ?? 0) > 0;
}

/** The part with these mortises. An empty list REMOVES the key (never `[]`, never `undefined`). */
export function withMortises<B extends Pick<Board, 'mortises'>>(b: B, ms: readonly Mortise[]): B {
  const { mortises: _drop, ...rest } = b;
  if (ms.length === 0) return rest as B;
  return { ...rest, mortises: [...ms] } as B;
}

const flip = (f: CutFrom): CutFrom => (f === 'min' ? 'max' : 'min');

/** A mortise reflected along dimension `d` (apron tenons spec §3.3, inv 44): the flag of `d`'s role flips (`from` if `d` is
 *  the face, `alongFrom` if it is `along`, else `acrossFrom`). Every number stays: the slopes and the twist are flag-relative.
 *  Its own inverse. */
export function mirrorMortise(m: Mortise, d: Dimension): Mortise {
  if (d === m.face) return { ...m, from: flip(m.from) };
  if (d === m.along) return { ...m, alongFrom: flip(m.alongFrom) };
  return { ...m, acrossFrom: flip(m.acrossFrom) };
}

/** Mortises reflected along `d`; the SAME array when empty. */
export function mirrorMortises(ms: Mortise[], d: Dimension): Mortise[] {
  return ms.length === 0 ? ms : ms.map((m) => mirrorMortise(m, d));
}

/**
 * A part's mortises lowered back through ONE mirror along `d` (treeEdit's lowerTenons, inv 44, 46): `mirrorMortises`, its own
 * inverse; a mortise equal to the stored one with the same id maps back to THAT object, and when all are reused, the stored
 * array. A draft with none adds no key.
 */
export function lowerMortises(stored: Mortise[] | undefined, draft: Pick<Board, 'mortises'>, d: Dimension): { mortises?: Mortise[] } {
  if (!draft.mortises || draft.mortises.length === 0) return {};
  const byId = new Map((stored ?? []).map((m) => [m.id, m]));
  const out = mirrorMortises(draft.mortises, d).map((m) => {
    const s = byId.get(m.id);
    return s && sameMortise(s, m) ? s : m;
  });
  return { mortises: stored && out.length === stored.length && out.every((m, i) => m === stored[i]) ? stored : out };
}
