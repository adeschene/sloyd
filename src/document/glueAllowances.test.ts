import { describe, expect, it } from 'vitest';
import { CURRENT_VERSION, createBoard, createDocument, migrateDocument } from './document';
import { buildPurchase, defaultShop, gluePlan, type GluePlan, type StockBoard } from './purchase';
import { buildCutList } from './cutlist';
import { IMPERIAL } from '../units/length';
import type { Board, FlatDocument } from './types';
import { useStore } from '../store/store';

/*
 * The glue-up allowances (fu 557, hardware weight spec §1, §6; schema 53): `stock.glueWidth` / `stock.glueLength`, inches, defaulted
 * on load exactly as `kerf` is (absent, non-numeric or outside [0, 1) / [0, 12) → 1/8" / 1").
 */

const raw = (stock: unknown, version = CURRENT_VERSION) => JSON.parse(JSON.stringify({ ...createDocument('T'), version, stock }));

describe('schema 53: stock.glueWidth and stock.glueLength (fu 557)', () => {
  it('a new project carries the defaults, 1/8" and 1"', () => {
    expect(createDocument('T').stock).toEqual({ kerf: 0.125, glueWidth: 0.125, glueLength: 1, proud: 0 });
  });
  it('keeps typed allowances, 0 and just under each limit included', () => {
    expect(migrateDocument(raw({ kerf: 0.1, glueWidth: 0.25, glueLength: 3 })).stock).toEqual({ kerf: 0.1, glueWidth: 0.25, glueLength: 3, proud: 0 });
    expect(migrateDocument(raw({ kerf: 0.1, glueWidth: 0, glueLength: 0 })).stock).toEqual({ kerf: 0.1, glueWidth: 0, glueLength: 0, proud: 0 });
    expect(migrateDocument(raw({ kerf: 0.1, glueWidth: 0.999, glueLength: 11.999 })).stock).toEqual({ kerf: 0.1, glueWidth: 0.999, glueLength: 11.999, proud: 0 });
  });
  it('a v52 file (no allowances) loads with the defaults, its kerf kept', () => {
    expect(migrateDocument(raw({ kerf: 0.0625 }, 52)).stock).toEqual({ kerf: 0.0625, glueWidth: 0.125, glueLength: 1, proud: 0 });
  });
  it.each([-0.01, 1, 2, Number.NaN, '1/8', null, true])('a glue width of %j is defaulted, never clamped', (w) => {
    expect(migrateDocument(raw({ kerf: 0.125, glueWidth: w, glueLength: 2 })).stock).toEqual({ kerf: 0.125, glueWidth: 0.125, glueLength: 2, proud: 0 });
  });
  it.each([-1, 12, 40, Number.POSITIVE_INFINITY, '1', null])('a glue length of %j is defaulted, never clamped', (l) => {
    expect(migrateDocument(raw({ kerf: 0.125, glueWidth: 0.25, glueLength: l })).stock).toEqual({ kerf: 0.125, glueWidth: 0.25, glueLength: 1, proud: 0 });
  });
  it('a stock that is not an object defaults all three', () => {
    expect(migrateDocument(raw([0.1, 0.2, 3])).stock).toEqual({ kerf: 0.125, glueWidth: 0.125, glueLength: 1, proud: 0 });
  });
  it('a file newer than this build is refused', () => {
    expect(CURRENT_VERSION).toBe(87);
    expect(() => migrateDocument(raw({ kerf: 0.125 }, 88))).toThrow(/newer version of Sloyd/i);
  });
});

const pine = (id: string, length: number, width: number) => createBoard({ id, name: id, material: 'pine', length, width, thickness: 0.75 });
const docOf = (boards: Board[], glue: { glueWidth: number; glueLength: number }): FlatDocument => ({ ...createDocument('T'), stock: { ...createDocument('T').stock, ...glue }, boards });
const buy = (doc: FlatDocument, stock?: StockBoard[]) => {
  const shop = defaultShop();
  const s = stock ? { ...shop, materials: { ...shop.materials, pine: { mode: 'piece' as const, stock } } } : shop;
  return buildPurchase(doc, buildCutList(doc), s);
};
const size = (id: string, thickness: number, width: number, length: number): StockBoard => ({ id, thickness, width, length, price: null });

describe('gluePlan reads the project\'s allowances (fu 557)', () => {
  it('a typed width and length allowance change each strip\'s size, exactly', () => {
    const stock = [size('W', 0.75, 11.25, 96)];
    const before = gluePlan(pine('Top', 40, 22), stock, IMPERIAL, { glueWidth: 0.125, glueLength: 1 }) as GluePlan;
    expect(before.strips.map((s) => [s.width, s.length])).toEqual([[11.125, 41], [11.125, 41]]);
    const after = gluePlan(pine('Top', 40, 22), stock, IMPERIAL, { glueWidth: 0.25, glueLength: 2 }) as GluePlan;
    expect(after.strips.map((s) => [s.width, s.length])).toEqual([[11.25, 42], [11.25, 42]]);
  });
  it('a wider allowance can take a third strip (22/2 + 3/8 > 11-1/4)', () => {
    const g = gluePlan(pine('Top', 40, 22), [size('W', 0.75, 11.25, 96)], IMPERIAL, { glueWidth: 0.375, glueLength: 1 }) as GluePlan;
    expect(g.strips).toHaveLength(3);
  });
  it('a zero allowance is honoured, not defaulted', () => {
    const g = gluePlan(pine('Top', 40, 22), [size('W', 0.75, 11.25, 96)], IMPERIAL, { glueWidth: 0, glueLength: 0 }) as GluePlan;
    expect(g.strips.map((s) => [s.width, s.length])).toEqual([[11, 40], [11, 40]]);
  });
  it('Buying\'s glue-up note prints the document\'s strips', () => {
    const p = buy(docOf([pine('Top', 40, 22)], { glueWidth: 0.25, glueLength: 2 }));
    expect(p.entries[0]!.notes).toEqual(['Top (3/4" × 22" × 40"): glue up from 2 strips, 3/4" × 11-1/4" × 42" — no pine stock is 22" wide']);
  });
  it('the `too long to glue up` note says the document\'s length allowance', () => {
    // 94" + 1" fits a 96" board; + 2-1/2" does not.
    const stock = [size('G', 0.75, 11.25, 96)];
    expect(buy(docOf([pine('p', 94, 20)], { glueWidth: 0.125, glueLength: 1 }), stock).entries[0]!.notes[0]).toContain('glue up from 2 strips');
    expect(buy(docOf([pine('p', 94, 20)], { glueWidth: 0.125, glueLength: 2.5 }), stock).entries[0]!.notes)
      .toEqual(['p (3/4" × 20" × 94") fits no pine stock — too wide, and too long to glue up (strips need 2-1/2" to trim)']);
  });
});

describe('setGlueWidth / setGlueLength (fu 557)', () => {
  const s = () => useStore.getState();
  it('writes each as one undoable edit', () => {
    s().replaceDocument(createDocument('Glue'));
    s().setGlueWidth(0.25);
    s().setGlueLength(3);
    expect(s().doc.stock).toEqual({ kerf: 0.125, glueWidth: 0.25, glueLength: 3, proud: 0 });
    s().undo();
    expect(s().doc.stock).toEqual({ kerf: 0.125, glueWidth: 0.25, glueLength: 1, proud: 0 });
    s().undo();
    expect(s().doc.stock).toEqual({ kerf: 0.125, glueWidth: 0.125, glueLength: 1, proud: 0 });
  });
  it('pushes no entry for the value it already has', () => {
    s().replaceDocument(createDocument('Glue'));
    s().setGlueWidth(0.125);
    s().setGlueLength(1);
    expect(s().canUndo()).toBe(false);
  });
  it('keeps 0 and just under each limit', () => {
    s().replaceDocument(createDocument('Glue'));
    s().setGlueWidth(0);
    s().setGlueLength(11.99);
    expect(s().doc.stock).toMatchObject({ glueWidth: 0, glueLength: 11.99 });
  });
  it.each([-0.01, 1, 2, Number.NaN, Number.POSITIVE_INFINITY])('refuses a width of %f, which the loader would not keep', (v) => {
    s().replaceDocument(createDocument('Glue'));
    s().setGlueWidth(v);
    expect(s().doc.stock.glueWidth).toBe(0.125);
    expect(s().canUndo()).toBe(false);
  });
  it.each([-1, 12, 20, Number.NaN, Number.NEGATIVE_INFINITY])('refuses a length of %f, which the loader would not keep', (v) => {
    s().replaceDocument(createDocument('Glue'));
    s().setGlueLength(v);
    expect(s().doc.stock.glueLength).toBe(1);
    expect(s().canUndo()).toBe(false);
  });
});
