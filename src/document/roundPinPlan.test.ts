import { describe, expect, it } from 'vitest';
import { IMPERIAL } from '../units/length';
import { createBoard, createDocument, flatDocument, migrateDocument } from './document';
import { SHARED_KEYS } from './links';
import { roundPin, tenonJoints } from './tenonJoints';
import { defaultRoundPin, roundPinPlan, roundPinView, suggestedRoundPin, type RoundPinSpec } from './roundPinPlan';
import { roundPinDrawBound, ROUND_PIN_NOT_SEATED, ROUND_PIN_PEG_NOT_SOLID, ROUND_PIN_SHARED_SOCKET, ROUND_PIN_REAMED_DRAW, roundPinRefused } from './tenonText';
import { roundPinFaultText } from './tenonText';
import { socketPinFaultText } from './holeText';
import type { HoleRow, RoundTenon, Shape, SloydDocument, StoredBoard } from './types';

// fu 1099 (d), round pins spec R7: the authoring plan, the closure over shared storage, the sides and the default.

// ---- One joint: the post and rung of roundPins.joint.test.ts (the socket in the post's length-max end, the rung beyond it).
const ROW: HoleRow = {
  id: 's', face: 'length', from: 'max', diameter: 1, depth: 1.5, along: 'width', alongFrom: 'min', station: 1,
  count: 1, pitch: 0, acrossFrom: 'min', inset: 1,
};
const T: RoundTenon = { id: 't', end: 'min', diameter: 1, length: 1.25 };
const pair = (row: Partial<HoleRow> = {}, t: Partial<RoundTenon> = {}, postLength = 20): SloydDocument => migrateDocument({
  ...createDocument('Pair'),
  boards: [
    createBoard({ id: 'post', name: 'Post', length: postLength, width: 2, thickness: 2, position: [0, 0, 0], holes: [{ ...ROW, ...row }] }),
    createBoard({ id: 'rung', name: 'Rung', length: 10, width: 2, thickness: 2, position: [postLength - 1.25, 0, 0], tenons: [{ ...T, ...t }] }),
  ],
});
const SPEC: RoundPinSpec = { diameter: 0.25, at: 0.5, draw: 0, across: 'width', from: 'min' };
const partOf = (d: SloydDocument, id: string) => flatDocument(d).boards.find((b) => b.id === id)!;
const stateOf = (d: SloydDocument) => {
  const f = flatDocument(d);
  return tenonJoints(f).map((j) => {
    const a = f.boards[j.a]!, b = f.boards[j.b]!;
    return roundPin(a, a.tenons!.find((t) => t.id === j.tenon)!, b, b.holes.find((r) => r.id === j.row)!);
  });
};
const plan = (d: SloydDocument, spec: RoundPinSpec | null, partId = 'rung', tenonId = 't') => {
  const p = roundPinPlan(d, partId, tenonId, spec);
  if (typeof p !== 'object' || p === null) throw new Error(String(p));
  return p;
};

describe('roundPinPlan on one joint (spec R7)', () => {
  it('pins both halves: the socket as picked, the tenon worked out through the world', () => {
    const d = plan(pair(), SPEC);
    expect(partOf(d, 'post').holes[0]).toMatchObject({ pinDiameter: 0.25, pinAt: 0.5, pinAcross: 'width', pinFrom: 'min' });
    expect(partOf(d, 'rung').tenons![0]).toMatchObject({ pinDiameter: 0.25, pinAt: 0.5, pinAcross: 'width' });
    expect(stateOf(d)).toEqual([{ state: 'pinned' }]);
  });

  it('a draw moves the tenon\'s bore toward its shoulder', () => {
    const d = plan(pair(), { ...SPEC, draw: 1 / 16 });
    expect(partOf(d, 'rung').tenons![0]!.pinAt).toBeCloseTo(0.4375, 12);
    expect(stateOf(d)[0]?.state).toBe('drawbored');
  });

  it('clearing unpins both halves; a no-op returns the same document', () => {
    const d = plan(pair(), SPEC);
    const c = plan(d, null);
    expect(partOf(c, 'post').holes[0]!.pinDiameter).toBeUndefined();
    expect(partOf(c, 'rung').tenons![0]!.pinDiameter).toBeUndefined();
    expect(roundPinPlan(d, 'rung', 't', SPEC)).toBe(d);
  });

  it('refusals: not seated, a draw on a reamed joint, an added fault', () => {
    const off = migrateDocument({ ...pair(), boards: pair().boards.map((b) => (b.id === 'rung' ? { ...b, position: [30, 0, 0] } : b)) });
    expect(roundPinPlan(off, 'rung', 't', SPEC)).toBe(ROUND_PIN_NOT_SEATED);
    expect(roundPinPlan(pair({ taper: 6 }, { taper: 6 }), 'rung', 't', { ...SPEC, draw: 1 / 16 })).toBe(roundPinRefused('Rung', ROUND_PIN_REAMED_DRAW));
    expect(roundPinPlan(pair(), 'rung', 't', { ...SPEC, at: 1.2 })).toBe(roundPinRefused('Rung', roundPinFaultText('leaves-tenon')));
    expect(roundPinPlan(pair(), 'rung', 'nope', SPEC)).toBeNull();
  });

  it('a draw past 1/8" or below 0 refuses with the bound\'s own words', () => {
    expect(roundPinPlan(pair(), 'rung', 't', { ...SPEC, draw: -1 / 16 })).toBe(roundPinRefused('Rung', roundPinDrawBound(1 / 8, IMPERIAL)));
    expect(roundPinPlan(pair(), 'rung', 't', { ...SPEC, draw: 3 / 16 })).toBe(roundPinRefused('Rung', roundPinDrawBound(1 / 8, IMPERIAL)));
    expect(typeof roundPinPlan(pair(), 'rung', 't', { ...SPEC, draw: 1 / 8 })).toBe('object');
  });

  it('a through socket entered from its far face: `at` is from THAT face, the row stores it from its own mouth (Review Focus 2)', () => {
    const d0 = pair({ from: 'min', depth: 'through' }, {}, 3);
    const d = plan(d0, SPEC);
    expect(partOf(d, 'post').holes[0]!.pinAt).toBeCloseTo(2.5, 12);
    expect(stateOf(d)).toEqual([{ state: 'pinned' }]);
    expect(roundPinView(d, 'rung', 't')?.stored).toEqual({ ...SPEC, at: expect.closeTo(0.5, 12) });
  });

  it('two tenons seated from both ends of one through socket: refused with words that say the socket is shared (fu 1110 (b))', () => {
    const d0 = pair({ from: 'min', depth: 'through' }, {}, 3);
    const other = createBoard({ id: 'rung2', name: 'Rung 2', length: 10, width: 2, thickness: 2, position: [-8.75, 0, 0], tenons: [{ ...T, id: 't2', end: 'max' }] });
    const d = migrateDocument({ ...d0, boards: [...d0.boards, other] });
    expect(tenonJoints(flatDocument(d))).toHaveLength(2);
    expect(roundPinPlan(d, 'rung', 't', SPEC)).toBe(roundPinRefused('Rung', ROUND_PIN_SHARED_SOCKET('Rung 2')));
    expect(roundPinPlan(d, 'rung2', 't2', SPEC)).toBe(roundPinRefused('Rung 2', ROUND_PIN_SHARED_SOCKET('Rung')));
  });

  it('sides: every side square to the socket, the shortest bore first; each offers its stop (fu 1106 spec §2: Stopped on EVERY round socket pin)', () => {
    // The 1" socket is centred 1-1/2" into the 3" width and 1" into the 2" thickness: the far wall + the 1/4" pin + 1/16".
    const d = migrateDocument({ ...pair(), boards: pair().boards.map((b) => (b.id === 'post' ? { ...b, width: 3, holes: [{ ...ROW, station: 1.5 }] } : b.id === 'rung' ? { ...b, width: 3 } : b)) });
    expect(roundPinView(d, 'rung', 't')?.sides).toEqual([
      { across: 'thickness', from: 'min', length: 2, stoppedLength: 1.8125 }, { across: 'thickness', from: 'max', length: 2, stoppedLength: 1.8125 },
      { across: 'width', from: 'min', length: 3, stoppedLength: 2.3125 }, { across: 'width', from: 'max', length: 3, stoppedLength: 2.3125 },
    ]);
  });

  it('a square joint stopped from the panel\'s numbers pins, stopped; its default stays through', () => {
    expect(defaultRoundPin(pair(), 'rung', 't', IMPERIAL)?.depth).toBeUndefined();
    const side = roundPinView(pair(), 'rung', 't')!.sides.find((s) => s.across === 'width' && s.from === 'min')!;
    const out = plan(pair(), { ...SPEC, depth: side.stoppedLength });
    expect(typeof out).not.toBe('string');
  });

  it('the suggested diameter needs only the tenon (fu 1110 (f)): 1/4", 3/16" under 5/8", at most a third of the tenon', () => {
    expect(suggestedRoundPin({ diameter: 1 }, IMPERIAL)).toBe(0.25);
    expect(suggestedRoundPin({ diameter: 0.6 }, IMPERIAL)).toBe(0.1875);
    expect(suggestedRoundPin({ diameter: 0.5 }, IMPERIAL)).toBe(0.125);
    expect(suggestedRoundPin({ diameter: 1 }, { display: 'metric-mm', precision: 16 } as never)).toBeCloseTo(6 / 25.4, 12);
  });

  it('the default: 1/4", half the engaged length (at most 1/2"), the first clean side, no draw', () => {
    expect(defaultRoundPin(pair(), 'rung', 't', IMPERIAL)).toEqual({ diameter: 0.25, at: 0.5, draw: 0, across: 'width', from: 'min' });
    expect(defaultRoundPin(pair({ diameter: 0.5 }, { diameter: 0.5 }), 'rung', 't', IMPERIAL)?.diameter).toBe(0.125);
  });
});

// ---- The closure (Review Focus 1): one leg Shape placed four times, turned 0/90/180/270, each in an upright socket of its own
// 4 × 4 × 1 pad (a pin through one shared seat would cross its neighbours': every through line along x meets every one along z).
const LEG_T: RoundTenon = { id: 'lt', end: 'max', diameter: 1, length: 0.75 };
const CENTRES: [number, number][] = [[3, 3], [13, 6], [10, 13], [6, 10]];
const padRow = (i: number): HoleRow => ({
  id: `s${i}`, face: 'thickness', from: 'min', diameter: 1, depth: 0.875, along: 'length', alongFrom: 'min', station: 2,
  count: 1, pitch: 0, acrossFrom: 'min', inset: 2,
});
const pad = (i: number, extra: HoleRow[] = []) => createBoard({ id: `pad${i}`, name: `Pad ${i}`, length: 4, width: 4, thickness: 1,
  position: [CENTRES[i]![0] - 2, 16, CENTRES[i]![1] - 2], holes: [padRow(i), ...extra] });
function stool(extra: HoleRow[] = []): SloydDocument {
  const pads = [0, 1, 2, 3].map((i) => pad(i, i === 1 ? extra : []));
  const leg = createBoard({ id: 'leg0', name: 'Leg', length: 16.75, width: 2, thickness: 2, posture: 'upright', position: [2, 0, 2], tenons: [LEG_T] });
  const shape = { id: 'L', ...Object.fromEntries([...SHARED_KEYS].filter((k) => k in leg).map((k) => [k, (leg as unknown as Record<string, unknown>)[k]])) };
  const users = ([0, 90, 180, 270] as const).map((rotation, i) => ({
    id: `leg${i}`, name: `Leg ${i}`, position: [CENTRES[i]![0] - 1, 0, CENTRES[i]![1] - 1], rotation, posture: 'upright', shape: 'L',
  }) as unknown as StoredBoard);
  return migrateDocument({ ...createDocument('Stool'), shapes: [shape as unknown as Shape], boards: [...pads, ...users] });
}

describe('the closure over shared storage (spec R7, builder check Q1)', () => {
  it('the fixture: four seated joints', () => expect(tenonJoints(flatDocument(stool()))).toHaveLength(4));

  it('one action pins all four, each socket entered from the side facing the same way in its leg\'s frame', () => {
    const d = plan(stool(), { diameter: 0.25, at: 0.375, draw: 0, across: 'width', from: 'min' }, 'leg0', 'lt');
    const rows = [0, 1, 2, 3].map((i) => partOf(d, `pad${i}`).holes[0]!);
    expect(rows.map((r) => [r.pinAcross, r.pinFrom])).toEqual([['width', 'min'], ['length', 'min'], ['width', 'max'], ['length', 'max']]);
    expect(rows.every((r) => Math.abs(r.pinAt! - 0.375) < 1e-12)).toBe(true);
    expect(partOf(d, 'leg2').tenons![0]).toMatchObject({ pinAcross: 'thickness', pinAt: 0.375 });
    expect(stateOf(d)).toEqual([{ state: 'pinned' }, { state: 'pinned' }, { state: 'pinned' }, { state: 'pinned' }]);
  });

  it('the target bored from the other side: every leg from ITS other side', () => {
    const d = plan(stool(), { diameter: 0.25, at: 0.375, draw: 0, across: 'width', from: 'max' }, 'leg0', 'lt');
    const rows = [0, 1, 2, 3].map((i) => partOf(d, `pad${i}`).holes[0]!);
    expect(rows.map((r) => [r.pinAcross, r.pinFrom])).toEqual([['width', 'max'], ['length', 'max'], ['width', 'min'], ['length', 'min']]);
    expect(stateOf(d).every((p) => p?.state === 'pinned')).toBe(true);
  });

  it('a fault the write adds on any member refuses the whole action, naming the part', () => {
    // A hole in pad 1 on the line of its mapped pin (along the length, at width 2, 3/8" up): only that member faults.
    const block: HoleRow = { ...padRow(1), id: 'x', station: 3.5, diameter: 0.5, depth: 0.5 };
    const r = roundPinPlan(stool([block]), 'leg0', 'lt', { diameter: 0.25, at: 0.375, draw: 0, across: 'width', from: 'min' });
    expect(r).toBe(roundPinRefused('Pad 1', socketPinFaultText('meets')));
  });
});


describe('the peg wood (fu 1108, round pegs spec D3)', () => {
  const S4 = { diameter: 0.25, at: 0.375, draw: 0, across: 'width', from: 'min' } as const;
  const padRows = (d: SloydDocument) => [0, 1, 2, 3].map((i) => partOf(d, `pad${i}`).holes[0]!);
  it('written on every member socket row of the closure, and reported back', () => {
    const d = plan(stool(), { ...S4, pegMaterial: 'walnut' }, 'leg0', 'lt');
    expect(padRows(d).map((r) => r.pegMaterial)).toEqual(['walnut', 'walnut', 'walnut', 'walnut']);
    expect(roundPinView(d, 'leg2', 'lt')?.stored?.pegMaterial).toBe('walnut');
  });
  it('a re-pin without it strips it (Review Focus 2: and None strips it with the group)', () => {
    const d = plan(stool(), { ...S4, pegMaterial: 'walnut' }, 'leg0', 'lt');
    expect(padRows(plan(d, S4, 'leg0', 'lt')).every((r) => !('pegMaterial' in r))).toBe(true);
    expect(padRows(plan(d, null, 'leg0', 'lt')).every((r) => !('pegMaterial' in r) && !('pinDiameter' in r))).toBe(true);
  });
  it('a sheet good or an unknown id is refused, nothing planned', () => {
    expect(roundPinPlan(stool(), 'leg0', 'lt', { ...S4, pegMaterial: 'plywood' })).toBe(ROUND_PIN_PEG_NOT_SOLID);
    expect(roundPinPlan(stool(), 'leg0', 'lt', { ...S4, pegMaterial: 'nope' })).toBe(ROUND_PIN_PEG_NOT_SOLID);
    expect(ROUND_PIN_PEG_NOT_SOLID).toBe('Pegs are split or ripped from solid wood: pick a solid wood or Same as the socketed part.');
  });
});
