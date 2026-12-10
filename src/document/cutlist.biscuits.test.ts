import { describe, expect, it } from 'vitest';
import { buildCutList, createDocument } from './document';
import { jointFills, weightOf } from './weight';
import { catalogOf } from './materials';
import type { Board, HardwareType, SloydDocument } from './document';
import { biscuitFrame, centredBiscuitSlot } from './biscuitFixtures';
import { hardwareTotals, hardwareUseText } from './hardware';
import { buildPurchase, defaultShop } from './purchase';
import { flatDocument } from './tree';
import { biscuitSlotCutLine, biscuitSlotNote, biscuitSlotRow } from './biscuitText';
import { biscuitPlace, slotFace } from './miterSlots';
import { miterSlotFaults } from './miterSlotFaults';
import { boxParts } from './splineFixtures';
import { applyBiscuits, biscuitPlan } from './biscuits';
import { buildDiagrams } from './diagram';
import { miterSlotLine } from './splineText';
import { IMPERIAL } from '../units/length';

// Biscuits spec §9 (Task 9): the cut list's slot lines, no Splines block, the Hardware section, weight identity (C7), Buying.

const TEN: HardwareType = { id: 'b10', name: '#10 biscuits', packSize: 100, pricePerPack: 12, biscuit: '10' };
const docOf = (boards: Board[]): SloydDocument => ({ ...createDocument('Frame'), boards, hardwareTypes: [TEN] });
const bare = (boards: Board[]) => boards.map((b) => { const { miterSlots: _m, ...rest } = b; return rest as Board; });
const listOf = (doc: SloydDocument) => buildCutList(flatDocument(doc));
const rowOf = (doc: SloydDocument, name: string) => listOf(doc).groups.flatMap((g) => g.rows).find((r) => r.names.includes(name))!;

describe('the biscuited frame on the cut list (spec §9)', () => {
  it('each rail names its two slots by end: `1 #10 biscuit slot in the miter at the length <end> end`', () => {
    const r = rowOf(docOf(biscuitFrame('10')), 'Top');
    const lines = r.setup.filter((l) => l.includes('biscuit'));
    expect(lines).toEqual(['1 #10 biscuit slot in the miter at the length min end', '1 #10 biscuit slot in the miter at the length max end']);
    expect(r.setup.some((l) => l.includes('Spline'))).toBe(false);
  });

  it('equal slots at one end count together: `2 #10 biscuit slots …`', () => {
    const boards = biscuitFrame('10');
    const t = boards.find((b) => b.id === 'T')!;
    const extra = centredBiscuitSlot(t, 'x', 'min', '10');   // a duplicate: both fault alike, so they group
    t.miterSlots = [...t.miterSlots!, extra];
    expect(rowOf(docOf(boards), 'Top').setup.filter((l) => l.includes('biscuit'))).toEqual([expect.stringMatching(/^2 #10 biscuit slots in the miter at the length min end( — check: .*)?$/), expect.stringMatching(/^1 #10 biscuit slot in the miter at the length max end$/)]);
  });

  it('no Splines block (a biscuit pair is no spline), and the Hardware section counts the biscuits', () => {
    const doc = docOf(biscuitFrame('10'));
    expect(listOf(doc).splines).toBeFalsy();
    const t = hardwareTotals(doc);
    expect(t).toHaveLength(1);
    expect(t[0]!.total).toBe(4);
    expect(hardwareUseText(t[0]!)).toBe('Biscuit joints: 4');
  });

  // C7 amended by fu 835: the slots' wood comes off (their drawn lenses, `material: null` fills); the biscuit is hardware.
  it('C7 (fu 835): the weight is the unbiscuited frame\'s less the slots\' wood, whole and per list', () => {
    const a = docOf(biscuitFrame('10'));
    const b = docOf(bare(biscuitFrame('10')));
    const removed = [...jointFills(flatDocument(a)).values()].flat().reduce((s, f) => s + f.volume, 0);
    expect(removed).toBeGreaterThan(0);
    const density = catalogOf(flatDocument(a)).get(flatDocument(a).boards[0]!.material)!.density!;
    expect(weightOf(flatDocument(b)).pounds - weightOf(flatDocument(a)).pounds).toBeCloseTo((removed / 1728) * density, 12);
    expect(listOf(a).pounds).toBeCloseTo(weightOf(flatDocument(a)).pounds, 12);
  });

  it('Buying lists the type\'s packs: 4 biscuits, 1 pack of 100', () => {
    const doc = docOf(biscuitFrame('10'));
    const flat = flatDocument(doc);
    const p = buildPurchase(flat, buildCutList(flat), defaultShop(), hardwareTotals(doc));
    expect(p.hardware!.lines[0]).toMatch(/^#10 biscuits: 4, buy 1 pack of 100 · /);
  });
});

describe('one home for the `— check:` suffix and the end word (Ruling R15)', () => {
  const b = biscuitFrame('10')[2]!;
  const min = b.miterSlots!.find((s) => s.end === 'min')!;
  const max = b.miterSlots!.find((s) => s.end === 'max')!;
  it('the Properties row names its end: two slots at one place on opposite ends read differently', () => {
    const place = { along: { from: 'long' as const, d: 1 }, across: null };
    const at = (s: typeof min) => biscuitSlotRow({ ...s, biscuit: '10' }, IMPERIAL, place);
    expect(at(min)).toBe('#10 biscuit slot, its centre 1" from the long point, in the miter at the length min end');
    expect(at(max)).toBe('#10 biscuit slot, its centre 1" from the long point, in the miter at the length max end');
    expect(at(min)).not.toBe(at(max));
  });
  it('the cut-list line, the note and miterSlotLine share the suffix (one faulted slot)', () => {
    const bad: Board = { ...b, miterSlots: [{ ...min, depth: 0.01 }, max] };
    const s = bad.miterSlots![0]!;
    const note = biscuitSlotNote('10', s.end, ['size', 'meets'], null, IMPERIAL);
    expect(note).toBe('#10 biscuit slot in the miter at the length min end — check: is the wrong size for its biscuit (and 1 more)');
    expect(note.endsWith(' — check: is the wrong size for its biscuit (and 1 more)')).toBe(true);
    expect(biscuitSlotRow({ ...s, biscuit: '10' }, IMPERIAL, null, ['size', 'meets'])).toContain(' — check: is the wrong size for its biscuit (and 1 more)');
    expect(miterSlotLine(b, min, IMPERIAL)).toBe(biscuitSlotNote('10', 'min', [], biscuitPlace(b, min), IMPERIAL));
  });
});

describe('ruling R16 as copy review fu 831 rewords it: a SLID slot prints its across setting to the CENTRE; a centred one none', () => {
  /** The 3/4" box, 4" tall, Auto: #20 slid to 5/16" from the inside edge (the measured table), written. */
  const slidBox = () => {
    const doc = { ...createDocument('Box'), boards: boxParts(0.75, 4), hardwareTypes: [TEN] };
    const p = biscuitPlan(doc, ['f', 'k', 'l', 'r'], { size: null, count: null });
    if (typeof p === 'string') throw new Error(p);
    return applyBiscuits(doc, p);
  };

  it('biscuitPlace: across null centred (the 2" frame); the slid #20\'s across from the long point, the same in both encodings', () => {
    const t = biscuitFrame('10')[2]!;
    for (const s of t.miterSlots!) expect(biscuitPlace(t, s)!.across).toBeNull();
    const front = (slidBox().boards as Board[]).find((b) => b.id === 'f')!;
    for (const s of front.miterSlots!) {
      const across = biscuitPlace(front, s)!.across!;
      const V = slotFace(front, s.end)!.V;
      // A case miter: v is the diagonal; Front's long point is thickness max (v = V), the slot 5/16" from v = 0 (the inside).
      expect(across.from).toBe('long');
      expect(across.d).toBeCloseTo(V - 5 / 16 - s.short / 2, 12);
      // The SAME slot written from the other side (`insetFrom: 'max'`, inset measured from the far edge) reads the same.
      const flipped = biscuitPlace(front, { ...s, insetFrom: 'max', inset: V - s.inset - s.short })!.across!;
      expect(flipped.from).toBe('long');
      expect(flipped.d).toBeCloseTo(across.d, 12);
      // And slid the other way by the same distance: its centre 5/16" + short/2 from the long point.
      const other = biscuitPlace(front, { ...s, inset: V - s.inset - s.short })!.across!;
      expect(other.d).toBeCloseTo(5 / 16 + s.short / 2, 12);
    }
  });

  it('the three lines name the setting in the house form; the centred frame\'s cut-list lines are byte for byte as before', () => {
    const doc = slidBox();
    const front = (doc.boards as Board[]).find((b) => b.id === 'f')!;
    const s = front.miterSlots![0]!;
    // Centre 0.3125 + 0.0787 = 0.3912 from the inside; V − 0.3912 = 0.6695 from the long point (11/16"). Station 11/16":
    // the width centre 0.6875 + 1.2931 = 1.9806 (2").
    const at = '11/16" from the long point';
    const row = `#20 biscuit slot, its centre 2" from the width min side and ${at}, in the miter at the length ${s.end} end`;
    expect(biscuitSlotNote('20', s.end, [], biscuitPlace(front, s), IMPERIAL)).toBe(row);
    expect(biscuitSlotCutLine(1, '20', s.end, [], biscuitPlace(front, s)!.across, IMPERIAL)).toBe(`1 #20 biscuit slot, centre ${at}, in the miter at the length ${s.end} end`);
    expect(biscuitSlotRow({ ...s, biscuit: '20' }, IMPERIAL, biscuitPlace(front, s))).toBe(row);
    // On the cut list and the part's diagram note, read off the document.
    expect(rowOf(doc, 'Front').setup.filter((l) => l.includes('biscuit'))).toEqual([
      `1 #20 biscuit slot, centre ${at}, in the miter at the length min end`, `1 #20 biscuit slot, centre ${at}, in the miter at the length max end`]);
    expect(miterSlotLine(front, s, IMPERIAL)).toBe(row);
    const notes = buildDiagrams(front, doc.units, doc.bandTypes).flatMap((v) => v.slotNotes ?? []).map((n) => n.text);
    expect(notes).toContain(row);
    // Metric: the setting in whole mm through units/length.ts (the document's units).
    expect(biscuitSlotCutLine(1, '20', 'min', [], { from: { dim: 'thickness', side: 'min' }, d: 7 / 25.4 }, { display: 'metric-mm', precision: 16 }))
      .toBe('1 #20 biscuit slot, centre 7 mm from the thickness min side, in the miter at the length min end');
    // Centred: nothing extra on the cut list (the pins above in this file are unchanged).
    expect(rowOf(docOf(biscuitFrame('10')), 'Top').setup.filter((l) => l.includes('biscuit')))
      .toEqual(['1 #10 biscuit slot in the miter at the length min end', '1 #10 biscuit slot in the miter at the length max end']);
  });

  it('the cut list never groups slots at different settings into one line (inv 18: exact)', () => {
    // The 3/4" box, 12" tall: three #20 per corner, every one 5/16" from its inside edge, fault-free (the measured table).
    const doc0 = { ...createDocument('Box'), boards: boxParts(0.75, 12), hardwareTypes: [TEN] };
    const p = biscuitPlan(doc0, ['f', 'k', 'l', 'r'], { size: null, count: null });
    if (typeof p === 'string') throw new Error(p);
    const doc = applyBiscuits(doc0, p);
    const front = (doc.boards as Board[]).find((b) => b.id === 'f')!;
    const atMin = front.miterSlots!.filter((x) => x.end === 'min');
    expect(atMin).toHaveLength(3);
    const lines = (boards: Board[]) => rowOf({ ...doc, boards }, 'Front').setup.filter((l) => l.includes('biscuit') && l.includes('length min end'));
    expect(lines(doc.boards as Board[])).toEqual(['3 #20 biscuit slots, centres 11/16" from the long point, in the miter at the length min end']);
    // The middle slot moved 1/16" toward the long point (still fault-free): its own line, 5/8" from the long point.
    const moved = front.miterSlots!.map((x) => (x.id === atMin[1]!.id ? { ...x, inset: x.inset + 1 / 16 } : x));
    expect(miterSlotFaults(front, moved.find((x) => x.id === atMin[1]!.id)!)).toEqual([]);
    expect(lines((doc.boards as Board[]).map((b) => (b.id === 'f' ? { ...b, miterSlots: moved } : b)))).toEqual([
      '2 #20 biscuit slots, centres 11/16" from the long point, in the miter at the length min end',
      '1 #20 biscuit slot, centre 5/8" from the long point, in the miter at the length min end',
    ]);
  });
});
