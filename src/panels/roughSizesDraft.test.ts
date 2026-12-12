import { describe, expect, it } from 'vitest';
import { STANDARD_SURFACING } from '../document/purchase';
import { parseRoughDrafts, storedSurfacing, toRoughDrafts } from './roughSizesDraft';

const drafts = () => toRoughDrafts(STANDARD_SURFACING);

describe('toRoughDrafts', () => {
  it('shows each size in inches (ruling P1) and remembers what it showed', () => {
    const d = drafts();
    expect(d).toHaveLength(7);
    expect(d[0]).toMatchObject({ tally: '1"', surfaced: '13/16"' });
    expect(new Set(d.map((x) => x.id)).size).toBe(7);
  });
});

describe('parseRoughDrafts', () => {
  it('an untouched table parses back exactly', () => {
    expect(parseRoughDrafts(drafts())).toEqual({ rows: STANDARD_SURFACING.map((r) => ({ ...r })) });
  });
  it('a typed size parses as inches, and the rows come back sorted by bought thickness', () => {
    const d = [...drafts(), { id: 'n1', tally: '1-3/4', surfaced: '1 1/2' }];
    const r = parseRoughDrafts([d[7]!, ...d.slice(0, 7)]);
    expect('rows' in r && r.rows.map((x) => x.tally)).toEqual([1, 1.25, 1.5, 1.75, 2, 2.5, 3, 4]);
    expect('rows' in r && r.rows[3]).toEqual({ tally: 1.75, surfaced: 1.5 });
  });
  it('a field that does not parse, or is not positive, is invalid (by draft id and field)', () => {
    const d = drafts();
    d[0] = { ...d[0]!, surfaced: 'abc' };
    d[1] = { ...d[1]!, tally: '0' };
    const r = parseRoughDrafts(d);
    expect(r).toEqual({ invalid: new Set([`${d[0]!.id}:surfaced`, `${d[1]!.id}:tally`]) });
  });
  it('a table that breaks the rule is refused with its message', () => {
    const d = drafts();
    d[0] = { ...d[0]!, surfaced: '1' };
    expect(parseRoughDrafts(d)).toEqual({ refused: 'Each planed thickness must be less than its bought thickness.' });
    expect(parseRoughDrafts([])).toEqual({ refused: 'Keep at least one rough size.' });
  });
});

describe('storedSurfacing (what a Save writes)', () => {
  it('the standard table is written as nothing', () => {
    expect(storedSurfacing(STANDARD_SURFACING.map((r) => ({ ...r })))).toBeUndefined();
  });
  it('any other table is written as is', () => {
    const t = [{ tally: 1, surfaced: 0.75 }];
    expect(storedSurfacing(t)).toEqual(t);
    expect(storedSurfacing(STANDARD_SURFACING.slice(0, 6).map((r) => ({ ...r })))).toHaveLength(6);
  });
});
