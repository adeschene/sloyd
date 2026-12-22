import { describe, expect, it } from 'vitest';
import { CURRENT_VERSION, DocumentError, createBoard, createDocument, migrateDocument } from './document';
import type { Board } from './types';

/** Schema 45 (Dominos spec §4): `Mortise.domino` and the `HardwareType.domino` marker. No step. */
const raw = (over: object, version = 45) => JSON.parse(JSON.stringify({ ...createDocument('T'), version, ...over }));
const part = (over: object = {}) => ({ ...createBoard({ id: 'b1', name: 'Leg', length: 30, width: 3, thickness: 3 }), ...over });
const mort = (over: object = {}) => ({ id: 'm1', face: 'width', from: 'min', along: 'length', alongFrom: 'min', station: 1, acrossFrom: 'min', inset: 0.5, long: 1.2, short: 0.3, depth: 0.8, ...over });
const loadMortises = (list: object[], version = 45) => (migrateDocument(raw({ boards: [part({ mortises: list })] }, version)).boards[0] as Board).mortises;
const type = (over: object = {}) => ({ id: 't1', name: 'Domino 5 x 30', packSize: 100, pricePerPack: null, ...over });

describe('schema 45: Mortise.domino (fu 899)', () => {
  it('a blind mortise naming a size keeps it', () => {
    expect(loadMortises([mort({ domino: '8x50' })])![0]!.domino).toBe('8x50');
  });
  it.each(['8X50', '8x51', '', 'x', 8, null, true])('a domino of %j drops that mortise and keeps the others', (z) => {
    const out = loadMortises([mort({ domino: z }), mort({ id: 'm2' })]);
    expect(out!.map((m) => m.id)).toEqual(['m2']);
  });
  it('a mortise without the key loads with no key', () => {
    const m = loadMortises([mort()])![0]!;
    expect('domino' in m).toBe(false);
  });
  it('a through mortise or a stepped mortise naming a size is dropped (a Domino mortise is blind and step-free)', () => {
    const through = mort({ domino: '5x30', through: true, depth: undefined });
    const stepped = mort({ id: 'm3', domino: '5x30', haunchSide: 'min', haunchLong: 0.5, haunchDepth: 0.2 });
    expect(loadMortises([through, stepped, mort({ id: 'ok', domino: '5x30' })])!.map((m) => m.id)).toEqual(['ok']);
  });
  it('a v44 file with no Domino loads byte for byte but for version', () => {
    const over = { boards: [part({ mortises: [mort()] })], hardwareTypes: [type()] };
    const a = migrateDocument(raw(over, 44));
    expect(a.version).toBe(CURRENT_VERSION);
    expect(JSON.stringify(a)).toBe(JSON.stringify(migrateDocument(raw(over, 45))));
    expect(JSON.stringify(a)).not.toContain('domino');
  });
});

describe('schema 45: the HardwareType.domino marker (fu 899)', () => {
  const types = (list: object[]) => migrateDocument(raw({ hardwareTypes: list })).hardwareTypes;
  it('keeps a size, the first type per size only, and drops an unknown one with the type kept', () => {
    const out = types([type({ domino: '5x30' }), type({ id: 't2', name: 'Other', domino: '5x30' }), type({ id: 't3', name: 'Third', domino: 'x' })]);
    expect(out.map((t) => t.domino)).toEqual(['5x30', undefined, undefined]);
    expect('domino' in out[1]!).toBe(false);
    expect('domino' in out[2]!).toBe(false);
    expect(out).toHaveLength(3);
  });
});

/** Schema 46 (DF 700 sizes spec, fu 916): eight more sizes of the same keys. No step. */
describe('schema 46: the DF 700 sizes (fu 916)', () => {
  const NEW = ['8x80', '8x100', '10x80', '10x100', '12x100', '12x140', '14x100', '14x140'] as const;
  it('this build writes 48', () => expect(CURRENT_VERSION).toBe(93));
  it.each(NEW)('%s: a mortise and a marker naming it are kept', (z) => {
    const d = migrateDocument(raw({ boards: [part({ mortises: [mort({ domino: z })] })], hardwareTypes: [type({ domino: z })] }, 46));
    expect((d.boards[0] as Board).mortises![0]!.domino).toBe(z);
    expect(d.hardwareTypes[0]!.domino).toBe(z);
  });
  it('a v45 file with DF 500 Dominos loads with every mark and marker, unchanged but for version', () => {
    const over = { boards: [part({ mortises: [mort({ domino: '5x30' })] })], hardwareTypes: [type({ domino: '5x30' })] };
    const a = migrateDocument(raw(over, 45));
    expect(a.version).toBe(93);
    expect(JSON.stringify(a)).toBe(JSON.stringify(migrateDocument(raw(over, 46))));
    expect((a.boards[0] as Board).mortises![0]!.domino).toBe('5x30');
    expect(a.hardwareTypes[0]!.domino).toBe('5x30');
  });
  it('a v52 file is refused', () => {
    expect(() => migrateDocument(raw({}, 94))).toThrow(DocumentError);
  });
});
