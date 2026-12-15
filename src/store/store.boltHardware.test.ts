import { beforeEach, describe, expect, it } from 'vitest';
import { useStore, HOLE_TILT_PAST_BOUND } from './store';
import { createBoard, createDocument, worldParts } from '../document/document';
import { defaultBoltAndNut } from '../document/holes';
import { slopeOf } from '../document/lean';
import { hardwareTotals } from '../document/hardware';

/*
 * Fu 1090 (spec §5): the Bolt and nut preset's rows, its bolt, nut and washer types and its three links are ONE edit (one
 * undo entry); a second use finds the types again; a refused row writes nothing.
 */
const s = () => useStore.getState();
const part = (id: string) => createBoard({ id, name: id, length: 30, width: 11.25, thickness: 1.5 });
const at = (id: string) => worldParts(s().doc).find((b) => b.id === id)!;
const bolted = (id = 'a') => defaultBoltAndNut(at(id), false);
const totalOf = (i: number) => hardwareTotals(s().doc)[i]!.total;

beforeEach(() => s().replaceDocument({ ...createDocument('T'), boards: [part('a'), part('b')] }));

describe('addHoleRows with opts.bolt (fu 1090)', () => {
  it('adds three types and three links to the row, in ONE undo entry', () => {
    const before = s().doc;
    const past = s().past.length;
    expect(s().addHoleRows('a', [bolted()], undefined, { bolt: true })).toBeNull();
    expect(s().past.length).toBe(past + 1);
    const row = at('a').holes[0]!;
    expect(s().doc.hardwareTypes).toHaveLength(3);
    expect(at('a').hardware).toEqual(s().doc.hardwareTypes.map((t) => ({ type: t.id, count: 1, row: row.id })));
    s().undo();
    expect(s().doc).toBe(before);
    expect(s().doc.hardwareTypes).toEqual([]);
    expect(at('a').hardware).toEqual([]);
  });

  it('a second use adds no type and three more links; totals are 2 each, and the first row at count 3 makes the bolt 4', () => {
    s().addHoleRows('a', [bolted()], undefined, { bolt: true });
    s().addHoleRows('a', [{ ...bolted(), station: 5 }], undefined, { bolt: true });
    expect(s().doc.hardwareTypes).toHaveLength(3);
    expect(at('a').hardware).toHaveLength(6);
    expect(hardwareTotals(s().doc).map((t) => t.total)).toEqual([2, 2, 2]);
    const first = at('a').holes[0]!;
    const { id, ...rest } = first;
    expect(s().updateHoleRow('a', id, { ...rest, count: 3 })).toBeNull();
    expect(totalOf(0)).toBe(4);
  });

  it('a tilted row past the bound is refused and the types are unchanged', () => {
    const before = s().doc;
    expect(s().addHoleRows('a', [{ ...bolted(), tiltAlong: slopeOf(46) }], undefined, { bolt: true })).toBe(HOLE_TILT_PAST_BOUND);
    expect(s().doc).toBe(before);
    expect(s().doc.hardwareTypes).toEqual([]);
  });

  it('without opts.bolt nothing is linked', () => {
    s().addHoleRows('a', [bolted()]);
    expect(s().doc.hardwareTypes).toEqual([]);
    expect(at('a').hardware).toEqual([]);
  });

  it('on a Shape user the links land on the Shape: both users resolve them', () => {
    s().linkBoards(['a', 'b']);
    expect(s().doc.shapes).toHaveLength(1);
    expect(s().addHoleRows('a', [bolted()], undefined, { bolt: true })).toBeNull();
    const row = s().doc.shapes[0]!.holes[0]!;
    const links = s().doc.hardwareTypes.map((t) => ({ type: t.id, count: 1, row: row.id }));
    expect(s().doc.shapes[0]!.hardware).toEqual(links);
    expect(at('a').hardware).toEqual(links);
    expect(at('b').hardware).toEqual(links);
  });

  it('on a metric document the three types are named M8', () => {
    const T = 38 / 25.4;
    s().replaceDocument({
      ...createDocument('T'), units: { display: 'metric-mm', precision: 16 },
      boards: [createBoard({ id: 'm', name: 'm', length: 30, width: 11.25, thickness: T })],
    });
    expect(s().addHoleRows('m', [defaultBoltAndNut(at('m'), true)], undefined, { bolt: true })).toBeNull();
    expect(s().doc.hardwareTypes.map((t) => t.name)).toEqual(['M8 × 25 mm hex bolts', 'M8 nuts', 'M8 washers']);
  });
});

describe('opts.library with opts.bolt (fu 1094)', () => {
  it('the priced library nut is adopted in the same edit; a second use reuses it', () => {
    const nut = { id: 'lib-nut', name: '5/16" nuts', packSize: 50, pricePerPack: 7 };
    const past = s().past.length;
    expect(s().addHoleRows('a', [bolted()], undefined, { bolt: true, library: [nut] })).toBeNull();
    expect(s().past.length).toBe(past + 1);
    expect(s().doc.hardwareTypes[1]).toEqual(nut);
    s().addHoleRows('a', [{ ...bolted(), station: 5 }], undefined, { bolt: true, library: [nut] });
    expect(s().doc.hardwareTypes).toHaveLength(3);
    expect(hardwareTotals(s().doc).map((t) => t.total)).toEqual([2, 2, 2]);
  });
});
