import { createBoard } from './document';
import type { Dimension, RectTenon } from './types';
import { RECT_TENON_FIELDS, copyRectTenon, hasRectTenons, lowerRectTenons, mirrorRectTenons, rectTenonAt, rectTenonValues, rectTenonsOf, sameRectTenon, withRectTenons } from './rectTenons';

const DIMS: Dimension[] = ['length', 'width', 'thickness'];
const lo: RectTenon = { id: 'r1', end: 'min', length: 1, width: 2, widthFrom: 'min', widthInset: 0.25, thickness: 0.25, thicknessFrom: 'max', thicknessInset: 0.5 };
const hi: RectTenon = { id: 'r2', end: 'max', length: 1.25, width: 1.5, widthFrom: 'max', widthInset: 0.125, thickness: 0.25, thicknessFrom: 'min', thicknessInset: 0.25 };

describe('rect tenons: the stored form (apron tenons spec §3.1)', () => {
  it('lists every field but id in the table', () => {
    expect(Object.keys(RECT_TENON_FIELDS).sort()).toEqual(['end', 'length', 'thickness', 'thicknessFrom', 'thicknessInset', 'width', 'widthFrom', 'widthInset']);
  });
  it('a part with no key reads as none', () => {
    const b = createBoard({ name: 'Leg' });
    expect('rectTenons' in b).toBe(false);
    expect(rectTenonsOf(b)).toEqual([]);
    expect(hasRectTenons(b)).toBe(false);
  });
  it('withRectTenons(b, []) has no key, and orders min first', () => {
    const b = withRectTenons(createBoard({ name: 'Leg' }), [hi, lo]);
    expect(b.rectTenons!.map((t) => t.end)).toEqual(['min', 'max']);
    expect(rectTenonAt(b, 'max')).toBe(hi);
    const bare = withRectTenons(b, []);
    expect('rectTenons' in bare).toBe(false);
    expect('rectTenons' in withRectTenons(createBoard({ name: 'Leg' }), [])).toBe(false);
  });
  it('sameRectTenon tells apart every field, ignores id, and copies are distinct objects', () => {
    expect(sameRectTenon(lo, { ...lo, id: 'z' } as RectTenon)).toBe(true);
    for (const k of Object.keys(RECT_TENON_FIELDS) as (keyof typeof RECT_TENON_FIELDS)[]) {
      const changed = { ...lo, [k]: typeof lo[k] === 'number' ? (lo[k] as number) + 1 : lo[k] === 'min' ? 'max' : 'min' } as RectTenon;
      expect(sameRectTenon(lo, changed), k).toBe(false);
    }
    expect(copyRectTenon(lo)).not.toBe(lo);
    expect(rectTenonValues(lo)).toBe(rectTenonValues(copyRectTenon(lo)));
  });
});

describe('rect tenons: mirrors (apron tenons spec §3.1, inv 44)', () => {
  it('mirror along each dimension is its own inverse, exactly', () => {
    for (const d of DIMS) {
      const m = mirrorRectTenons([lo, hi], d);
      expect(m, d).not.toEqual([lo, hi]);
      expect(mirrorRectTenons(m, d), d).toEqual([lo, hi]);
    }
  });
  it('the length mirror swaps ends and re-sorts; width and thickness flip only their own flag', () => {
    const m = mirrorRectTenons([lo, hi], 'length');
    expect(m.map((t) => [t.id, t.end])).toEqual([['r2', 'min'], ['r1', 'max']]);
    expect(mirrorRectTenons([lo], 'width')[0]).toEqual({ ...lo, widthFrom: 'max' });
    expect(mirrorRectTenons([lo], 'thickness')[0]).toEqual({ ...lo, thicknessFrom: 'min' });
  });
  it('an empty list comes back as the same array', () => {
    const e: RectTenon[] = [];
    for (const d of DIMS) expect(mirrorRectTenons(e, d)).toBe(e);
  });
  it('lowerRectTenons returns the stored array when nothing changed', () => {
    const stored = [lo, hi];
    for (const d of DIMS) expect(lowerRectTenons(stored, { rectTenons: mirrorRectTenons(stored, d) }, d).rectTenons, d).toBe(stored);
  });
  it('lowerRectTenons maps an edited draft back through the mirror, and a draft with none adds no key', () => {
    const stored = [lo];
    const draft = { rectTenons: mirrorRectTenons([{ ...lo, length: 2 }], 'width') };
    expect(lowerRectTenons(stored, draft, 'width').rectTenons).toEqual([{ ...lo, length: 2 }]);
    expect('rectTenons' in lowerRectTenons(stored, {}, 'width')).toBe(false);
    expect('rectTenons' in lowerRectTenons(stored, { rectTenons: [] }, 'width')).toBe(false);
  });
});
