import { describe, expect, it } from 'vitest';
import workbenchRaw from './fixtures/simple-workbench.sloyd?raw';
import { CAPS, capFault, capLoadSentence } from './caps';
import { createBoard, createDocument, migrateDocument, DocumentError } from './document';
import { designToDocument } from './generated';
import { SHAKER_TABLE_JSON } from './shakerTableFixture';
import type { HoleRow } from './types';

const row = (count: number, id = 'h'): HoleRow => ({ id, face: 'thickness', from: 'max', diameter: 0.25, depth: 0.375, along: 'length', alongFrom: 'min', station: 1, count, pitch: count > 1 ? 0.01 : 0, acrossFrom: 'min', inset: 1 });
/** `count` holes over rows of at most 500 (the loader's per-row limit). */
const rows = (count: number) => Array.from({ length: Math.ceil(count / 500) }, (_, i) => row(Math.min(500, count - 500 * i), `h${i}`));
const doc = (over: Record<string, unknown>) => JSON.parse(JSON.stringify({ ...createDocument('Caps'), ...over }));
const board = (o: Record<string, unknown> = {}) => ({ ...createBoard({ name: 'Side', length: 30, width: 12, thickness: 0.75 }), ...o });

describe('capFault (code review R7, D3)', () => {
  it('real projects are far inside every limit', () => {
    expect(capFault(JSON.parse(workbenchRaw))).toBeNull();
    expect(capFault(designToDocument(SHAKER_TABLE_JSON as never).doc)).toBeNull();
  });

  it('L4: seventeen definitions each placing the next twice (65,537 parts from a 4 KB file) is refused, at once', () => {
    const defs = Array.from({ length: 17 }, (_, i) => ({ id: `d${i}`, boards: [board({ id: `b${i}` })],
      instances: i < 16 ? [0, 1].map((k) => ({ id: `i${i}-${k}`, name: 'C', definition: `d${i + 1}`, position: [0, 0, 0], rotation: 0 })) : [] }));
    const raw = doc({ definitions: defs, instances: [{ id: 'r', name: 'Root', definition: 'd0', position: [0, 0, 0], rotation: 0 }] });
    const t = performance.now();
    expect(capFault(raw)).toEqual({ kind: 'parts' });
    expect(performance.now() - t).toBeLessThan(50);
  });

  it('L4: forty rows of 500 holes on one part', () => {
    expect(capFault(doc({ boards: [board({ holes: rows(20_000) })] }))).toEqual({ kind: 'holes-part', name: 'Side' });
  });

  it('L4: a part 1e12 wide; a position, a shape and a placement past the limit; a non-finite number is left to the loader', () => {
    expect(capFault(doc({ boards: [board({ width: 1e12 })] }))).toEqual({ kind: 'magnitude' });
    expect(capFault(doc({ boards: [board({ position: [0, 0, -(CAPS.magnitude + 1)] })] }))).toEqual({ kind: 'magnitude' });
    expect(capFault(doc({ shapes: [{ id: 's', length: 1e5, width: 1, thickness: 1 }] }))).toEqual({ kind: 'magnitude' });
    expect(capFault(doc({ definitions: [{ id: 'd', boards: [board()], instances: [] }], instances: [{ id: 'i', name: 'A', definition: 'd', position: [2e4, 0, 0], rotation: 0 }] }))).toEqual({ kind: 'magnitude' });
    expect(capFault(doc({ boards: [board({ length: CAPS.magnitude, position: [-CAPS.magnitude, 0, 0] })] }))).toBeNull();
    expect(capFault(doc({ boards: [board({ length: Number.POSITIVE_INFINITY })] }))).toBeNull();
  });

  it('each limit is exact: at the limit opens, one past refuses', () => {
    expect(capFault(doc({ boards: [board({ holes: rows(CAPS.holesPerPart) })] }))).toBeNull();
    expect(capFault(doc({ boards: [board({ holes: rows(CAPS.holesPerPart + 1) })] }))?.kind).toBe('holes-part');
    const parts = (k: number) => doc({ boards: Array.from({ length: k }, (_, i) => board({ id: `b${i}`, name: `P${i}` })) });
    expect(capFault(parts(CAPS.parts))).toBeNull();
    expect(capFault(parts(CAPS.parts + 1))).toEqual({ kind: 'parts' });
    // Holes in all: copies of one 1,000-hole part, counted per copy.
    const copies = (k: number) => doc({ definitions: [{ id: 'd', boards: [board({ holes: rows(1000) })], instances: [] }],
      instances: Array.from({ length: k }, (_, i) => ({ id: `i${i}`, name: `C${i}`, definition: 'd', position: [0, 0, 40 * i], rotation: 0 })) });
    expect(capFault(copies(CAPS.holesPerDocument / 1000))).toBeNull();
    expect(capFault(copies(CAPS.holesPerDocument / 1000 + 1))).toEqual({ kind: 'holes-document' });
    // Nesting: a chain of definitions each placing the next once.
    const chain = (k: number) => doc({ definitions: Array.from({ length: k }, (_, i) => ({ id: `d${i}`, boards: [board({ id: `b${i}` })],
      instances: i < k - 1 ? [{ id: `i${i}`, name: 'C', definition: `d${i + 1}`, position: [0, 0, 0], rotation: 0 }] : [] })),
    instances: [{ id: 'r', name: 'Root', definition: 'd0', position: [0, 0, 0], rotation: 0 }] });
    expect(capFault(chain(CAPS.depth))).toBeNull();
    expect(capFault(chain(CAPS.depth + 1))).toEqual({ kind: 'depth' });
  });

  it('a shaped part counts its Shape\'s holes; a malformed row or a row the loader drops counts nothing; a cycle counts once', () => {
    expect(capFault(doc({ shapes: [{ ...board({ holes: rows(1200) }), id: 's' }], boards: [{ id: 'p', name: 'Linked', shape: 's', position: [0, 0, 0] }] }))).toEqual({ kind: 'holes-part', name: 'Linked' });
    expect(capFault(doc({ boards: [board({ holes: [row(501), row(501, 'x'), row(501, 'y'), { nonsense: true }] })] }))).toBeNull();
    expect(capFault(doc({ definitions: [{ id: 'a', boards: [board()], instances: [{ id: 'x', name: 'B', definition: 'a', position: [0, 0, 0], rotation: 0 }] }],
      instances: [{ id: 'r', name: 'A', definition: 'a', position: [0, 0, 0], rotation: 0 }] }))).toBeNull();
    expect(capFault(null)).toBeNull();
    expect(capFault({ boards: 'no' })).toBeNull();
  });

  it('R15 (M1 C2, C3): a duplicate id is judged by the entry the loader KEEPS, never by the first object with that id', () => {
    const parts = Array.from({ length: CAPS.parts + 100 }, (_, i) => board({ id: `b${i}`, name: `P${i}` }));
    const place = [{ id: 'i1', name: 'A', definition: 'D', position: [0, 0, 0], rotation: 0 }];
    // A definition with no boards list claims no id; neither does one named ROOT. The loader keeps the later one.
    expect(capFault(doc({ instances: place, definitions: [{ id: 'D', name: 'D' }, { id: 'D', boards: parts, instances: [] }] }))).toEqual({ kind: 'parts' });
    expect(capFault(doc({ instances: [{ ...place[0], definition: 'ROOT' }], definitions: [{ id: 'ROOT', boards: parts, instances: [] }] }))).toBeNull();
    expect(capFault(doc({ instances: [{ ...place[0], definition: '' }], definitions: [{ id: '', boards: parts, instances: [] }] }))).toBeNull();
    // A shape with a bad size claims no id either: the later shape's holes are what both users carry.
    const users = [{ id: 'u1', name: 'U', shape: 'S', position: [0, 0, 0] }, { id: 'u2', name: 'U2', shape: 'S', position: [1, 0, 0] }];
    for (const badSize of [{ length: -1 }, { width: 0 }, { thickness: Number.NaN }, { length: '10' }]) {
      const shapes = [{ ...board(), id: 'S', ...badSize }, { ...board({ holes: rows(CAPS.holesPerPart + 500) }), id: 'S' }];
      expect(capFault(doc({ shapes, boards: users }))).toEqual({ kind: 'holes-part', name: 'U' });
    }
    // The first good entry still wins, as the loader keeps it: a later huge duplicate is dropped, so it counts nothing.
    expect(capFault(doc({ shapes: [{ ...board(), id: 'S' }, { ...board({ holes: rows(CAPS.holesPerPart + 500) }), id: 'S' }], boards: users }))).toBeNull();
    expect(capFault(doc({ instances: place, definitions: [{ id: 'D', boards: [board()], instances: [] }, { id: 'D', boards: parts, instances: [] }] }))).toBeNull();
    // And the loader agrees: what capFault passes it opens, what capFault refuses it refuses.
    expect(() => migrateDocument(doc({ instances: place, definitions: [{ id: 'D', name: 'D' }, { id: 'D', boards: parts, instances: [] }] }))).toThrow(capLoadSentence({ kind: 'parts' }));
  });

  it('R15 (M1 C8): the parts limit is named the moment a placement crosses it, before a later placement\'s fault', () => {
    const parts = Array.from({ length: CAPS.parts + 1 }, (_, i) => board({ id: `b${i}`, name: `P${i}` }));
    const raw = doc({ definitions: [{ id: 'D', boards: parts, instances: [] }],
      instances: [{ id: 'i1', name: 'A', definition: 'D', position: [0, 0, 0], rotation: 0 }, { id: 'i2', name: 'B', definition: 'D', position: [CAPS.magnitude * 2, 0, 0], rotation: 0 }] });
    expect(capFault(raw)).toEqual({ kind: 'parts' });
  });

  it('the loader refuses past a limit with a plain sentence, before the tree is repaired', () => {
    const raw = doc({ boards: [board({ holes: rows(20_000) })] });
    expect(() => migrateDocument(raw)).toThrow(DocumentError);
    expect(() => migrateDocument(raw)).toThrow(capLoadSentence({ kind: 'holes-part', name: 'Side' }));
    expect(capLoadSentence({ kind: 'holes-part', name: 'Side' })).toBe('This project is too large for Sloyd to open: it has “Side” with more than 1,000 holes.');
  });
});
