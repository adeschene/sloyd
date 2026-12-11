import { describe, expect, it } from 'vitest';
import { bandRowRefusal, initialBandRows, planBandTypes, type BandRow } from './bandTypesDraft';
import { BUILT_IN_BAND } from '../document/banding';
import { createBoard } from '../document/document';
import { miterCut, type MiterFields } from '../document/angleCuts';
import { mortiseFaults } from '../document/mortises';
import { miterSlotFaults } from '../document/miterSlotFaults';
import { miterKeyFaults } from '../document/miterKeyFaults';
import { biscuitSlotFaults } from '../document/biscuitSlotFaults';
import { biscuitLens, slotPrism } from '../document/miterSlots';
import { keyPrism } from '../document/miterKeys';
import { faceBiscuitLens } from '../document/biscuitSlots';
import { biscuitSpec } from '../document/biscuitModel';
import type { BandType, BiscuitSlot, Board, MiterKey, MiterSlot, Mortise } from '../document/types';

/*
 * fu 781: a band TYPE's thickness edit in Materials & prices reaches every part using the type at once. The joint features that
 * read a band type's thickness (a mortise, a miter slot, a face slot, a key kerf: their band term is the type's strip) are judged
 * by the edit rule, as the bands themselves are: an edit that ADDS a fault refuses, naming the part; a fault the part already has
 * is KEPT (the edit is not refused for it).
 */
const tape: BandType = { id: 't', name: 'Tape', kind: 'tape', thickness: 0.02, lengthAllowance: 0, tapeWidth: 1, pricePerFoot: null };
const types = [BUILT_IN_BAND, tape];
const ctx = (part: Board) => ({ parts: [part], solids: new Set(['maple']) });
/** The tape row with its thickness typed as `t` (inches, a decimal: parseLength reads it). */
const typed = (t: number): { row: BandRow; rows: BandRow[] } => {
  const rows = initialBandRows(types).map((r) => (r.id === 't' ? { ...r, draft: { ...r.draft, thickness: String(t) } } : r));
  return { row: rows.find((r) => r.id === 't')!, rows };
};
const refusal = (part: Board, t: number) => { const { row, rows } = typed(t); return bandRowRefusal(row, rows, ctx(part)); };

// A 20 × 2-1/2 × 3/4 frame rail mitered at its max end across the width, banded on its width-max edge.
const FRAME_MITER: MiterFields = { end: 'max', across: 'width', longSide: 'min', ratio: 1 };
function frame(over: Partial<Board> = {}): Board {
  const b = createBoard({ id: 'r', name: 'Rail', length: 20, width: 2.5, thickness: 0.75 });
  return { ...b, angleCuts: [{ id: 'm', ...miterCut(FRAME_MITER, b) }], bands: [{ side: { across: 'width', from: 'max' }, type: 't' }], ...over };
}
const maxWidth = (ps: readonly (readonly number[])[]) => Math.max(...ps.map((p) => p[1]!));

describe('a thickness edit that ADDS a joint fault refuses, naming the part (fu 781)', () => {
  it('a mortise: the strip reaching it refuses; short of it does not', () => {
    const m: Mortise = { id: 'mo', face: 'thickness', from: 'max', along: 'length', alongFrom: 'min', station: 10, acrossFrom: 'min', inset: 1, long: 2, short: 0.25, depth: 0.375 };
    const shelf: Board = { ...createBoard({ id: 's', name: 'Shelf', length: 30, width: 12, thickness: 0.75 }), mortises: [m], bands: [{ side: { across: 'width', from: 'min' }, type: 't' }] };
    expect(mortiseFaults(shelf, m, types)).toEqual([]);
    expect(refusal(shelf, 0.5)).toBeNull();
    expect(refusal(shelf, 1.0625)).toBe('Shelf: the thicker edging would run into its mortise 1 — keep the edging thinner or move the mortise first.');
  });
  it('a spline slot and a miter biscuit slot', () => {
    const s: MiterSlot = { id: 's1', end: 'max', stationFrom: 'max', station: 1, long: 0.5, insetFrom: 'min', inset: 0.3125, short: 0.125, depth: 0.25 };
    const b = frame({ miterSlots: [s] });
    const p = slotPrism(b, s)!;
    const reach = 2.5 - maxWidth([...p.mouth, ...p.floor]);
    expect(miterSlotFaults(b, s, types)).toEqual([]);
    expect(refusal(b, reach - 0.01)).toBeNull();
    expect(refusal(b, reach)).toBe('Rail: the thicker edging would run into its spline slot — keep the edging thinner or move the slot first.');
    // A biscuit slot on the miter is named one; its reach is its JUDGED lens's.
    const k = biscuitSpec('0');
    const bs: MiterSlot = { ...s, biscuit: '0', long: k.long, short: k.short, depth: k.depth, station: 0.1 };
    const bb = frame({ miterSlots: [bs] });
    const lens = biscuitLens(bb, bs, 'judged')!;
    const lensReach = 2.5 - maxWidth([...lens.near, ...lens.far]);
    expect(miterSlotFaults(bb, bs, types)).toEqual([]);
    expect(refusal(bb, lensReach - 0.01)).toBeNull();
    expect(refusal(bb, lensReach)).toBe('Rail: the thicker edging would run into its biscuit slot — keep the edging thinner or move the slot first.');
  });
  it('a key kerf', () => {
    const k: MiterKey = { id: 'k1', end: 'max', line: 'thickness', from: 'min', at: 0.3125, kerf: 0.125, depth: 0.5 };
    const b = frame({ miterKeys: [k] });
    const p = keyPrism(b, k)!;
    const reach = 2.5 - maxWidth([...p.near, ...p.far]);
    expect(miterKeyFaults(b, k, types)).toEqual([]);
    expect(refusal(b, reach - 0.01)).toBeNull();
    expect(refusal(b, reach)).toBe('Rail: the thicker edging would run into its key kerf — keep the edging thinner or move the kerf first.');
  });
  it('a face biscuit slot (a top\'s underside, banded on its width-max edge)', () => {
    const sp = biscuitSpec('20');
    const s: BiscuitSlot = { id: 'f1', face: 'thickness', from: 'min', along: 'length', alongFrom: 'min', station: 10, long: sp.long,
      acrossFrom: 'min', inset: (11.25 - sp.short) / 2, short: sp.short, depth: sp.depth, biscuit: '20' };
    const top: Board = { ...createBoard({ id: 'a', name: 'Top', length: 36, width: 11.25, thickness: 0.75 }), biscuitSlots: [s], bands: [{ side: { across: 'width', from: 'max' }, type: 't' }] };
    const lens = faceBiscuitLens(top, s, 'judged');
    const reach = 11.25 - maxWidth([...lens.near, ...lens.far]);
    expect(biscuitSlotFaults(top, s, types)).toEqual([]);
    expect(refusal(top, reach - 0.01)).toBeNull();
    expect(refusal(top, reach)).toBe('Top: the thicker edging would run into its biscuit slot — keep the edging thinner or move the slot first.');
  });
});

describe('the edit rule: a fault the part already has is KEPT (fu 781)', () => {
  it('a slot the stored tape already reaches: a thicker tape is not refused for it', () => {
    const s: MiterSlot = { id: 's1', end: 'max', stationFrom: 'max', station: 1, long: 0.5, insetFrom: 'min', inset: 0.3125, short: 0.125, depth: 0.25 };
    const thick = { ...tape, thickness: 2.2 };
    const all = [BUILT_IN_BAND, thick];
    const b = frame({ miterSlots: [s] });
    expect(miterSlotFaults(b, s, all)).toEqual(['meets']);
    const rows = initialBandRows(all).map((r) => (r.id === 't' ? { ...r, draft: { ...r.draft, thickness: '2.3' } } : r));
    expect(planBandTypes(rows, all, ctx(b))).toEqual([BUILT_IN_BAND, { ...thick, thickness: 2.3 }]);
  });
  it('a part not using the edited type is not judged', () => {
    const s: MiterSlot = { id: 's1', end: 'max', stationFrom: 'max', station: 1, long: 0.5, insetFrom: 'min', inset: 0.3125, short: 0.125, depth: 0.25 };
    const b = frame({ miterSlots: [s], bands: [] });
    expect(refusal(b, 2.4)).toBeNull();
  });
});
