import { describe, expect, it } from 'vitest';
import { CURRENT_VERSION, createDocument, migrateDocument } from './document';

/*
 * The glue-up allowances (fu 557, hardware weight spec §1, §6; schema 53): `stock.glueWidth` / `stock.glueLength`, inches, defaulted
 * on load exactly as `kerf` is (absent, non-numeric or outside [0, 1) / [0, 12) → 1/8" / 1").
 */

const raw = (stock: unknown, version = CURRENT_VERSION) => JSON.parse(JSON.stringify({ ...createDocument('T'), version, stock }));

describe('schema 53: stock.glueWidth and stock.glueLength (fu 557)', () => {
  it('a new project carries the defaults, 1/8" and 1"', () => {
    expect(createDocument('T').stock).toEqual({ kerf: 0.125, glueWidth: 0.125, glueLength: 1 });
  });
  it('keeps typed allowances, 0 and just under each limit included', () => {
    expect(migrateDocument(raw({ kerf: 0.1, glueWidth: 0.25, glueLength: 3 })).stock).toEqual({ kerf: 0.1, glueWidth: 0.25, glueLength: 3 });
    expect(migrateDocument(raw({ kerf: 0.1, glueWidth: 0, glueLength: 0 })).stock).toEqual({ kerf: 0.1, glueWidth: 0, glueLength: 0 });
    expect(migrateDocument(raw({ kerf: 0.1, glueWidth: 0.999, glueLength: 11.999 })).stock).toEqual({ kerf: 0.1, glueWidth: 0.999, glueLength: 11.999 });
  });
  it('a v52 file (no allowances) loads with the defaults, its kerf kept', () => {
    expect(migrateDocument(raw({ kerf: 0.0625 }, 52)).stock).toEqual({ kerf: 0.0625, glueWidth: 0.125, glueLength: 1 });
  });
  it.each([-0.01, 1, 2, Number.NaN, '1/8', null, true])('a glue width of %j is defaulted, never clamped', (w) => {
    expect(migrateDocument(raw({ kerf: 0.125, glueWidth: w, glueLength: 2 })).stock).toEqual({ kerf: 0.125, glueWidth: 0.125, glueLength: 2 });
  });
  it.each([-1, 12, 40, Number.POSITIVE_INFINITY, '1', null])('a glue length of %j is defaulted, never clamped', (l) => {
    expect(migrateDocument(raw({ kerf: 0.125, glueWidth: 0.25, glueLength: l })).stock).toEqual({ kerf: 0.125, glueWidth: 0.25, glueLength: 1 });
  });
  it('a stock that is not an object defaults all three', () => {
    expect(migrateDocument(raw([0.1, 0.2, 3])).stock).toEqual({ kerf: 0.125, glueWidth: 0.125, glueLength: 1 });
  });
  it('a file newer than this build is refused', () => {
    expect(CURRENT_VERSION).toBe(53);
    expect(() => migrateDocument(raw({ kerf: 0.125 }, 54))).toThrow(/newer version of Sloyd/i);
  });
});

