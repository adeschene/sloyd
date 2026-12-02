import { describe, expect, it } from 'vitest';
import { createBoard, createDocument, CURRENT_VERSION, DocumentError, migrateDocument } from './document';
import type { Board, RectTenon } from './types';
import { sameRectTenon } from './rectTenons';

/*
 * Round-edged cut tenons (fu 926, spec `2026-12-02-sloyd-round-cut-tenons-design.md`): a rect tenon's `ends: 'round'` (schema 49).
 */
const T: RectTenon = { id: 't1', end: 'max', length: 1, width: 2, widthFrom: 'min', widthInset: 0.25, thickness: 0.25, thicknessFrom: 'min', thicknessInset: 0.25 };
const R: RectTenon = { ...T, ends: 'round' };
const rail = (t: RectTenon | Record<string, unknown>): Board => ({ ...createBoard({ id: 'r', name: 'Rail', length: 10, width: 2.5, thickness: 0.75 }), rectTenons: [t as RectTenon] });
const load = (b: Board) => migrateDocument(JSON.parse(JSON.stringify({ ...createDocument('Round tenons'), boards: [b] })));
const tenonOf = (d: { boards: Board[] }) => d.boards[0]!.rectTenons;

describe('the stored key (fu 926)', () => {
  it('loader keeps ends round', () => {
    expect(tenonOf(load(rail(R)))![0]!.ends).toBe('round');
  });
  it('loader drops a bad ends', () => {
    const d = load(rail({ ...T, ends: 'square' }));
    expect(d.boards).toHaveLength(1);
    expect(tenonOf(d)).toBeUndefined();
  });
  it('loader drops round with a haunch', () => {
    expect(tenonOf(load(rail({ ...R, haunchFrom: 'max', haunchInset: 0, haunchLength: 0.25 })))).toBeUndefined();
  });
  it('an ends-free tenon is byte for byte', () => {
    const t = tenonOf(load(rail(T)))![0]!;
    expect('ends' in t).toBe(false);
    expect(JSON.stringify(t)).toBe(JSON.stringify({ ...T }));
  });
  it('the schema is 49 and a newer file is refused', () => {
    expect(CURRENT_VERSION).toBe(49);
    expect(() => migrateDocument({ ...createDocument('x'), version: 50 })).toThrow(DocumentError);
  });
  it('links keep round apart (Review Focus 1)', () => {
    expect(sameRectTenon(R, T)).toBe(false);
    expect(sameRectTenon(R, { ...R, id: 'x' })).toBe(true);
  });
});
