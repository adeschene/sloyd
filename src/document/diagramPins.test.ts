import { describe, expect, it } from 'vitest';
import { IMPERIAL } from '../units/length';
import { createBoard } from './document';
import { buildDiagrams, type DiagramView } from './diagram';
import { pinHoles } from './drawbore';
import { builtRectTenons } from './rectTenons';
import type { AngleCut, Board, HoleRow, Mortise, RectTenon } from './types';

// fu 1105 (diagram pins spec §4): a drawn drawbore pin bore (`pinHoles`) is drawn on the part diagram as a hole row's bore is,
// opening its entry face's view, with no note. Fixtures as `drawborePins.test.ts`'.

/** Apron 10 × 3 × 3/4, a 1"-long 2 × 1/4 tenon at its max end: section width [0.5, 2.5], thickness [0.25, 0.5], shoulder x 9.
 *  Pinned 1/4" at 1/2" from the shoulder: bore centre (9.5, 1.5, 0.25), along the thickness, through the tenon (1/4"). */
const TENON: RectTenon = { id: 't', end: 'max', length: 1, width: 2, widthFrom: 'min', widthInset: 0.5, thickness: 0.25, thicknessFrom: 'min', thicknessInset: 0.25 };
const PIN = { pinDiameter: 0.25, pinAt: 0.5 };
const apron = (t: Partial<RectTenon> = {}, over: Partial<Board> = {}) =>
  createBoard({ name: 'Apron', length: 10, width: 3, thickness: 0.75, rectTenons: [{ ...TENON, ...t }], ...over });

/** Leg 20 × 1-1/2 × 1-1/2, a 2 × 1/4 × 1 mortise in its width-min face at length 10; its pin bores along the thickness from
 *  `pinFrom`, right through (1-1/2"), at width 1/2 (pinAt in from the mouth). */
const MORTISE: Mortise = { id: 'm', face: 'width', from: 'min', along: 'length', alongFrom: 'min', station: 10, acrossFrom: 'min', inset: 0.75, long: 2, short: 0.25, depth: 1 };
const MPIN = { pinDiameter: 0.25, pinAt: 0.5, pinFrom: 'min' as const };
const leg = (m: Partial<Mortise> = {}, more: Mortise[] = []) =>
  createBoard({ name: 'Leg', length: 20, width: 1.5, thickness: 1.5, mortises: [{ ...MORTISE, ...m } as Mortise, ...more] });

const views = (b: Board) => buildDiagrams(b, IMPERIAL);
const view = (b: Board, key: string): DiagramView => {
  const v = views(b).find((x) => x.key === key);
  expect(v, key).toBeDefined();
  return v!;
};
const pinRows = (vs: DiagramView[]) => vs.flatMap((v) => [...v.holes, ...v.holeSides].map((x) => x.row)).filter((r) => r.startsWith('pin:'));

describe('drawbore pins on the part diagram (fu 1105)', () => {
  it('a tenon pin: a circle on the thickness view, a through box in the end view, no note', () => {
    const b = apron(PIN);
    expect(views(b).map((v) => v.key)).toEqual(['length|max', 'thickness|min']);
    const t = view(b, 'thickness|min');
    expect(t.holes).toEqual([{ row: 'pin:t', index: 0, h: 9.5, v: 1.5, r: 0.125 }]);
    expect(t.holeNotes).toEqual([]);
    const e = view(b, 'length|max');
    expect(e.holeSides).toHaveLength(1);
    const s = e.holeSides[0]!;
    expect(s).toMatchObject({ row: 'pin:t', index: 0, axis: 'v', bottomAt: null });
    expect(s.h[0]).toBeCloseTo(1.375, 12);
    expect(s.h[1]).toBeCloseTo(1.625, 12);
    expect(s.v[0]).toBeCloseTo(0.25, 12);
    expect(s.v[1]).toBeCloseTo(0.5, 12);
  });

  it('a mortise pin opens the view of the face it is bored from', () => {
    expect(views(leg()).map((v) => v.key)).toEqual(['width|min']);
    const b = leg(MPIN);
    expect(views(b).map((v) => v.key)).toEqual(['width|min', 'thickness|min']);
    expect(view(b, 'thickness|min').holes).toEqual([{ row: 'pin:m', index: 0, h: 10, v: 0.5, r: 0.125 }]);
    const s = view(b, 'width|min').holeSides;
    expect(s).toHaveLength(1);
    expect(s[0]).toMatchObject({ row: 'pin:m', index: 0, axis: 'v', bottomAt: null });
    expect(s[0]!.h[0]).toBeCloseTo(9.875, 12);
    expect(s[0]!.h[1]).toBeCloseTo(10.125, 12);
    expect(s[0]!.v).toEqual([0, 1.5]);
  });

  it('a pin bored from the max side opens the max view', () => {
    expect(views(leg({ ...MPIN, pinFrom: 'max' })).map((v) => v.key)).toEqual(['width|min', 'thickness|max']);
  });

  it('a pair draws two circles, its spacing apart', () => {
    const b = leg({ ...MPIN, pinSpacing: 0.75 });
    expect(pinHoles(b)).toHaveLength(2);
    const c = view(b, 'thickness|min').holes;
    expect(c.map((x) => x.index)).toEqual([0, 1]);
    expect(c.map((x) => x.h).sort((p, q) => p - q)).toEqual([9.625, 10.375]);
    expect(view(b, 'width|min').holeSides).toHaveLength(2);
  });

  it('a stopped mortise pin draws a blind box', () => {
    const b = leg({ ...MPIN, pinDepth: 1.25 });   // past the far wall (7/8) by more than the skin, short of the far face
    expect(pinHoles(b)).toHaveLength(1);
    const s = view(b, 'width|min').holeSides[0]!;
    expect(s.v).toEqual([0, 1.25]);
    expect(s.bottomAt).toBe('vmax');
  });

  it('a corner leg: each mortise\'s pin opens its own face\'s view', () => {
    const second: Mortise = { id: 'n', face: 'thickness', from: 'min', along: 'length', alongFrom: 'min', station: 5, acrossFrom: 'min', inset: 0.75, long: 2, short: 0.25, depth: 1,
      pinDiameter: 0.25, pinAt: 0.5, pinFrom: 'max' };
    const b = leg({ ...MPIN, pinFrom: 'max' }, [second]);
    expect(pinHoles(b)).toHaveLength(2);
    const vs = views(b);
    expect(vs.map((v) => v.key)).toEqual(['width|min', 'width|max', 'thickness|min', 'thickness|max']);   // the final (face, from) order
    expect(view(b, 'thickness|max').holes.map((x) => x.row)).toEqual(['pin:m']);
    expect(view(b, 'width|max').holes.map((x) => x.row)).toEqual(['pin:n']);
  });

  // A regression guard, not a proof (final review): `cutEntry` takes only a blind bore on the length axis, so no pin reaches the
  // slid-ellipse branch today; this pins the plain circle should that change.
  it('a pin on a mitred tenon end is a plain circle, not a slid cut-entry ellipse', () => {
    const miter: AngleCut = { id: 'a', kind: 'miter', face: 'length', from: 'max', along: 'width', alongFrom: 'min', points: [[0, 0], [3, 0.5]] };
    const b = apron(PIN, { angleCuts: [miter] });
    expect(builtRectTenons(b)).toHaveLength(1);
    const [h] = pinHoles(b);
    expect(h).toBeDefined();
    const c = view(b, 'thickness|min').holes.filter((x) => x.row === 'pin:t');
    expect(c).toHaveLength(1);
    expect(c[0]).toEqual({ row: 'pin:t', index: 0, h: h!.centre[0], v: h!.centre[1], r: 0.125 });
  });

  // A regression guard (final review): `openNotch` needs `h.open`, which no pin carries.
  it('a round-ended tenon\'s pin is never drawn as an open notch', () => {
    const b = apron({ ...PIN, ends: 'round' });
    expect(pinHoles(b)).toHaveLength(1);
    const c = view(b, 'thickness|min').holes;
    expect(c).toHaveLength(1);
    expect('open' in c[0]!).toBe(false);
  });

  it('a part with hole rows keeps their notes; the pin adds none', () => {
    const bore: HoleRow = { id: 'h', face: 'width', from: 'min', diameter: 0.25, depth: 'through', along: 'length', alongFrom: 'min',
      station: 4, count: 1, pitch: 0, acrossFrom: 'min', inset: 0.375 };
    const plain = views(apron({}, { holes: [bore] }));
    const pinned = views(apron(PIN, { holes: [bore] }));
    // The pin opens its own thickness view (the bore's width view stood in for the tenon's side view); every view's notes
    // are the row's.
    expect(pinned.map((v) => v.key)).toEqual(['length|max', 'width|min', 'thickness|min']);
    expect(plain.map((v) => v.key)).toEqual(['length|max', 'width|min']);
    for (const v of plain) expect(pinned.find((x) => x.key === v.key)!.holeNotes).toEqual(v.holeNotes);
    // The new view draws the row's depth box, so it carries the row's note (a row's rule), and only that.
    expect(pinned.find((x) => x.key === 'thickness|min')!.holeNotes.map((n) => n.row)).toEqual(['h']);
    expect(pinned.flatMap((v) => v.holeNotes.map((n) => n.row))).not.toContain('pin:t');
    expect(pinRows(pinned).length).toBeGreaterThan(0);
  });

  it('a faulted pin draws nothing and opens nothing', () => {
    const faulted = leg({ ...MPIN, pinAt: 0.05 });
    expect(pinHoles(faulted)).toEqual([]);
    expect(views(faulted).map((v) => v.key)).toEqual(['width|min']);
    expect(pinRows(views(faulted))).toEqual([]);
    const t = apron({ pinDiameter: 0.25, pinAt: 0.125 });
    expect(pinHoles(t)).toEqual([]);
    expect(pinRows(views(t))).toEqual([]);
  });

  it('an unpinned part draws no pin and keeps its views', () => {
    expect(pinRows(views(apron()))).toEqual([]);
    expect(views(apron()).map((v) => v.key)).toEqual(['length|max', 'thickness|min']);
    expect(pinRows(views(leg()))).toEqual([]);
  });
});
