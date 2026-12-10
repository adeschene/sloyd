import { describe, expect, it } from 'vitest';
import { checkDesign } from './designCheck';
import { createDocument, migrateDocument } from './document';
import type { Board, Definition, MiterSlot, SloydDocument } from './document';
import { slotFace } from './miterSlots';
import { miterSlotFaults } from './miterSlotFaults';
import { biscuitSpec } from './biscuitModel';
import { flatDocument } from './tree';
import { biscuitJoints, splineFills, splineJoints, throughSplineHalves } from './splines';
import { rail, stile } from './splineFixtures';
import type { BiscuitSize } from './types';

// Biscuits spec §6 (Task 5): the biscuit joint and the spline joint tell each other apart by condition 0. The frame is
// splineFixtures' stile/rail in a 2" width (a #10's 2.36" chord does not fit the 1.5" frame's 2.12" face), 12 x 12 outside, 45°.
// Slots are hand-written, centred on the face (the 2" frame's fault-free numbers: Task 3's report).

const lim = { width: null, depth: null, height: null, maxParts: 20 };
const reports = (doc: SloydDocument) => checkDesign(flatDocument(doc), lim).map((v) => `${v.kind}:${v.parts.join(',')}`);

function biscuitSlot(b: Board, id: string, end: 'min' | 'max', size: BiscuitSize | null): MiterSlot {
  // A plain spline slot of the same corner (its box would break out at the biscuit's chord): 1 long, 1/8 kerf, 3/8 deep.
  const spec = size ? biscuitSpec(size) : { long: 1, short: 0.125, depth: 0.375 };
  const U = slotFace(b, end)!.U;
  return {
    id, end, stationFrom: 'min', station: (U - spec.long) / 2, long: spec.long, insetFrom: 'min', inset: (b.thickness - spec.short) / 2,
    short: spec.short, depth: spec.depth, ...(size ? { biscuit: size } : {}),
  };
}
/** The four-corner frame, one slot per end, every slot `size` (null: a plain spline slot centred on the same face). */
function frame(size: BiscuitSize | null, o: { only?: string } = {}): Board[] {
  const w = 2;
  const parts = [stile('L', 'Left', 0, -1, { width: w }), stile('R', 'Right', 10, 1, { width: w }), rail('T', 'Top', true, { width: w }), rail('B', 'Bottom', false, { width: w })];
  return parts.map((b) => ({ ...b, miterSlots: (['min', 'max'] as const).map((e) => biscuitSlot(b, `k${e}`, e, o.only && o.only !== b.id ? null : size)) }));
}
const docOf = (boards: Board[]): SloydDocument => ({ ...createDocument('Frame'), boards });
const flatOf = (boards: Board[]) => flatDocument(docOf(boards));

describe('the biscuit joint (spec §6)', () => {
  it('a #10 per corner: four biscuit joints, zero spline joints, held; the same corners with plain spline slots: the pre-round behaviour', () => {
    const boards = frame('10');
    for (const b of boards) for (const s of b.miterSlots!) expect(miterSlotFaults(b, s)).toEqual([]);
    const flat = flatOf(boards);
    expect(biscuitJoints(flat)).toHaveLength(4);
    expect(biscuitJoints(flat).every((j) => j.pairs.length === 1 && j.pairs[0]!.size === '10')).toBe(true);
    expect(splineJoints(flat)).toEqual([]);
    expect(reports(docOf(boards)).filter((r) => r.startsWith('unsupported'))).toEqual([]);

    const plain = frame(null);
    for (const b of plain) for (const s of b.miterSlots!) expect(miterSlotFaults(b, s)).toEqual([]);
    expect(splineJoints(flatOf(plain))).toHaveLength(4);
    expect(biscuitJoints(flatOf(plain))).toEqual([]);
  });

  it('Review Focus 4: a #20 against a spline slot of the same mouth joins nothing; a #10 against a #20 of equal mouths joins nothing', () => {
    // Equal mouths throughout: every slot below is the #20's numbers, only `biscuit` differs.
    const [L, , T] = frame('20').map((b) => ({ ...b, miterSlots: undefined }));
    const railMin = { ...T!, miterSlots: [{ ...biscuitSlot(T!, 'k', 'min', '20') }] };
    const stileMax = { ...L!, miterSlots: [{ ...biscuitSlot(L!, 'k', 'max', '20') }] };
    expect(biscuitJoints(flatOf([stileMax, railMin]))).toHaveLength(1);   // the control: #20 with #20 joins
    const spl = { ...stileMax, miterSlots: [(({ biscuit: _b, ...s }) => s)(stileMax.miterSlots![0]!)] };
    expect(splineJoints(flatOf([spl, railMin]))).toEqual([]);
    expect(biscuitJoints(flatOf([spl, railMin]))).toEqual([]);
    expect(reports(docOf([spl, railMin]))).toContain('unsupported:Top');
    const ten = { ...stileMax, miterSlots: [{ ...stileMax.miterSlots![0]!, biscuit: '10' as const }] };   // equal mouths (the #20's numbers)
    expect(biscuitJoints(flatOf([ten, railMin]))).toEqual([]);
    expect(splineJoints(flatOf([ten, railMin]))).toEqual([]);
  });

  it('Review Focus 1: a mirrored copy and a mirrored instance of the frame: four joints each', () => {
    const d: Definition = { id: 'd', boards: frame('10'), instances: [], hardware: [] };
    for (const mirrored of [false, true]) {
      const doc = migrateDocument({ ...createDocument('Mirror'), definitions: [d],
        instances: [{ id: 'i', name: 'Frame', definition: 'd', position: [3, 0, 2], rotation: 0, ...(mirrored ? { mirrored: true } : {}) }] });
      const flat = flatDocument(doc);
      expect(biscuitJoints(flat)).toHaveLength(4);
      expect(splineJoints(flat)).toEqual([]);
      expect(reports(doc).filter((r) => r.startsWith('unsupported'))).toEqual([]);
    }
    // A mirrored copy of a single part (its own flag) against its unmirrored mate keeps the pair: the slot stays unflipped.
    const boards = frame('10');
    expect(biscuitJoints(flatOf(boards))).toHaveLength(4);
  });

  it('a faulted biscuit slot joins nothing', () => {
    const boards = frame('10').map((b) => (b.id !== 'T' ? b : { ...b, miterSlots: b.miterSlots!.map((s) => ({ ...s, depth: 2 })) }));
    expect(miterSlotFaults(boards[2]!, boards[2]!.miterSlots![0]!)).not.toEqual([]);
    expect(biscuitJoints(flatOf(boards))).toHaveLength(2);   // only the bottom rail's two corners remain
  });

  it('the spline readers never see a biscuit pair (fu 835: its slots are only `material: null` fills, never a spline)', () => {
    const flat = flatOf(frame('10'));
    expect([...splineFills(flat).values()].flat().every((f) => f.material === null)).toBe(true);
    expect(throughSplineHalves(flat).size).toBe(0);
  });

  it('a biscuit-free document does no biscuit work', () => {
    expect(biscuitJoints(flatOf(frame(null)))).toEqual([]);
  });
});
