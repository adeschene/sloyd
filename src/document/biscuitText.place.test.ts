import { describe, expect, it } from 'vitest';
import { buildCutList, createDocument } from './document';
import type { Board, Definition, MiterSlot, SloydDocument } from './types';
import { boxParts, rail, stile } from './splineFixtures';
import { applyBiscuits, biscuitPlan } from './biscuits';
import { biscuitPlace, slotFace } from './miterSlots';
import { miterSlotFaults } from './miterSlotFaults';
import { biscuitSlotCutLine, biscuitSlotNote, biscuitSlotRow } from './biscuitText';
import { miterSlotCutLines, miterSlotLine } from './splineText';
import { buildDiagrams } from './diagram';
import { mirrorFeatures } from './frames';
import { flatDocument, worldParts } from './tree';
import { IMPERIAL, type Units } from '../units/length';
import { biscuitSpec } from './biscuitModel';

/*
 * Copy review fu 831 (items A–C, approved by the user 2026-11-05): every printed biscuit-slot position is measured to the slot's
 * CENTRE; along the miter face's slope from the LONG POINT, across the other way from a named stock side (the dowels' ruling,
 * fu 824 D). The two dev test projects: the 2 1/2" frame (frame miters: u the diagonal, v the thickness) and the 3/4" × 12" box
 * (case miters: u the width, v the diagonal), each after Biscuit the miters, Auto.
 *
 * Hand-checked expectations (inv 23: never from the code under test). A #20 slot: long 2.5861", short 0.15748" (4 mm).
 * - Frame, U = 2.5·√2 = 3.5355. A slot at station 0.5 has its centre at u = 0.5 + 2.5861/2 = 1.7931 (1-13/16"); at station
 *   0.4494, u = 1.7425 (1-3/4"). The Left stile's long point is width MIN (u = 0): 1-13/16" at both ends. The Right stile's is
 *   width MAX: U − 1.7931 = 1.7425, 1-3/4" at both ends. Flipping the long-point side swaps those two.
 * - Box, V = 0.75·√2 = 1.0607. Front's slots sit at inset 0.3125 from v = 0 (thickness MIN, the INSIDE face: Front's thickness
 *   max is world z = 0, the box's outside), centre v = 0.3912; Front's long point is thickness MAX (v = V): V − 0.3912 = 0.6695,
 *   11/16" from the long point (3/8" would be from the SHORT point). Stations 0.8125, 4.6875, 8.625 from the width min side:
 *   centres 2.1056 (2-1/8"), 5.9806 (6"), 9.9181 (9-15/16").
 */

const MM: Units = { display: 'metric-mm', precision: 16 };

function biscuited(boards: Board[], ids: string[]): SloydDocument {
  const doc = { ...createDocument('X'), boards, hardwareTypes: [] };
  const p = biscuitPlan(doc, ids, { size: null, count: null });
  if (typeof p === 'string') throw new Error(p);
  return applyBiscuits(doc, p);
}
const W = 2.5;
const frameBoards = () => [stile('L', 'Left', 0, -1, { width: W }), stile('R', 'Right', 12 - W, 1, { width: W }), rail('T', 'Top', true, { width: W }), rail('B', 'Bottom', false, { width: W })];
const frame = () => biscuited(frameBoards(), ['L', 'R', 'T', 'B']);
const box = () => biscuited(boxParts(0.75, 12), ['f', 'k', 'l', 'r']);
const part = (doc: SloydDocument, name: string) => (doc.boards as Board[]).find((b) => b.name === name)!;
const rowOf = (b: Board, s: MiterSlot, units: Units = IMPERIAL) => biscuitSlotRow({ biscuit: s.biscuit!, end: s.end }, units, biscuitPlace(b, s), miterSlotFaults(b, s));
const rows = (b: Board, units: Units = IMPERIAL) => (b.miterSlots ?? []).map((s) => rowOf(b, s, units));
const cutLines = (doc: SloydDocument, name: string) =>
  buildCutList(flatDocument(doc)).groups.flatMap((g) => g.rows).find((r) => r.names.includes(name))!.setup.filter((l) => l.includes('biscuit'));

describe('the 2 1/2" frame (frame miters): the centre along the diagonal from the long point', () => {
  // D8, narrowed (code review M2, the user's ruling 2026-11-22): a frame corner rounds from the LONG POINT whichever part is side
  // `a`, so the two stiles read alike (Right read 1-3/4" when its stations were rounded in the other part's frame).
  it('the hand-checked numbers: 1-13/16" at both ends of both stiles', () => {
    const doc = frame();
    expect(rows(part(doc, 'Left'))).toEqual([
      '#20 biscuit slot, its centre 1-13/16" from the long point, in the miter at the length min end',
      '#20 biscuit slot, its centre 1-13/16" from the long point, in the miter at the length max end',
    ]);
    expect(rows(part(doc, 'Right'))).toEqual([
      '#20 biscuit slot, its centre 1-13/16" from the long point, in the miter at the length min end',
      '#20 biscuit slot, its centre 1-13/16" from the long point, in the miter at the length max end',
    ]);
    // The rails too: every end reads alike (they read 1-3/4" at the end where the rail was side `b`).
    expect(rows(part(doc, 'Top'))).toEqual([
      '#20 biscuit slot, its centre 1-13/16" from the long point, in the miter at the length min end',
      '#20 biscuit slot, its centre 1-13/16" from the long point, in the miter at the length max end',
    ]);
  });
  it('the place\'s numbers: from the long point, exactly the hand-checked distances; centred across (no across setting)', () => {
    const doc = frame();
    const { long } = biscuitSpec('20');
    for (const [name, longMin] of [['Left', true], ['Right', false]] as const) {
      const b = part(doc, name);
      for (const s of b.miterSlots!) {
        const p = biscuitPlace(b, s)!;
        const U = slotFace(b, s.end)!.U;
        const c = s.station! + long / 2;
        expect(p.along.from).toBe('long');
        expect(p.along.d).toBeCloseTo(longMin ? c : U - c, 12);
        expect(p.across).toBeNull();
      }
    }
  });
  it('the cut list (centred across): unchanged', () => {
    expect(cutLines(frame(), 'Left')).toEqual(['1 #20 biscuit slot in the miter at the length min end', '1 #20 biscuit slot in the miter at the length max end']);
  });
  it('the part diagram\'s note carries the centre (item C), the same words as the row', () => {
    const doc = frame();
    const b = part(doc, 'Left');
    const notes = buildDiagrams(b, doc.units, doc.bandTypes).flatMap((v) => v.slotNotes ?? []).map((n) => n.text);
    expect(notes).toEqual(rows(b));
    expect(miterSlotLine(b, b.miterSlots![0]!, IMPERIAL)).toBe(rows(b)[0]);
  });
  it('slid across the thickness: names the nearer thickness side, measured to the centre (both encodings)', () => {
    const b0 = part(frame(), 'Left');
    const s0 = b0.miterSlots![0]!;
    const V = slotFace(b0, s0.end)!.V;
    // Near wall 0.1" from thickness min: the centre 0.1 + 0.0787 = 0.1787 (3/16").
    const slid = { ...s0, inset: 0.1 };
    const b = { ...b0, miterSlots: [slid] };
    const want = '#20 biscuit slot, its centre 1-13/16" from the long point and 3/16" from the thickness min side, in the miter at the length min end';
    expect(biscuitSlotNote('20', slid.end, [], biscuitPlace(b, slid), IMPERIAL)).toBe(want);
    const other = { ...slid, insetFrom: 'max' as const, inset: V - 0.1 - slid.short };
    expect(biscuitSlotNote('20', slid.end, [], biscuitPlace(b, other), IMPERIAL)).toBe(want);
    const far = { ...slid, insetFrom: 'max' as const };
    expect(biscuitSlotNote('20', slid.end, [], biscuitPlace(b, far), IMPERIAL))
      .toBe('#20 biscuit slot, its centre 1-13/16" from the long point and 3/16" from the thickness max side, in the miter at the length min end');
    expect(biscuitSlotCutLine(1, '20', slid.end, [], biscuitPlace(b, slid)!.across, IMPERIAL))
      .toBe('1 #20 biscuit slot, centre 3/16" from the thickness min side, in the miter at the length min end');
  });
  it('metric: whole mm through units/length.ts (1.7931" = 45.5 mm → 46 mm)', () => {
    expect(rows(part(frame(), 'Left'), MM)[0]).toBe('#20 biscuit slot, its centre 46 mm from the long point, in the miter at the length min end');
  });
});

describe('the 3/4" × 12" box (case miters): the width from its side, across the diagonal from the long point', () => {
  // D8, narrowed: a case corner's run has no long point, so each slot's inset is rounded from its NEARER end and the rows are
  // symmetric about the middle (the third read 9-15/16", rounded from the world-lower end).
  it('the hand-checked rows: 2-1/8", 6", 9-7/8" from the width min side and 11/16" from the long point', () => {
    const doc = box();
    const at = (end: 'min' | 'max') => [
      `#20 biscuit slot, its centre 2-1/8" from the width min side and 11/16" from the long point, in the miter at the length ${end} end`,
      `#20 biscuit slot, its centre 6" from the width min side and 11/16" from the long point, in the miter at the length ${end} end`,
      `#20 biscuit slot, its centre 9-7/8" from the width min side and 11/16" from the long point, in the miter at the length ${end} end`,
    ];
    for (const name of ['Front', 'Back', 'Side left', 'Side right']) expect(rows(part(doc, name))).toEqual([...at('min'), ...at('max')]);
  });
  it('the place\'s numbers: the width centre from the stored side; across the diagonal, V − (inset + short/2) on Front (long max)', () => {
    const b = part(box(), 'Front');
    const { long, short } = biscuitSpec('20');
    for (const s of b.miterSlots!) {
      const p = biscuitPlace(b, s)!;
      const V = slotFace(b, s.end)!.V;
      expect(p.along).toEqual({ from: { dim: 'width', side: 'min' }, d: s.station! + long / 2 });
      expect(p.across!.from).toBe('long');
      expect(p.across!.d).toBeCloseTo(V - (s.inset + short / 2), 12);
    }
  });
  it('the cut list: grouped on the across centre, `centres 11/16" from the long point`', () => {
    const doc = box();
    for (const name of ['Front', 'Back']) {
      expect(cutLines(doc, name)).toEqual([
        '3 #20 biscuit slots, centres 11/16" from the long point, in the miter at the length min end',
        '3 #20 biscuit slots, centres 11/16" from the long point, in the miter at the length max end',
      ]);
    }
  });
  it('the cut list keys on the across centre EXACTLY: the middle slot moved 1/16" is its own line', () => {
    const doc = box();
    const b = part(doc, 'Front');
    const atMin = b.miterSlots!.filter((s) => s.end === 'min');
    const moved = b.miterSlots!.map((s) => (s.id === atMin[1]!.id ? { ...s, inset: s.inset + 1 / 16 } : s));
    expect(miterSlotCutLines({ ...b, miterSlots: moved }, moved.filter((s) => s.end === 'min'), IMPERIAL)).toEqual([
      '2 #20 biscuit slots, centres 11/16" from the long point, in the miter at the length min end',
      '1 #20 biscuit slot, centre 5/8" from the long point, in the miter at the length min end',
    ]);
  });
  it('a case miter centred across: the width only (the brief\'s form)', () => {
    const b0 = part(box(), 'Front');
    const s = b0.miterSlots![0]!;
    const V = slotFace(b0, s.end)!.V;
    const c = { ...s, inset: (V - s.short) / 2 };
    const b = { ...b0, miterSlots: [c] };
    expect(biscuitSlotNote('20', c.end, [], biscuitPlace(b, c), IMPERIAL)).toBe('#20 biscuit slot, its centre 2-1/8" from the width min side, in the miter at the length min end');
    expect(biscuitSlotCutLine(1, '20', c.end, [], biscuitPlace(b, c)!.across, IMPERIAL)).toBe('1 #20 biscuit slot in the miter at the length min end');
  });
  it('metric: 2.1056" = 53 mm, 0.6695" = 17 mm', () => {
    expect(rows(part(box(), 'Front'), MM)[0]).toBe('#20 biscuit slot, its centre 53 mm from the width min side and 17 mm from the long point, in the miter at the length min end');
  });
  it('a kept fault still appends ` — check: …`', () => {
    const b = part(box(), 'Front');
    expect(biscuitSlotNote('20', 'min', ['meets'], biscuitPlace(b, b.miterSlots![0]!), IMPERIAL))
      .toBe('#20 biscuit slot, its centre 2-1/8" from the width min side and 11/16" from the long point, in the miter at the length min end — check: runs into another cut, hole or joint');
  });
});

describe('a mirrored part prints the same numbers (inv 44: flags flipped, geometry reflected)', () => {
  const nums = (t: string) => t.match(/\d[\d/-]*(?:"| mm)/g);
  it('its own mirror (`mirrorFeatures`): every row\'s numbers equal, the frame\'s long point and the box\'s', () => {
    for (const [doc, name] of [[frame(), 'Left'], [frame(), 'Right'], [frame(), 'Top'], [box(), 'Front'], [box(), 'Side right']] as const) {
      const b = part(doc, name);
      const m = mirrorFeatures(b);
      // By slot id (a mirror along the length flips each slot's end, so the stored order changes).
      const byId = (x: Board) => new Map(x.miterSlots!.map((s) => [s.id, nums(rowOf(x, s))]));
      expect(byId(m)).toEqual(byId(b));
    }
  });
  it('a mirrored instance of the biscuited box prints the same rows as the plain placement', () => {
    const doc = box();
    const def: Definition = { id: 'd', boards: doc.boards as Board[], instances: [], hardware: [] };
    const placed = (mirrored: boolean): SloydDocument => ({ ...doc, boards: [], definitions: [def],
      instances: [{ id: 'i', name: 'Box', definition: 'd', position: [1, 0, 2], rotation: 0, ...(mirrored ? { mirrored: true as const } : {}) }] });
    const byName = (d: SloydDocument) => new Map(worldParts(d).map((b) => [b.name, rows(b).map(nums)]));
    const plain = byName(placed(false));
    const mirrored = byName(placed(true));
    expect(plain.size).toBe(4);
    for (const [n, r] of plain) expect(mirrored.get(n)).toEqual(r);
  });
});

describe('item E: the no-miter words name the miter face', () => {
  it('a slot with no miter prints no position and says so', async () => {
    const { BISCUIT_FAULT_PHRASE, biscuitSlotFaultSentence } = await import('./biscuitText');
    expect(BISCUIT_FAULT_PHRASE['no-miter']).toBe('has no single miter to sit in');
    expect(biscuitSlotFaultSentence('Rail', 'no-miter')).toBe("This would leave Rail's biscuit slot without a miter face to sit in — remove the slot first.");
    const b0 = part(box(), 'Front');
    const bare = { ...b0, angleCuts: [] };
    const s = b0.miterSlots![0]!;
    expect(biscuitPlace(bare, s)).toBeNull();
    expect(biscuitSlotNote('20', 'min', ['no-miter'], null, IMPERIAL)).toBe('#20 biscuit slot in the miter at the length min end — check: has no single miter to sit in');
  });
});
