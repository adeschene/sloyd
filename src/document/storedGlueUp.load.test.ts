import { describe, expect, it } from 'vitest';
import { CURRENT_VERSION, DocumentError, createBoard, createDocument, migrateDocument } from './document';
import type { Board } from './types';

/** Schema 61 (stored glue-up spec §1, fu 556): `glueUp: { strips }`, an integer 2..24, SHARED; malformed drops the KEY (the part
 *  stays); well-formed on end grain or a sheet good is KEPT (ignored by every output). */
const raw = (over: object, version = CURRENT_VERSION) => JSON.parse(JSON.stringify({ ...createDocument('T'), version, ...over }));
const part = (over: object) => ({ ...createBoard({ id: 'b1', name: 'Top', material: 'pine', length: 40, width: 22, thickness: 0.75 }), ...over });
const loadPart = (over: object, version = CURRENT_VERSION) => migrateDocument(raw({ boards: [part(over)] }, version)).boards[0] as Board;

describe('schema 61: a stored glue-up (fu 556)', () => {
  it('CURRENT_VERSION is 61', () => expect(CURRENT_VERSION).toBe(80));
  it('a version  72 file is refused', () => {
    expect(() => migrateDocument(raw({ boards: [part({})] }, 81))).toThrow(DocumentError);
  });
  it('{ strips: 4 } loads on a plain part', () => expect(loadPart({ glueUp: { strips: 4 } }).glueUp).toEqual({ strips: 4 }));
  it('{ strips: 4 } loads on a Shape', () => {
    const shape = { id: 's1', length: 40, width: 22, thickness: 0.75, material: 'pine', grain: 'length', posture: 'flat', cuts: [], angleCuts: [],
      holes: [], curves: [], profiles: [], bands: [], cornerRule: 'long', hardware: [], glueUp: { strips: 4 } };
    const d = migrateDocument(raw({ shapes: [shape], boards: [
      { id: 'a', name: 'A', position: [0, 0, 0], rotation: 0, shape: 's1' }, { id: 'b', name: 'B', position: [0, 0, 30], rotation: 0, shape: 's1' }] }));
    expect(d.shapes[0]!.glueUp).toEqual({ strips: 4 });
  });
  for (const bad of [{ strips: 1 }, { strips: 25 }, { strips: 2.5 }, { strips: '4' }, {}, 4, null]) {
    it(`drops the key, keeps the part: ${JSON.stringify(bad)}`, () => {
      const b = loadPart({ glueUp: bad });
      expect(b.name).toBe('Top');
      expect('glueUp' in b).toBe(false);
    });
  }
  it('the bounds 2 and 24 load', () => {
    expect(loadPart({ glueUp: { strips: 2 } }).glueUp).toEqual({ strips: 2 });
    expect(loadPart({ glueUp: { strips: 24 } }).glueUp).toEqual({ strips: 24 });
  });
  it('kept on an end-grain part', () => expect(loadPart({ grain: 'thickness', glueUp: { strips: 3 } }).glueUp).toEqual({ strips: 3 }));
  it('kept on a sheet good', () => expect(loadPart({ material: 'plywood', glueUp: { strips: 3 } }).glueUp).toEqual({ strips: 3 }));
  it('only strips is stored', () => expect(loadPart({ glueUp: { strips: 3, extra: 1 } }).glueUp).toEqual({ strips: 3 }));
  it('a v60 document without glueUp loads as before but the version', () => {
    const a = migrateDocument(raw({ boards: [part({})] }, 60));
    const b = migrateDocument(raw({ boards: [part({})] }));
    expect(JSON.stringify({ ...a, version: 0 })).toBe(JSON.stringify({ ...b, version: 0 }));
    expect('glueUp' in a.boards[0]!).toBe(false);
  });
});
