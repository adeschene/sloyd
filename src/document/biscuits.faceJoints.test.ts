import { describe, expect, it } from 'vitest';
import { checkDesign } from './designCheck';
import { createBoard, createDocument, migrateDocument } from './document';
import type { BiscuitSize, BiscuitSlot, Board, Definition, SloydDocument } from './types';
import { biscuitSpec } from './biscuitModel';
import { biscuitSlotFaults } from './biscuitSlotFaults';
import { biscuitFrame } from './biscuitFixtures';
import { TOUCH } from './checkTolerances';
import { flatDocument } from './tree';
import { biscuitJoints, splineJoints } from './splines';

/*
 * Butt biscuits Task 5 (spec §6): face pairs in `biscuitJoints`, THE recogniser, appended after the miter pairs. A carcase of
 * two upright sides (turned 90: thickness along X, width along Z, `width` min at world z = 11.25) under a flat top (length along
 * X, width along Z): each side's top END slot (face length max, inward −Y) against the top's UNDERSIDE slot (face thickness min,
 * inward +Y). Stations are CHIRAL (2" from the side's width min, i.e. the back), so a missed mirror flip cannot pair by symmetry.
 */

const SP = biscuitSpec('20');
const T = 0.75;
const lim = { width: null, depth: null, height: null, maxParts: 20 };
const reports = (doc: SloydDocument) => checkDesign(flatDocument(doc), lim).map((v) => `${v.kind}:${v.parts.join(',')}`);
const docOf = (boards: Board[], over: Partial<SloydDocument> = {}): SloydDocument => ({ ...createDocument('Carcase'), boards, ...over });
const flatOf = (boards: Board[]) => flatDocument(docOf(boards));

function slot(id: string, o: Omit<BiscuitSlot, 'id' | 'long' | 'short' | 'depth' | 'biscuit'> & Partial<BiscuitSlot>, size: BiscuitSize = '20'): BiscuitSlot {
  const sp = biscuitSpec(size === '20' ? '20' : size);
  return {
    id, face: o.face, from: o.from, along: o.along, alongFrom: o.alongFrom, station: o.station, long: o.long ?? sp.long,
    acrossFrom: o.acrossFrom, inset: o.inset, short: o.short ?? sp.short, depth: o.depth ?? sp.depth, biscuit: o.biscuit ?? size,
  };
}
const centre = (T - SP.short) / 2;
/** A side's top end slot: chord along the width, 2" from its width min (the back), centred across the thickness. */
const endSlot = (id: string, o: Partial<BiscuitSlot> = {}) =>
  slot(id, { face: 'length', from: 'max', along: 'width', alongFrom: 'min', station: 2, acrossFrom: 'min', inset: centre, ...o });
/** The top's underside slot over a side: chord along the width, 2" from the width MAX (the back, world z = 11.25), across the
 *  length from `acrossFrom`'s end, centred over the side's thickness. */
const underSlot = (id: string, acrossFrom: 'min' | 'max', o: Partial<BiscuitSlot> = {}) =>
  slot(id, { face: 'thickness', from: 'min', along: 'width', alongFrom: 'max', station: 2, acrossFrom, inset: centre, ...o });

const side = (id: string, name: string, x: number, slots: BiscuitSlot[]) =>
  createBoard({ id, name, length: 30, width: 11.25, thickness: T, posture: 'upright', rotation: 90, position: [x, 0, 0], biscuitSlots: slots });
const top = (slots: BiscuitSlot[], id = 'T', name = 'Top') =>
  createBoard({ id, name, length: 36, width: 11.25, thickness: T, position: [0, 30, 0], biscuitSlots: slots });
function carcase(o: { l?: Partial<BiscuitSlot>; tl?: Partial<BiscuitSlot> } = {}): Board[] {
  return [
    side('L', 'Left', 0, [endSlot('e', o.l)]),
    side('R', 'Right', 36 - T, [endSlot('e')]),
    top([underSlot('ul', 'min', o.tl), underSlot('ur', 'max')]),
  ];
}
const faultFree = (boards: Board[]) => { for (const b of boards) for (const s of b.biscuitSlots ?? []) expect(biscuitSlotFaults(b, s)).toEqual([]); };

describe('the miter pairs as last round (spec §6)', () => {
  it('the #10 frame: last round\'s output (recorded before this task) deep-equals, with kind miter added', () => {
    const m = (sa: string, sb: string) => ({ kind: 'miter', sa, sb, size: '10' });
    expect(biscuitJoints(flatOf(biscuitFrame('10')))).toEqual([
      { a: 0, b: 2, pairs: [m('kmax', 'kmin')] }, { a: 0, b: 3, pairs: [m('kmin', 'kmin')] },
      { a: 1, b: 2, pairs: [m('kmax', 'kmax')] }, { a: 1, b: 3, pairs: [m('kmin', 'kmax')] },
    ]);
  });
});

describe('face pairs (spec §6)', () => {
  it('a side\'s end slot and the top\'s underside slot pair: two face joints, kind face, appended, no spline joint', () => {
    const boards = carcase();
    faultFree(boards);
    const flat = flatOf(boards);
    expect(biscuitJoints(flat)).toEqual([
      { a: 0, b: 2, pairs: [{ kind: 'face', sa: 'e', sb: 'ul', size: '20' }] },
      { a: 1, b: 2, pairs: [{ kind: 'face', sa: 'e', sb: 'ur', size: '20' }] },
    ]);
    expect(splineJoints(flat)).toEqual([]);
  });

  it('refused when the sizes differ (a #10 marker on #20 numbers, fault-free)', () => {
    const boards = carcase({ tl: { biscuit: '10' } });
    faultFree(boards);
    expect(biscuitJoints(flatOf(boards)).map((j) => [j.a, j.b])).toEqual([[1, 2]]);
  });

  it('refused when one slot is faulted (the top\'s slot cut deeper than the top: breaks out), the mouth unchanged', () => {
    const boards = carcase({ tl: { depth: T + 0.1 } });
    expect(biscuitSlotFaults(boards[2]!, boards[2]!.biscuitSlots![0]!)).not.toEqual([]);
    expect(biscuitSlotFaults(boards[0]!, boards[0]!.biscuitSlots![0]!)).toEqual([]);
    expect(biscuitJoints(flatOf(boards)).map((j) => [j.a, j.b])).toEqual([[1, 2]]);
  });

  it('refused when the mouths are offset by 2·TOUCH along the chord; the same offset on both pairs again', () => {
    const boards = carcase({ tl: { station: 2 + 2 * TOUCH } });
    faultFree(boards);
    expect(biscuitJoints(flatOf(boards)).map((j) => [j.a, j.b])).toEqual([[1, 2]]);
    const both = carcase({ tl: { station: 2 + 2 * TOUCH }, l: { station: 2 + 2 * TOUCH } });
    faultFree(both);
    expect(biscuitJoints(flatOf(both)).map((j) => [j.a, j.b])).toEqual([[0, 2], [1, 2]]);   // the control: moved together, they pair
  });

  it('refused when the normals are not opposed: a short block standing in the side\'s top, its end slot\'s mouth on the side\'s', () => {
    const block = createBoard({ id: 'K', name: 'Block', length: 10, width: 11.25, thickness: T, posture: 'upright', rotation: 90, position: [0, 20, 0], biscuitSlots: [endSlot('e')] });
    const [L, , Top] = carcase();
    faultFree([L!, block, Top!]);
    // Coincident mouths, both inward −Y: no pair.
    expect(biscuitJoints(flatOf([L!, block]))).toEqual([]);
    // The control: the block against the top pairs.
    expect(biscuitJoints(flatOf([block, Top!])).map((j) => [j.a, j.b])).toEqual([[0, 1]]);
  });

  it('each slot is used once, first match wins: a duplicate top in the same place takes nothing from the left side', () => {
    const [L, , Top] = carcase();
    const twin = top([underSlot('ul', 'min')], 'T2', 'Top 2');
    expect(biscuitJoints(flatOf([L!, Top!, twin]))).toEqual([{ a: 0, b: 1, pairs: [{ kind: 'face', sa: 'e', sb: 'ul', size: '20' }] }]);
    // The world order decides: the twin first, it takes the pair.
    expect(biscuitJoints(flatOf([L!, twin, Top!]))).toEqual([{ a: 0, b: 1, pairs: [{ kind: 'face', sa: 'e', sb: 'ul', size: '20' }] }]);
  });

  it('two slots on ONE part never pair (unreachable geometrically: opposed coincident mouths on one part need it ≤ TOUCH thick)', () => {
    // A 1/32"-thick strip slotted on both broad faces at one place: every such slot faults (it breaks out), so nothing pairs.
    const strip = createBoard({ id: 'S', name: 'Strip', length: 12, width: 4, thickness: TOUCH,
      biscuitSlots: [slot('a', { face: 'thickness', from: 'min', along: 'length', alongFrom: 'min', station: 4, acrossFrom: 'min', inset: 1 }),
        slot('b', { face: 'thickness', from: 'max', along: 'length', alongFrom: 'min', station: 4, acrossFrom: 'min', inset: 1 })] });
    expect(biscuitSlotFaults(strip, strip.biscuitSlots![0]!)).not.toEqual([]);
    expect(biscuitJoints(flatOf([strip]))).toEqual([]);
  });

  it('never mixed: a miter frame and a face carcase in one document keep their own pairs, miter first, each kind its own slots', () => {
    const frame = biscuitFrame('20').map((b) => ({ ...b, position: [b.position[0] + 100, b.position[1], b.position[2]] as [number, number, number] }));
    const flat = flatOf([...frame, ...carcase()]);
    const js = biscuitJoints(flat);
    const miterOnly = biscuitJoints(flatOf(frame));
    expect(js.slice(0, miterOnly.length)).toEqual(miterOnly);
    expect(js.slice(miterOnly.length).map((j) => [j.a - 4, j.b - 4, j.pairs.map((p) => p.kind).join()])).toEqual([[0, 2, 'face'], [1, 2, 'face']]);
    expect(miterOnly.every((j) => j.pairs.every((p) => p.kind === 'miter' && p.sa.startsWith('k') && p.sb.startsWith('k')))).toBe(true);
  });

  it('Review Focus 1: an L of one side and the top as a definition, placed plain and MIRRORED: one face joint per copy', () => {
    const [L, , Top] = carcase();
    const tl = { ...Top!, biscuitSlots: [Top!.biscuitSlots![0]!] };
    const d: Definition = { id: 'd', boards: [L!, tl], instances: [], hardware: [] };
    const inst = (id: string, x: number, mirrored: boolean) =>
      ({ id, name: id, definition: 'd', position: [x, 0, 0] as [number, number, number], rotation: 0 as const, ...(mirrored ? { mirrored: true } : {}) });
    const doc = migrateDocument({ ...createDocument('Mirror'), definitions: [d], instances: [inst('i', 0, false), inst('m', 50, true)] });
    const flat = flatDocument(doc);
    // The mirrored copy's side lands at the top's far end, so its slot pairs only if both flags flipped.
    const js = biscuitJoints(flat);
    expect(js).toHaveLength(2);
    expect(js.every((j) => j.pairs.length === 1 && j.pairs[0]!.kind === 'face')).toBe(true);
  });
});

describe('support (inv 39 (d)): a face joint holds toward the floor', () => {
  // A shelf off the floor butting ONE grounded side (a T joint): nothing holds it but the joint. The side's broad face slot
  // (face thickness max at world x = 0.75, chord along the width, 2" from the back) against the shelf's end slot.
  const sideSlot = (o: Partial<BiscuitSlot> = {}) =>
    slot('f', { face: 'thickness', from: 'max', along: 'width', alongFrom: 'min', station: 2, acrossFrom: 'min', inset: 15 + centre, ...o });
  const shelf = (o: Partial<BiscuitSlot> = {}) => createBoard({ id: 'H', name: 'Shelf', length: 20, width: 11.25, thickness: T, position: [T, 15, 0],
    biscuitSlots: [slot('h', { face: 'length', from: 'min', along: 'width', alongFrom: 'max', station: 2, acrossFrom: 'min', inset: centre, ...o })] });

  it('the biscuited shelf is held (no `hangs`); offset by 2·TOUCH it hangs (the control)', () => {
    const joined = [side('L', 'Left', 0, [sideSlot()]), shelf()];
    faultFree(joined);
    expect(biscuitJoints(flatOf(joined))).toHaveLength(1);
    // A lone side and a cantilevered shelf tip either way (the piece's own fault); the joint takes away only `hangs`.
    expect(reports(docOf(joined))).toEqual(['tips:']);
    const offset = [side('L', 'Left', 0, [sideSlot()]), shelf({ station: 2 + 2 * TOUCH })];
    faultFree(offset);
    expect(biscuitJoints(flatOf(offset))).toEqual([]);
    expect(reports(docOf(offset))).toEqual(['hangs:Shelf', 'tips:']);
  });

  it('the brief\'s carcase top is supported, joined or not (it RESTS on the sides\' ends): the joint changes no report', () => {
    const offset = carcase({ tl: { station: 2 + 2 * TOUCH } });
    expect(reports(docOf(offset)).filter((r) => r.startsWith('unsupported'))).toEqual([]);
    expect(reports(docOf(carcase())).filter((r) => r.startsWith('unsupported'))).toEqual([]);
  });
});
