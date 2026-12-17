import { describe, expect, it } from 'vitest';
import { CURRENT_VERSION, DocumentError, createBoard, createDocument, migrateDocument } from './document';
import type { Board, Shape } from './types';

const raw = (over: object) => JSON.parse(JSON.stringify({ ...createDocument('T'), version: 19, ...over }));
const part = (over: object = {}) => ({ ...createBoard({ id: 'b1', name: 'Shelf', length: 30, width: 11, thickness: 0.75 }), ...over });
const type = (over: object = {}) => ({ id: 'h1', name: 'Hinge', packSize: 2, pricePerPack: 3.5, ...over });
const users = (id: string) => ({ id, name: id, shape: 's1', position: [0, 0, 0] });
const TYPES = [type(), type({ id: 'h2', name: 'Pull' })];
const board0 = (d: ReturnType<typeof migrateDocument>) => d.boards[0] as Board;
const types = (list: object[]) => migrateDocument(raw({ hardwareTypes: list })).hardwareTypes;
// JSON turns NaN into null, so a NaN price is fed to the loader without the round trip.
const typesNoJson = (list: object[]) => migrateDocument({ ...raw({}), hardwareTypes: list }).hardwareTypes;

describe('loading schema 20 (hardware spec §2.3)', () => {
  it('this build writes 45', () => expect(CURRENT_VERSION).toBe(75));

  it('a v19 document with no hardware fields loads empty everywhere', () => {
    const r = raw({ boards: [part(), users('u1'), users('u2')], shapes: [{ ...createBoard({ id: 's1' }) }], instances: [{ id: 'i1', name: 'A', definition: 'd1', position: [0, 0, 0], rotation: 0 }], definitions: [{ id: 'd1', boards: [part({ id: 'x' })], instances: [] }] });
    for (const o of [r, ...r.boards, ...r.shapes, ...r.definitions]) delete o.hardware;
    delete r.hardwareTypes;
    const d = migrateDocument(r);
    expect(d.version).toBe(75);
    expect(d.hardwareTypes).toEqual([]);
    expect(d.hardware).toEqual([]);
    expect(board0(d).hardware).toEqual([]);
    expect(d.shapes[0]!.hardware).toEqual([]);
    expect(d.definitions[0]!.hardware).toEqual([]);
  });

  describe('types', () => {
    it.each([
      ['empty name', { name: '' }], ['non-string name', { name: 5 }],
      ['packSize 0', { packSize: 0 }], ['packSize 2.5', { packSize: 2.5 }], ['packSize -1', { packSize: -1 }], ['packSize "3"', { packSize: '3' }],
      ['price -1', { pricePerPack: -1 }], ['price "1"', { pricePerPack: '1' }],
    ])('drops a type with %s', (_n, over) => expect(types([type(over)])).toEqual([]));

    it('drops a type with price NaN', () => expect(typesNoJson([type({ pricePerPack: NaN })])).toEqual([]));
    it('keeps a type with pricePerPack absent as null', () => {
      const { pricePerPack: _p, ...t } = type();
      expect(types([t])).toEqual([{ id: 'h1', name: 'Hinge', packSize: 2, pricePerPack: null }]);
    });
    it('re-mints the second of two equal ids', () => {
      const out = types([type(), type({ name: 'Pull' })]);
      expect(out).toHaveLength(2);
      expect(out[0]!.id).toBe('h1');
      expect(out[1]!.id).not.toBe('h1');
    });
    it('dedupes equal names', () => {
      const out = types([type(), type({ id: 'h2' })]);
      expect(out[0]!.name).toBe('Hinge');
      expect(out[1]!.name).not.toBe('Hinge');
    });
  });

  describe('entries', () => {
    const hw = (list: unknown[]) => list as { type: unknown; count: unknown }[];
    const loadPart = (list: unknown[]) => board0(migrateDocument(raw({ hardwareTypes: TYPES, boards: [part({ hardware: list })] }))).hardware;
    const loadDoc = (list: unknown[]) => migrateDocument(raw({ hardwareTypes: TYPES, hardware: list })).hardware;
    const loadShape = (list: unknown[]) =>
      (migrateDocument(raw({ hardwareTypes: TYPES, shapes: [{ ...createBoard({ id: 's1' }), hardware: list }], boards: [users('u1'), users('u2')] })).shapes[0] as Shape).hardware;
    // A definition must be placed to survive repairTree (an unplaced one is dropped).
    const loadDef = (list: unknown[]) =>
      migrateDocument(raw({ hardwareTypes: TYPES, instances: [{ id: 'i1', name: 'A', definition: 'd1', position: [0, 0, 0], rotation: 0 }], definitions: [{ id: 'd1', boards: [part({ id: 'x' })], instances: [], hardware: list }] })).definitions[0]!.hardware;
    for (const [where, load] of [['part', loadPart], ['document', loadDoc], ['shape', loadShape], ['definition', loadDef]] as const) {
      describe(where, () => {
        it.each([['count 0', 0], ['count 1.5', 1.5], ['count 1000', 1000]])('drops %s', (_n, count) =>
          expect(load(hw([{ type: 'h1', count }]))).toEqual([]));
        it('drops a numeric type and an unknown type', () => expect(load(hw([{ type: 7, count: 1 }, { type: 'zz', count: 1 }]))).toEqual([]));
        it('keeps count 999', () => expect(load(hw([{ type: 'h1', count: 999 }]))).toEqual([{ type: 'h1', count: 999 }]));
        it('first entry per type wins', () => expect(load(hw([{ type: 'h1', count: 2 }, { type: 'h1', count: 7 }]))).toEqual([{ type: 'h1', count: 2 }]));
        it('sorts by type', () =>
          expect(load(hw([{ type: 'h2', count: 1 }, { type: 'h1', count: 1 }]))).toEqual([{ type: 'h1', count: 1 }, { type: 'h2', count: 1 }]));
      });
    }
    it('an entry naming a type this file lacks is dropped (types validate before entries)', () =>
      expect(board0(migrateDocument(raw({ hardwareTypes: [], boards: [part({ hardware: [{ type: 'h1', count: 1 }] })] }))).hardware).toEqual([]));
    it('an entry naming a type dropped as malformed is dropped too', () =>
      expect(board0(migrateDocument(raw({ hardwareTypes: [type({ packSize: 0 })], boards: [part({ hardware: [{ type: 'h1', count: 1 }] })] }))).hardware).toEqual([]));
  });

  it('refuses a document newer than the current version', () => expect(() => migrateDocument(raw({ version: 76 }))).toThrow(DocumentError));
});

describe('loading schema 36: hardware links to a part\'s own rows (hardware-from-holes spec §3.3)', () => {
  const row = (id: string) => ({ id, face: 'width', along: 'length', from: 'min', alongFrom: 'min', acrossFrom: 'min', diameter: 0.25, depth: 'through', count: 3, station: 1, pitch: 2, inset: 1 });
  const v = (over: object) => raw({ version: 36, hardwareTypes: TYPES, ...over });
  const hw = (b: Board) => b.hardware;
  it('a v36 part keeps a link to its own row', () =>
    expect(hw(board0(migrateDocument(v({ boards: [part({ holes: [row('r1')], hardware: [{ type: 'h1', count: 2, row: 'r1' }] })] }))))).toEqual([{ type: 'h1', count: 2, row: 'r1' }]));
  it('a link naming no row of the part is dropped', () =>
    expect(hw(board0(migrateDocument(v({ boards: [part({ holes: [row('r1')], hardware: [{ type: 'h1', count: 2, row: 'zz' }, { type: 'h2', count: 1 }] })] }))))).toEqual([{ type: 'h2', count: 1 }]));
  it('a non-string or empty row drops the entry', () => {
    const bad = [5, '', null, {}, true].map((r) => ({ type: 'h1', count: 1, row: r }));
    expect(hw(board0(migrateDocument(v({ boards: [part({ holes: [row('r1')], hardware: bad })] }))))).toEqual([]);
  });
  it('a row on a definition\'s or the project\'s list drops the entry', () => {
    const d = migrateDocument(v({ hardware: [{ type: 'h1', count: 1, row: 'r1' }, { type: 'h2', count: 1 }], instances: [{ id: 'i1', name: 'A', definition: 'd1', position: [0, 0, 0], rotation: 0 }], definitions: [{ id: 'd1', boards: [part({ id: 'x', holes: [row('r1')] })], instances: [], hardware: [{ type: 'h1', count: 1, row: 'r1' }] }] }));
    expect(d.hardware).toEqual([{ type: 'h2', count: 1 }]);
    expect(d.definitions[0]!.hardware).toEqual([]);
  });
  it('a duplicate (type,row) keeps the first', () =>
    expect(hw(board0(migrateDocument(v({ boards: [part({ holes: [row('r1')], hardware: [{ type: 'h1', count: 2, row: 'r1' }, { type: 'h1', count: 7, row: 'r1' }] })] }))))).toEqual([{ type: 'h1', count: 2, row: 'r1' }]));
  it('typed before linked, then by row', () =>
    expect(hw(board0(migrateDocument(v({ boards: [part({ holes: [row('r1'), row('r2')], hardware: [{ type: 'h1', count: 1, row: 'r2' }, { type: 'h1', count: 1, row: 'r1' }, { type: 'h1', count: 4 }] })] }))))).toEqual([{ type: 'h1', count: 4 }, { type: 'h1', count: 1, row: 'r1' }, { type: 'h1', count: 1, row: 'r2' }]));
  it('a typed entry gains no row key', () =>
    expect('row' in hw(board0(migrateDocument(v({ boards: [part({ hardware: [{ type: 'h1', count: 1 }] })] }))))[0]!).toBe(false));
  it('a Shape\'s link resolves against the Shape\'s rows', () => {
    const d = migrateDocument(v({ boards: [users('u1'), users('u2')], shapes: [{ ...createBoard({ id: 's1' }), holes: [row('r1')], hardware: [{ type: 'h1', count: 2, row: 'r1' }, { type: 'h2', count: 2, row: 'nope' }] } as Shape] }));
    expect(d.shapes[0]!.hardware).toEqual([{ type: 'h1', count: 2, row: 'r1' }]);
  });
  it('a duplicate hole id (inv 33) leaves the link on the FIRST row', () => {
    const b = board0(migrateDocument(v({ boards: [part({ holes: [row('r1'), row('r1')], hardware: [{ type: 'h1', count: 2, row: 'r1' }] })] })));
    expect(b.holes).toHaveLength(2);
    expect(b.holes[0]!.id).toBe('r1');
    expect(b.holes[1]!.id).not.toBe('r1');
    expect(hw(b)).toEqual([{ type: 'h1', count: 2, row: b.holes[0]!.id }]);
  });
  it('two links naming a duplicated id both resolve to the FIRST row', () => {
    const b = board0(migrateDocument(v({ boards: [part({ holes: [row('r1'), { ...row('r1'), station: 9 }],
      hardware: [{ type: 'h1', count: 2, row: 'r1' }, { type: 'h2', count: 1, row: 'r1' }] })] })));
    expect(b.holes[0]!.id).toBe('r1');
    expect(b.holes[0]!.station).toBe(1);
    expect(hw(b)).toEqual([{ type: 'h1', count: 2, row: 'r1' }, { type: 'h2', count: 1, row: 'r1' }]);
  });
  // The raw-vs-repaired distinction (final review D1): a duplicate keeps its FIRST id, so it cannot tell them apart; an id
  // with '/' in it is re-minted (inv 33), so a link naming it exists only against the RAW ids. Mutation check: validate
  // links against the raw ids and the link survives, naming a row the part does not have.
  it('a link naming a re-minted id (one with \'/\') is dropped, never left naming a missing row', () => {
    const b = board0(migrateDocument(v({ boards: [part({ holes: [row('a/b')], hardware: [{ type: 'h1', count: 2, row: 'a/b' }, { type: 'h2', count: 1 }] })] })));
    expect(b.holes).toHaveLength(1);
    expect(b.holes[0]!.id).not.toBe('a/b');
    expect(hw(b)).toEqual([{ type: 'h2', count: 1 }]);
    expect(hw(b).every((u) => u.row === undefined || b.holes.some((r) => r.id === u.row))).toBe(true);
  });
  it('CURRENT_VERSION is 45; a v46 file is refused', () => {
    expect(CURRENT_VERSION).toBe(75);
    expect(() => migrateDocument(v({ version: 76 }))).toThrow(DocumentError);
  });
});

describe('per (schema 55, fu 666)', () => {
  const row = { id: 'r1', face: 'width', along: 'length', from: 'min', alongFrom: 'min', acrossFrom: 'min', diameter: 0.25, depth: 'through', count: 8, station: 1, pitch: 2, inset: 1 };
  const v = (over: object) => raw({ version: 55, hardwareTypes: TYPES, ...over });
  const hw = (list: object[]) => board0(migrateDocument(v({ boards: [part({ holes: [row], hardware: list })] }))).hardware;
  const keep = { type: 'h2', count: 1 };
  it('a link with per 4 survives with per 4', () =>
    expect(hw([{ type: 'h1', count: 2, row: 'r1', per: 4 }])).toEqual([{ type: 'h1', count: 2, row: 'r1', per: 4 }]));
  it('the largest per (HARDWARE_COUNT_MAX) and 2 survive', () => {
    expect(hw([{ type: 'h1', count: 1, row: 'r1', per: 2 }])).toEqual([{ type: 'h1', count: 1, row: 'r1', per: 2 }]);
    expect(hw([{ type: 'h1', count: 1, row: 'r1', per: 999 }])).toEqual([{ type: 'h1', count: 1, row: 'r1', per: 999 }]);
  });
  for (const bad of [0, 1, 1.5, '4', 1000, null, -4, NaN]) {
    it(`per ${JSON.stringify(bad)} drops the entry, the others kept`, () => {
      const b = board0(migrateDocument({ ...v({}), boards: [part({ holes: [row], hardware: [{ type: 'h1', count: 2, row: 'r1', per: bad }, keep] })] }));
      expect(b.hardware).toEqual([keep]);
    });
  }
  it('per on a typed entry (no row) drops it', () =>
    expect(hw([{ type: 'h1', count: 1, per: 4 }, keep])).toEqual([keep]));
  it('a link with no per loads with no per key', () =>
    expect('per' in hw([{ type: 'h1', count: 2, row: 'r1' }])[0]!).toBe(false));
  it('a v59 file is refused; a fresh document is 58', () => {
    expect(() => migrateDocument(v({ version: 76 }))).toThrow(DocumentError);
    expect(createDocument('T').version).toBe(75);
  });
});

describe('the shared hardware field check (fu 405 refactor guard)', () => {
  it('a marked fixture loads exactly as before: markers once, weight dropped field by field', () => {
    const list = [
      type({ id: 'h1', name: 'Biscuit', biscuit: '20', weight: 0.01 }),
      type({ id: 'h2', name: 'Dowel', dowel: 0.375, pricePerPack: null }),
      type({ id: 'h3', name: 'Cam', cam: true, weight: -1 }),
      type({ id: 'h4', name: 'Biscuit again', biscuit: '20', pricePerPack: 1 }),
    ];
    expect(types(list)).toEqual([
      { id: 'h1', name: 'Biscuit', packSize: 2, pricePerPack: 3.5, biscuit: '20', weight: 0.01 },
      { id: 'h2', name: 'Dowel', packSize: 2, pricePerPack: null, dowel: 0.375 },
      { id: 'h3', name: 'Cam', packSize: 2, pricePerPack: 3.5, cam: true },
      { id: 'h4', name: 'Biscuit again', packSize: 2, pricePerPack: 1 },
    ]);
  });
});
