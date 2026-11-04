import type { Board, CutFrom, MiterKey } from './types';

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
