import { describe, expect, it } from 'vitest';
import type { Board, SloydDocument } from './types';
import { squareStoolDocument } from './stoolFixture';
import { flatDocument, worldParts } from './tree';
import { mapWorld } from './treeEdit';
import { refitPlan, rowsAgree, stretcherPlan, type RefitPlan } from './stretchers';
import { tenonsOf, withTenons } from './roundTenons';
import { seatedIn, tenonJoints } from './tenonJoints';
import { checkDesign } from './designCheck';
import { holeFaults } from './holeFaults';
import { boreEnds } from './legSockets';

// fu 1099 (a): a hand-typed taper on a rung's tenon. Before, Fit again re-bored the straight sockets and the tenon seated
// nothing (an overlap, the rung unsupported); now each socket is re-bored IN PLACE, reamed at the tenon's angle, its mouth
// the tenon's diameter where the axis crosses it (rounded to 1/64"), so the joint seats.
const NO = { width: null, depth: null, height: null, maxParts: 100 };
const kinds = (d: SloydDocument) => checkDesign(flatDocument(d), NO).map((v) => `${v.kind}:${v.parts.join(',')}`);
const part = (d: SloydDocument, n: string) => worldParts(d).find((b) => b.name === n)!;
const sockets = (d: SloydDocument) => ['Front right', 'Front left'].map((n) => part(d, n).holes.at(-1)!);

function stool(): { doc: SloydDocument; rungId: string } {
  const doc0 = squareStoolDocument();
  const p = stretcherPlan(doc0, [part(doc0, 'Front right').id, part(doc0, 'Front left').id], { height: 6, size: 1, diameter: 5 / 8 });
  if (typeof p === 'string') throw new Error(p);
  let doc: SloydDocument = { ...doc0, boards: [...doc0.boards, p.rung] };
  for (const e of p.legs) doc = mapWorld(doc, (w) => w.map((b) => (b.id === e.id ? { ...b, holes: e.holes } : b)));
  return { doc, rungId: p.rung.id };
}
const withTaper = (doc: SloydDocument, rungId: string, taper: (end: 'min' | 'max') => number | undefined) =>
  mapWorld(doc, (w) => w.map((b) => (b.id !== rungId ? b : withTenons(b, tenonsOf(b).map((t) => {
    const { taper: _t, ...rest } = t;
    const a = taper(t.end);
    return a === undefined ? rest : { ...rest, taper: a };
  })))));
function refit(doc: SloydDocument, rungId: string): SloydDocument {
  const p: RefitPlan | string = refitPlan(doc, rungId);
  if (typeof p === 'string') throw new Error(p);
  return mapWorld(doc, (w) => w.map((b) => {
    const r = p.rungs.find((e) => e.id === b.id);
    const l = p.legs.find((e) => e.id === b.id);
    return r || l ? { ...b, ...(r ? r.patch : {}), ...(l ? { holes: l.holes } : {}) } : b;
  }));
}
const rungOf = (d: SloydDocument, id: string) => worldParts(d).find((b) => b.id === id)!;

describe('Fit again with a tapered rung tenon (fu 1099 (a))', () => {
  const { doc, rungId } = stool();
  const straight = sockets(doc);
  const typed = withTaper(doc, rungId, () => 6);

  it('the measured case: typing the taper alone leaves the rung unseated (overlaps, unsupported)', () => {
    expect(kinds(doc)).toEqual([]);
    expect(kinds(typed)).toEqual(expect.arrayContaining(['overlap:Stretcher,Front right', 'overlap:Stretcher,Front left']));
  });
  it('Fit again re-bores each socket IN PLACE, reamed at 6°, its mouth 39/64" (5/8" less the taper to the face): both seat, the design is clean', () => {
    const after = refit(typed, rungId);
    const rows = sockets(after);
    expect(rows.map((r) => r.id)).toEqual(straight.map((r) => r.id));
    for (const r of rows) {
      expect(r.taper).toBe(6);
      expect(r.diameter).toBe(39 / 64);
    }
    const rung = rungOf(after, rungId);
    expect(tenonsOf(rung).map((t) => [t.diameter, t.taper])).toEqual([[5 / 8, 6], [5 / 8, 6]]);
    const legs = ['Front right', 'Front left'].map((n) => part(after, n));
    for (const [i, t] of tenonsOf(rung).entries()) expect(legs.some((l) => seatedIn(rung, t, l, l.holes.at(-1)!)), `tenon ${i}`).toBe(true);
    for (const l of legs) expect(holeFaults(l, l.holes.at(-1)!)).toEqual([]);
    expect(kinds(after)).toEqual([]);
    expect(tenonJoints(flatDocument(after)).filter((j) => flatDocument(after).boards[j.a]!.name === 'Stretcher')).toHaveLength(2);
  });
  it('the mouth is the tenon\'s diameter where the axis crosses it (within 1/128": the rounding)', () => {
    const after = refit(typed, rungId);
    const rung = rungOf(after, rungId);
    for (const l of ['Front right', 'Front left'].map((n) => part(after, n))) {
      const row = l.holes.at(-1)!;
      const [mouth] = boreEnds(l, row);
      const t = tenonsOf(rung).find((x) => seatedIn(rung, x, l, row))!;
      // The shoulder: a tenon length in from the rung's end (the rung's length includes its tenons); along world X.
      const shoulderX = t.end === 'min' ? rung.position[0] + t.length : rung.position[0] + rung.length - t.length;
      const dist = Math.abs(mouth[0] - shoulderX);
      expect(Math.abs(5 / 8 - 2 * dist * Math.tan((3 * Math.PI) / 180) - row.diameter)).toBeLessThanOrEqual(1 / 128 + 1e-12);
    }
  });
  it('a second Fit again changes nothing', () => {
    const once = refit(typed, rungId);
    const twice = refit(once, rungId);
    sockets(once).forEach((r, i) => expect(rowsAgree(r, sockets(twice)[i]!)).toBe(true));
    expect(rungOf(twice, rungId).length).toBe(rungOf(once, rungId).length);
  });
  it('the taper removed again: Fit again bores the straight 5/8" sockets back, in place', () => {
    const back = refit(withTaper(refit(typed, rungId), rungId, () => undefined), rungId);
    sockets(back).forEach((r, i) => {
      expect(r.id).toBe(straight[i]!.id);
      expect('taper' in r).toBe(false);
      expect(r.diameter).toBe(5 / 8);
    });
    expect(kinds(back)).toEqual([]);
  });
  it('one end tapered: only its socket is reamed', () => {
    const one = refit(withTaper(doc, rungId, (e) => (e === 'min' ? 6 : undefined)), rungId);
    const rung = rungOf(one, rungId);
    const minLeg = ['Front right', 'Front left'].map((n) => part(one, n)).find((l) => seatedIn(rung, tenonsOf(rung).find((t) => t.end === 'min')!, l, l.holes.at(-1)!))!;
    const otherLeg = ['Front right', 'Front left'].map((n) => part(one, n)).find((l) => l !== minLeg)!;
    expect(minLeg.holes.at(-1)!.taper).toBe(6);
    expect('taper' in otherLeg.holes.at(-1)!).toBe(false);
    expect(otherLeg.holes.at(-1)!.diameter).toBe(5 / 8);
    expect(kinds(one)).toEqual([]);
  });
});

describe('Add stretcher is unchanged (straight)', () => {
  it('a new rung\'s sockets carry no taper', () => {
    const { doc } = stool();
    for (const r of sockets(doc)) expect('taper' in r).toBe(false);
    expect((worldParts(doc).find((b: Board) => b.name === 'Stretcher')!.tenons ?? []).every((t) => t.taper === undefined)).toBe(true);
  });
});
