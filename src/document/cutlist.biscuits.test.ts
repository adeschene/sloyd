import { describe, expect, it } from 'vitest';
import { buildCutList, createDocument, weightOf } from './document';
import type { Board, HardwareType, SloydDocument } from './document';
import { biscuitFrame, centredBiscuitSlot } from './biscuitFixtures';
import { hardwareTotals, hardwareUseText } from './hardware';
import { buildPurchase, defaultShop } from './purchase';
import { flatDocument } from './tree';
import { biscuitSlotNote, biscuitSlotRow } from './biscuitText';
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

  it('C7: the weight equals the unbiscuited frame EXACTLY, whole and per list', () => {
    const a = docOf(biscuitFrame('10'));
    const b = docOf(bare(biscuitFrame('10')));
    expect(weightOf(flatDocument(a)).pounds).toBe(weightOf(flatDocument(b)).pounds);
    expect(listOf(a).pounds).toBe(listOf(b).pounds);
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
  it('the Properties row names its end: two slots at one station on opposite ends read differently', () => {
    const at = (s: typeof min) => biscuitSlotRow({ ...s, station: 1, biscuit: '10' }, IMPERIAL);
    expect(at(min)).toBe('#10 biscuit slot, 1" from the width min side, in the miter at the length min end');
    expect(at(max)).toBe('#10 biscuit slot, 1" from the width min side, in the miter at the length max end');
    expect(at(min)).not.toBe(at(max));
  });
  it('the cut-list line, the note and miterSlotLine share the suffix (one faulted slot)', () => {
    const bad: Board = { ...b, miterSlots: [{ ...min, depth: 0.01 }, max] };
    const s = bad.miterSlots![0]!;
    const note = biscuitSlotNote('10', s.end, ['size', 'meets']);
    expect(note).toBe('#10 biscuit slot in the miter at the length min end — check: is the wrong size for its biscuit (and 1 more)');
    expect(note.endsWith(' — check: is the wrong size for its biscuit (and 1 more)')).toBe(true);
    expect(biscuitSlotRow({ ...s, biscuit: '10' }, IMPERIAL, ['size', 'meets'])).toContain(' — check: is the wrong size for its biscuit (and 1 more)');
    expect(miterSlotLine(b, min, IMPERIAL)).toBe(biscuitSlotNote('10', 'min', []));
  });
});
