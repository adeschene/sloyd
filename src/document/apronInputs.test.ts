import { describe, expect, it } from 'vitest';
import type { Board, SloydDocument } from './types';
import { createBoard, createDocument, migrateDocument } from './document';
import { flatDocument, worldParts } from './tree';
import { apronOf, apronPlan, defaultLegDepth, defaultTenonLength, defaultTenonOffset, type ApronOptions, type ApronPlan, type TenonApronOptions } from './aprons';
import { squareStoolDocument } from './stoolFixture';
import { dowelJoints } from './dowelJoints';
import { looseTenonJoints } from './looseTenons';
import { applyApronPlan, linkedTableDocument, pairNamed, STOOL_TENONS } from './apronTenonsFixture';
import { LOOSE_TABLE } from './apronLooseFixture';
import { rectTenonsOf } from './rectTenons';
import { APRON_SET_BACK_NO_MIDDLE, APRON_SET_BACK_OFF_LEGS, APRON_SET_BACK_RANGE, APRON_SHOULDER_RANGE, apronTenonFaulted, apronTenonWords } from './apronText';

/** fu 676 (typed set-back) and fu 708 (typed shoulders): Add apron's two new inputs. The table's front legs are at +Z, so the
 *  middle of the piece is toward −Z: a set-back moves a front apron toward −Z. */
const table = () => linkedTableDocument(false);
const DOWELS: ApronOptions = { top: 28, width: 4, thickness: 0.75, dowels: 2, diameter: 3 / 8, legDepth: 5 / 8, apronDepth: 1 };
const TENONS: TenonApronOptions = { ...STOOL_TENONS, top: 28, width: 4 };
const named = (doc: SloydDocument, name: string) => worldParts(doc).find((b) => b.name === name)!;
const front = (doc: SloydDocument) => pairNamed(doc, 'Front left', 'Front right');
const ok = (p: ApronPlan | string): ApronPlan => { if (typeof p === 'string') throw new Error(p); return p; };
const z = (b: Board) => b.position[2];

describe('fu 676: a typed set-back moves the apron INWARD by exactly that, and it is seated', () => {
  it.each([
    ['dowels', DOWELS],
    ['tenons', TENONS],
    ['loose', LOOSE_TABLE],
  ] as const)('%s: 1/4" back from centred toward the middle; the joints recognised; Fit\'s found offset is the set-back', (_k, o) => {
    const d = table();
    const centred = ok(apronPlan(d, front(d), o));
    const back = ok(apronPlan(d, front(d), { ...o, setBack: 0.25 }));
    expect(z(back.apron) - z(centred.apron)).toBeCloseTo(-0.25, 12);
    const after = applyApronPlan(d, back);
    const apron = named(after, 'Apron');
    const found = apronOf(worldParts(after), apron, after.bandTypes, after)!;
    expect(found.seated).toBe(true);
    expect(found.offset).toBeCloseTo(-0.25, 12);
    const flat = flatDocument(after);
    if (o === DOWELS) expect(dowelJoints(flat)).toHaveLength(2);
    if (o === LOOSE_TABLE) expect(looseTenonJoints(flat).length).toBeGreaterThan(0);
  });

  it('0 or absent: the plan is the centred one', () => {
    const d = table();
    const a = ok(apronPlan(d, front(d), DOWELS));
    const b = ok(apronPlan(d, front(d), { ...DOWELS, setBack: 0 }));
    expect(b.apron.position).toEqual(a.apron.position);
    expect(b.apron.length).toBe(a.apron.length);
  });

  it('up to flush with the legs\' inside faces it plans; past them it refuses in its own words (found in the browser check)', () => {
    const d = table();
    // 1-1/2" legs at z 7.5, a 3/4" apron centred at 7.875: 3/8" back is flush with the inside face; 1/2" is past it.
    expect(z(ok(apronPlan(d, front(d), { ...DOWELS, setBack: 3 / 8 })).apron)).toBe(7.5);
    for (const sb of [0.5, 1]) expect(apronPlan(d, front(d), { ...DOWELS, setBack: sb })).toBe(APRON_SET_BACK_OFF_LEGS);
  });

  it('below 0 refuses; on a lone pair of legs (no middle to set back toward) refuses', () => {
    const d = table();
    expect(apronPlan(d, front(d), { ...DOWELS, setBack: -0.1 })).toBe(APRON_SET_BACK_RANGE);
    const leg = (name: string, x: number) => createBoard({ name, posture: 'upright', length: 28, width: 1.5, thickness: 1.5, position: [x, 0, 0] });
    const posts = migrateDocument({ ...createDocument('Posts'), boards: [leg('Front left', -15), leg('Front right', 13.5)] });
    expect(apronPlan(posts, front(posts), { ...DOWELS, setBack: 0.25 })).toBe(APRON_SET_BACK_NO_MIDDLE);
    expect(apronPlan(posts, front(posts), { ...TENONS, setBack: 0.25 })).toBe(APRON_SET_BACK_NO_MIDDLE);
    // Centred is still fine there.
    ok(apronPlan(posts, front(posts), DOWELS));
  });
});

describe('fu 708: typed shoulders set the tenon\'s width and where it starts', () => {
  it('3/4" top and 1/2" bottom on a 4" apron: a 2-3/4" tenon from 1/2" up, seated', () => {
    const d = table();
    const p = ok(apronPlan(d, front(d), { ...TENONS, shoulders: { top: 0.75, bottom: 0.5 } }));
    for (const t of rectTenonsOf(p.apron)) {
      expect(t.width).toBeCloseTo(2.75, 12);
      expect(t.widthInset).toBe(0.5);
    }
    const after = applyApronPlan(d, p);
    expect(apronOf(worldParts(after), named(after, 'Apron'), after.bandTypes, after)!.seated).toBe(true);
  });

  it('absent: the defaults (1/2" top, 1/4" bottom), exactly as typed defaults', () => {
    const d = table();
    const a = ok(apronPlan(d, front(d), TENONS));
    const b = ok(apronPlan(d, front(d), { ...TENONS, shoulders: { top: 0.5, bottom: 0.25 } }));
    const strip = (p: ApronPlan) => rectTenonsOf(p.apron).map(({ id: _id, ...t }) => t);
    expect(strip(b)).toEqual(strip(a));
  });

  it('a shoulder below 0 refuses; shoulders that leave no tenon refuse as a tenon size fault', () => {
    const d = table();
    expect(apronPlan(d, front(d), { ...TENONS, shoulders: { top: -0.1, bottom: 0.25 } })).toBe(APRON_SHOULDER_RANGE);
    expect(apronPlan(d, front(d), { ...TENONS, shoulders: { top: 2.5, bottom: 1.5 } })).toBe(apronTenonFaulted('Apron', apronTenonWords('size')));
  });
});

/** fu 1009: the panel's defaults judge the apron Add plans. With a set-back typed, Depth in leg, Tenon length and Offset are
 *  judged on `addFrame`'s set-back frame, and the adjacent apron they guard against is set back the same way (the symmetric
 *  neighbour). Measured (mutations): without the neighbour's set-back all four cases below refuse; without the own frame
 *  (the centred one) the two dowel cases and the refusing set-back fail. */
describe('fu 1009: the defaults with a set-back typed', () => {
  type Joint = 'dowels' | 'tenons';
  /** The options Add sends at the panel's defaults (as `Apron.tsx` computes them), for a set-back `sb`. */
  const atDefaults = (d: SloydDocument, ids: [string, string], joint: Joint, top: number, sb: number): ApronOptions | TenonApronOptions => {
    if (joint === 'dowels') {
      const x = { top, width: 3, thickness: 0.75, dowels: 2, diameter: 3 / 8, setBack: sb };
      return { ...x, legDepth: defaultLegDepth(d, ids, x), apronDepth: 1 };
    }
    const { tenonLength: _l, ...t0 } = STOOL_TENONS;
    const t = { ...t0, top, setBack: sb };
    const offset = defaultTenonOffset(d, ids, t);
    return { ...t, offset, tenonLength: defaultTenonLength(d, ids, { ...t, offset }) };
  };
  /** A side apron, then the front one, each at its own defaults: the second meets the first at the shared leg. */
  const twoAprons = (d0: SloydDocument, joint: Joint, top: number, sb: number, past = 0): string | null => {
    let d = d0;
    for (const [a, b] of [['Front right', 'Back right'], ['Front left', 'Front right']] as const) {
      const ids = pairNamed(d, a, b);
      const o = atDefaults(d, ids, joint, top, sb);
      // `past`: BOTH aprons' tenons that much longer than their defaults (the tightness bound, judged by Add itself; the default
      // guards against a symmetric neighbour of the same length).
      const p = apronPlan(d, ids, past > 0 && 'tenonLength' in o ? { ...o, tenonLength: o.tenonLength + past } : o);
      if (typeof p === 'string') return `${a}/${b}: ${p}`;
      d = applyApronPlan(d, p);
    }
    return null;
  };

  it.each([
    ['stool, tenons, 1/16"', squareStoolDocument, 'tenons', 16, 1 / 16],
    ['table, tenons, 1/4"', table, 'tenons', 28, 1 / 4],
    ['table, dowels, 1/4"', table, 'dowels', 28, 1 / 4],
    ['table, dowels, 3/8" (flush with the legs\' inside faces)', table, 'dowels', 28, 3 / 8],
  ] as const)('%s: two aprons at a corner both add at their defaults (each refused before: "would meet another")', (_k, mk, joint, top, sb) => {
    expect(twoAprons(mk(), joint, top, sb)).toBeNull();
    // The tenon default is the DEEPEST that clears: one grid step longer on both, Add refuses the second apron (a default shrunk to
    // anything smaller would pass the line above). Dowel defaults are not tight this way, before this branch too (fu 1011 (g)).
    if (joint === 'tenons') expect(twoAprons(mk(), joint, top, sb, 1 / 16)).toMatch(/would meet another mortise/);
  });

  it('0 and absent give the centred defaults exactly (the panel sends no set-back until one is typed)', () => {
    for (const d of [squareStoolDocument(), table()]) {
      for (const [a, b] of [['Front left', 'Front right'], ['Front right', 'Back right']] as const) {
        const ids = pairNamed(d, a, b);
        const x = { top: 16, width: 3, thickness: 0.75, dowels: 2, diameter: 3 / 8 };
        expect(defaultLegDepth(d, ids, { ...x, setBack: 0 })).toBe(defaultLegDepth(d, ids, x));
        const { tenonLength: _l, ...t } = STOOL_TENONS;
        expect(defaultTenonOffset(d, ids, { ...t, setBack: 0 })).toBe(defaultTenonOffset(d, ids, t));
        expect(defaultTenonLength(d, ids, { ...t, setBack: 0 })).toBe(defaultTenonLength(d, ids, t));
      }
    }
  });

  it('a set-back Add refuses (off the legs, or a lone pair with no middle) gives the caps and the plain offset, as any refusing frame', () => {
    const d = table();
    const ids = front(d);
    expect(apronPlan(d, ids, { ...DOWELS, setBack: 1 / 2 })).toBe(APRON_SET_BACK_OFF_LEGS);
    expect(defaultLegDepth(d, ids, { top: 28, width: 4, thickness: 0.75, dowels: 2, diameter: 3 / 8, setBack: 1 / 2 })).toBe(1);
    const { tenonLength: _l, ...t } = TENONS;
    expect(defaultTenonOffset(d, ids, { ...t, setBack: 1 / 2 })).toBe(1 / 8);
    expect(defaultTenonLength(d, ids, { ...t, setBack: 1 / 2 })).toBe(1.25);
    // The LINKED table: centred, its legs' mates need the outside the other way (AT-SD10), so the default Offset is 0; under a
    // set-back Add refuses, the plain 1/8" as any refusing frame's. The only place the Offset's frame shows (Add refuses either way).
    const linked = linkedTableDocument(true);
    expect(defaultTenonOffset(linked, front(linked), t)).toBe(0);
    expect(defaultTenonOffset(linked, front(linked), { ...t, setBack: 1 / 2 })).toBe(1 / 8);
  });
});
