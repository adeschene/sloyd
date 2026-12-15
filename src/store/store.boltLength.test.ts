import { beforeEach, describe, expect, it } from 'vitest';
import { useStore } from './store';
import { createBoard, createDocument } from '../document/document';
import type { Board, HardwareType, HardwareUse, HoleRow, SloydDocument } from '../document/types';
import { worldParts } from '../document/tree';

// fu 1093 (bolt length spec §4): `relinkBolt`, the Holes note's "Use X bolts".
const s = () => useStore.getState();
const setup = (doc: SloydDocument) => {
  useStore.setState({ doc, selectedIds: [], openPath: null, hiddenIds: [], past: [], future: [], tool: 'select', grabbed: null, tapeAnchor: null, tapeHover: null, tapeAxis: null, explode: 0, gesturing: false, gestureSnapshotTaken: false });
};
// The preset's row: 5/16" through, 3/8" deep counterbore, 1/2" deep far-side counterbore. At 2" the 1" bolt is short; the pick is 1-1/2".
const ROW: HoleRow = {
  id: 'h', face: 'thickness', from: 'max', diameter: 11 / 32, depth: 'through', along: 'length', alongFrom: 'min',
  station: 2, count: 2, pitch: 4, acrossFrom: 'min', inset: 1.5, head: 'counterbore', headDiameter: 7 / 8, headDepth: 3 / 8,
  exitHead: 'counterbore', exitHeadDiameter: 7 / 8, exitHeadDepth: 1 / 2,
};
const STALE: HardwareType = { id: 's', name: '5/16" × 1" hex bolts', packSize: 1, pricePerPack: null, bolt: { size: '5/16', length: 1 } };
const NUT: HardwareType = { id: 'n', name: '5/16" nuts', packSize: 1, pricePerPack: null };
const load = (T: number, hardware: HardwareUse[], types: HardwareType[] = [STALE, NUT]) =>
  setup({ ...createDocument('T'), hardwareTypes: types, boards: [createBoard({ id: 'p', length: 30, width: 11.25, thickness: T, holes: [ROW], hardware })] });
const part = () => worldParts(s().doc).find((b) => b.id === 'p') as Board;
const LINKS: HardwareUse[] = [{ type: 'n', count: 1, row: 'h' }, { type: 's', count: 1, row: 'h', per: 2 }];

describe('relinkBolt (fu 1093 §4)', () => {
  beforeEach(() => load(2, LINKS));

  it('moves the link to a new declared 1-1/2" type, keeping count and per; the nut and the stale type stay', () => {
    s().relinkBolt('p', 'h', 's');
    const made = s().doc.hardwareTypes.find((t) => t.name === '5/16" × 1-1/2" hex bolts')!;
    expect(made.bolt).toEqual({ size: '5/16', length: 1.5 });
    expect(s().doc.hardwareTypes.map((t) => t.id)).toEqual(['s', 'n', made.id]);
    expect(part().hardware).toContainEqual({ type: made.id, count: 1, row: 'h', per: 2 });
    expect(part().hardware).toContainEqual({ type: 'n', count: 1, row: 'h' });
    expect(part().hardware.some((u) => u.type === 's')).toBe(false);
  });

  it('is one undo entry', () => {
    const before = s().doc;
    s().relinkBolt('p', 'h', 's');
    expect(s().past).toHaveLength(1);
    s().undo();
    expect(s().doc).toEqual(before);
  });

  it('the row already links the planned bolt: the stale link goes, the other is kept as it is', () => {
    const fit: HardwareType = { id: 'f', name: '5/16" × 1-1/2" hex bolts', packSize: 1, pricePerPack: null, bolt: { size: '5/16', length: 1.5 } };
    load(2, [...LINKS, { type: 'f', count: 3, row: 'h' }], [STALE, NUT, fit]);
    s().relinkBolt('p', 'h', 's');
    expect(part().hardware.filter((u) => u.row === 'h')).toEqual(expect.arrayContaining([{ type: 'f', count: 3, row: 'h' }]));
    expect(part().hardware.some((u) => u.type === 's')).toBe(false);
    expect(s().doc.hardwareTypes).toHaveLength(3);
  });

  it('nothing is written while the bolt fits', () => {
    load(1.5, LINKS);
    const before = s().doc;
    s().relinkBolt('p', 'h', 's');
    expect(s().doc).toBe(before);
    expect(s().past).toHaveLength(0);
  });

  it('nothing for a link the row does not have, or an unknown part', () => {
    const before = s().doc;
    s().relinkBolt('p', 'h', 'n');
    s().relinkBolt('zz', 'h', 's');
    expect(s().doc).toBe(before);
  });

  it('refused while exploded', () => {
    useStore.setState({ explode: 1 });
    const before = s().doc;
    s().relinkBolt('p', 'h', 's');
    expect(s().doc).toBe(before);
  });

  it('a shaped part: the link lives on the Shape, edited once for every user', () => {
    const shape = { ...createBoard({ id: 's1', length: 30, width: 11.25, thickness: 2, holes: [ROW], hardware: LINKS }) };
    const user = (id: string, x: number) => ({ id, name: id, shape: 's1', position: [x, 0, 0] });
    setup({ ...createDocument('T'), hardwareTypes: [STALE, NUT], shapes: [shape], boards: [user('u1', 0), user('u2', 40)] as unknown as Board[] });
    s().relinkBolt('u1', 'h', 's');
    const parts = worldParts(s().doc);
    for (const id of ['u1', 'u2']) expect(parts.find((b) => b.id === id)!.hardware.some((u) => u.type === 's')).toBe(false);
    expect(s().doc.shapes[0]!.hardware.some((u) => u.type === 's')).toBe(false);
  });
});

describe('the Bolt and nut preset declares on a reused type (fu 1093 §3)', () => {
  it('an undeclared project bolt type of the planned name gains the declaration, in the same edit', () => {
    const undeclared: HardwareType = { id: 'u', name: '5/16" × 1" hex bolts', packSize: 10, pricePerPack: 2 };
    setup({ ...createDocument('T'), hardwareTypes: [undeclared], boards: [createBoard({ id: 'p', length: 30, width: 11.25, thickness: 1.5 })] });
    const { id: _i, ...row } = ROW;
    expect(s().addHoleRows('p', [row], undefined, { bolt: true })).toBeNull();
    expect(s().doc.hardwareTypes[0]).toEqual({ ...undeclared, bolt: { size: '5/16', length: 1 } });
    expect(s().past).toHaveLength(1);
  });
});
