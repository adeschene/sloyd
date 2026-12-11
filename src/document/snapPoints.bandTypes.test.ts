import { describe, expect, it } from 'vitest';
import { createBoard } from './document';
import { miterCut } from './angleCuts';
import { snapPointsFor } from './snapPoints';
import { moveCandidates } from '../viewport/moveCandidates';
import type { BandType, Board, BiscuitSlot, MiterKey, MiterSlot, Mortise } from './types';

/*
 * fu 783: snap points judge a mortise, miter slot, face slot and key kerf clean or faulted with the DOCUMENT's band types, as the
 * drawing does (`holeDrawing`, `BoardMesh`). Today the band term never changes a point (it faults only a feature still inside the
 * stock, where the clean and the clipped outline agree: probed on a kerf, a stopped and a through slot, a plain and a stepped
 * mortise), so the plumbing is pinned directly: a part carrying ONE feature kind, banded, is given a band type list that records
 * being read, and each decider (the only readers of band types in `snapPointsFor`) must read it.
 */
const tape: BandType = { id: 't', name: 'Tape', kind: 'tape', thickness: 0.02, lengthAllowance: 0, tapeWidth: 1, pricePerFoot: null };
/** A band type list that counts its reads. */
function watched(): { types: readonly BandType[]; reads: () => number } {
  let n = 0;
  const types = new Proxy([tape], { get(t, k, r) { n += 1; return Reflect.get(t, k, r); } });
  return { types, reads: () => n };
}
const base = createBoard({ id: 'r', name: 'Rail', length: 20, width: 2.5, thickness: 0.75 });
const mitered = (over: Partial<Board>): Board => ({
  ...base, bands: [{ side: { across: 'width', from: 'max' }, type: 't' }],
  angleCuts: [{ id: 'a', ...miterCut({ end: 'max', across: 'width', longSide: 'min', ratio: 1 }, base) }], ...over,
});
const m: Mortise = { id: 'mo', face: 'thickness', from: 'max', along: 'length', alongFrom: 'min', station: 5, acrossFrom: 'min', inset: 1, long: 2, short: 0.25, depth: 0.375 };
const s: MiterSlot = { id: 's1', end: 'max', stationFrom: 'max', station: 1, long: 0.5, insetFrom: 'min', inset: 0.3125, short: 0.125, depth: 0.25 };
const f: BiscuitSlot = { id: 'f1', face: 'thickness', from: 'min', along: 'length', alongFrom: 'min', station: 8, long: 2.125, acrossFrom: 'min', inset: 0.8, short: 0.16, depth: 0.5, biscuit: '20' };
const k: MiterKey = { id: 'k1', end: 'max', line: 'thickness', from: 'min', at: 0.3125, kerf: 0.125, depth: 0.5 };
const PARTS: [string, Board][] = [
  ['a mortise', { ...base, bands: [{ side: { across: 'width', from: 'max' }, type: 't' }], mortises: [m] }],
  ['a miter slot', mitered({ miterSlots: [s] })],
  ['a face slot', { ...base, bands: [{ side: { across: 'width', from: 'max' }, type: 't' }], biscuitSlots: [f] }],
  ['a key kerf', mitered({ miterKeys: [k] })],
];

describe('snap points judge features with the document\'s band types (fu 783)', () => {
  it.each(PARTS)('snapPointsFor hands them to %s\'s decider', (_, b) => {
    const w = watched();
    snapPointsFor(b, w.types);
    expect(w.reads()).toBeGreaterThan(0);
  });
  it('a part with none of the four never reads them (the four deciders are the only readers)', () => {
    const w = watched();
    snapPointsFor({ ...base, bands: [{ side: { across: 'width', from: 'max' }, type: 't' }] }, w.types);
    expect(w.reads()).toBe(0);
  });
  it.each(PARTS)('moveCandidates passes them through (%s, selected)', (_, b) => {
    const w = watched();
    moveCandidates([b], [], ['r'], [], false, false, undefined, [], w.types);
    expect(w.reads()).toBeGreaterThan(0);
  });
});
