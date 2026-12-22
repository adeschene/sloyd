import { describe, expect, it } from 'vitest';
import { CURRENT_VERSION, createBoard, createDocument, migrateDocument } from './document';
import { mirrorHoleRow, socketPinKeys } from './holes';
import { materialUses } from './materials';
import type { Board, HoleRow } from './types';

// fu 1108, round pegs spec D2: SCHEMA 75, a socket row's picked peg wood `pegMaterial`, only beside the pin group, solid and known.
const ROW: HoleRow = {
  id: 'h1', face: 'width', from: 'min', diameter: 0.75, depth: 1.0625, along: 'length', alongFrom: 'min', station: 10,
  count: 1, pitch: 0, acrossFrom: 'min', inset: 0.75,
};
const RPIN = { pinDiameter: 0.25, pinAt: 0.5, pinAcross: 'thickness', pinFrom: 'min' } as const;
const part = () => createBoard({ id: 'P', name: 'Leg', material: 'maple', length: 20, width: 1.5, thickness: 1.5, position: [0, 0, 0] });
const raw = (b: object, version = CURRENT_VERSION) => JSON.parse(JSON.stringify({ ...createDocument('T'), version, boards: [{ ...part(), ...b }] }));
const loadR = (r: object) => (migrateDocument(raw({ holes: [{ ...ROW, ...r }] })).boards[0] as Board).holes;

describe('schema 75: a round pin\'s peg wood (spec D2)', () => {
  it('this build writes 75; a 78 file is refused', () => {
    expect(CURRENT_VERSION).toBe(88);
    expect(() => migrateDocument(raw({}, 88))).toThrow(/newer version of Sloyd/i);
  });

  it('a solid, known pick beside the pin group loads verbatim', () => {
    expect(loadR({ ...RPIN, pegMaterial: 'oak' })).toEqual([{ ...ROW, ...RPIN, pegMaterial: 'oak' }]);
  });

  it.each([
    ['without the pin group', {}, { ...ROW }],
    ['not a string', RPIN, { ...ROW, ...RPIN }],
    ['unknown', RPIN, { ...ROW, ...RPIN }],
    ['a sheet good', RPIN, { ...ROW, ...RPIN }],
  ])('%s: the KEY is dropped, the row and its pin kept', (name, pin, want) => {
    const pegMaterial = name === 'not a string' ? 3 : name === 'unknown' ? 'teak-nope' : name === 'a sheet good' ? 'plywood' : 'oak';
    expect(loadR({ ...pin, pegMaterial })).toEqual([want]);
  });

  it('is a material use, on a part and on a Shape', () => {
    const b = { ...part(), material: 'pine', holes: [{ ...ROW, ...RPIN, pegMaterial: 'walnut' }] };
    expect(materialUses({ boards: [b], definitions: [], shapes: [] }).has('walnut')).toBe(true);
    const s = { id: 's', name: 'S', material: 'pine', length: 1, width: 1, thickness: 1, holes: [{ ...ROW, ...RPIN, pegMaterial: 'cherry' }] };
    expect(materialUses({ boards: [], definitions: [], shapes: [s as never] }).has('cherry')).toBe(true);
  });

  it('a re-bore (socketPinKeys) and a mirror keep it', () => {
    const r: HoleRow = { ...ROW, ...RPIN, pegMaterial: 'oak' };
    expect(socketPinKeys(r)).toEqual({ ...RPIN, pegMaterial: 'oak' });
    expect(mirrorHoleRow(r, 'thickness').pegMaterial).toBe('oak');
    expect(socketPinKeys({ ...ROW, ...RPIN })).toEqual(RPIN);
  });
});
