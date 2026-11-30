import { describe, expect, it } from 'vitest';
import workbenchRaw from './fixtures/simple-workbench.sloyd?raw';
import { CAPS, capEditSentence, capFault, capLoadSentence } from './caps';
import type { CapFault } from './caps';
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

describe('cut and curve limits (fu 878)', () => {
  const L = 30, W = 12, T = 0.75;
  /**
   * Cuts carving EXACTLY `a × b × c` grid cells on a 30 × 12 × 3/4 part, by construction (never read back off `cutGrid`):
   * `a − 1` planes along the length (each cut's two faces; an odd one out starts at 0), `b − 1` across the width (stops,
   * low ones below the middle, high ones above), `c − 1` through the thickness (distinct depths, the rest sharing the
   * first; with `c` 1, every cut through the whole thickness). `n` pads with copies of the first cut (no new plane). Every cut is a dado on the top face across the width.
   */
  const gridCuts = (a: number, b: number, c: number, n = 0) => {
    const lp = Array.from({ length: a - 1 }, (_, i) => ((i + 1) * L) / a);
    const wLo = Array.from({ length: Math.ceil((b - 1) / 2) }, (_, i) => ((i + 1) * (W / 2)) / (Math.ceil((b - 1) / 2) + 1));
    const wHi = Array.from({ length: Math.floor((b - 1) / 2) }, (_, i) => W / 2 + ((i + 1) * (W / 2)) / (Math.floor((b - 1) / 2) + 1));
    const depths = Array.from({ length: c - 1 }, (_, i) => ((i + 1) * T) / c);
    const spans: [number, number][] = [];
    for (let i = 0; i + 1 < lp.length; i += 2) spans.push([lp[i]!, lp[i + 1]!]);
    if (lp.length % 2 === 1) spans.push([0, lp[lp.length - 1]!]);
    const count = Math.max(spans.length, wLo.length, wHi.length, depths.length, n, 1);
    return Array.from({ length: count }, (_, k) => {
      const [x0, x1] = spans[k] ?? spans[0] ?? [1, 2];
      return { id: `c${k}`, face: 'thickness', from: 'max', across: 'width', offset: x0, width: x1 - x0,
        depth: depths[k] ?? depths[0] ?? T, stopMin: wLo[k] ?? 0, stopMax: wHi[k] !== undefined ? W - wHi[k]! : 0 };
    });
  };
  const cut = (o: Record<string, unknown>) => ({ id: 'x', face: 'thickness', from: 'max', across: 'width', offset: 1, width: 0.75, depth: 0.25, stopMin: 0, stopMax: 0, ...o });
  const part = (cuts: unknown[], o: Record<string, unknown> = {}) => board({ length: L, width: W, thickness: T, cuts, ...o });
  /** One curve of `arcs` arcs and `lines` lines (the raw shape `capFault` reads; geometry is not judged here). */
  const curve = (arcs: number, lines = 0, id = 'k') => ({ id, through: 'thickness', uFrom: 'min', vFrom: 'min', start: [0, 0],
    segments: [...Array.from({ length: arcs }, (_, i) => ({ type: 'arc', to: [i + 1, 0], side: 'left', rise: 0.1 })), ...Array.from({ length: lines }, () => ({ type: 'line', to: [0, 0] }))] });

  it('cells: exactly the limit opens; just past refuses, naming the part', () => {
    expect(CAPS.cellsPerPart).toBe(50_000);
    expect(capFault(doc({ boards: [part([cut({})])] }))).toBeNull();
    expect(capFault(doc({ boards: [part(gridCuts(50, 40, 25))] }))).toBeNull();
    expect(capFault(doc({ boards: [part(gridCuts(75, 29, 23))] }))).toEqual({ kind: 'cuts-part', name: 'Side' });   // 50,025
  });

  it('cells × cuts: exactly 8,000,000 opens; 8,004,000 refuses', () => {
    expect(capFault(doc({ boards: [part(gridCuts(2000, 4, 1))] }))).toBeNull();   // 8,000 cells × 1,000 cuts
    expect(capFault(doc({ boards: [part(gridCuts(2001, 4, 1))] }))).toEqual({ kind: 'cuts-part', name: 'Side' });   // 8,004 × 1,000
  });

  it('cuts: 1,000 on a part opens; 1,001 refuses, however few cells they carve', () => {
    expect(capFault(doc({ boards: [part(gridCuts(3, 1, 2, 1_000))] }))).toBeNull();
    expect(capFault(doc({ boards: [part(gridCuts(3, 1, 2, 1_001))] }))).toEqual({ kind: 'cuts-part', name: 'Side' });
  });

  it('chords: 32 arcs (768) on a part opens; one more line refuses; a curve the loader drops counts nothing', () => {
    expect(capFault(doc({ boards: [board({ curves: [curve(32)] })] }))).toBeNull();
    expect(capFault(doc({ boards: [board({ curves: [curve(16), curve(16, 1, 'k2')] })] }))).toEqual({ kind: 'curves-part', name: 'Side' });
    expect(capFault(doc({ boards: [board({ curves: [curve(32), curve(60, 5, 'k2')] })] }))).toBeNull();   // 65 segments: dropped
  });

  it('project totals: at the total opens, one part more refuses; each Shape and each definition counts once', () => {
    const big = (id: string) => part(gridCuts(50, 40, 25), { id, name: id });
    expect(capFault(doc({ boards: [big('A'), big('B')] }))).toBeNull();   // 100,000 cells
    expect(capFault(doc({ boards: [big('A'), big('B'), part([cut({})], { id: 'C', name: 'C' })] }))).toEqual({ kind: 'cuts-document' });
    const work = (id: string) => part(gridCuts(2000, 4, 1), { id, name: id });
    expect(capFault(doc({ boards: [work('A'), work('B')] }))).toBeNull();   // 16,000,000
    expect(capFault(doc({ boards: [work('A'), work('B'), part([cut({})], { id: 'C', name: 'C' })] }))).toEqual({ kind: 'cuts-document' });
    const curvy = (id: string) => board({ id, name: id, curves: [curve(32)] });
    expect(capFault(doc({ boards: ['A', 'B', 'C', 'D'].map(curvy) }))).toBeNull();   // 3,072
    expect(capFault(doc({ boards: [...['A', 'B', 'C', 'D'].map(curvy), board({ id: 'E', name: 'E', curves: [curve(0, 1)] })] }))).toEqual({ kind: 'curves-document' });
    // Three users of one Shape, and one definition placed three times: each counted once.
    const shape = { id: 's', length: L, width: W, thickness: T, cuts: gridCuts(50, 40, 25), curves: [] };
    const users = ['A', 'B', 'C'].map((id) => ({ id, name: id, position: [0, 0, 0], rotation: 0, shape: 's' }));
    expect(capFault(doc({ shapes: [shape], boards: users }))).toBeNull();
    const def = { id: 'd', boards: [big('P')], instances: [] };
    const places = [0, 1, 2].map((k) => ({ id: `i${k}`, name: `I${k}`, definition: 'd', position: [k * 40, 0, 0], rotation: 0 }));
    expect(capFault(doc({ definitions: [def], instances: places, boards: [big('Q')] }))).toBeNull();
    expect(capFault(doc({ definitions: [def], instances: places, boards: [big('Q'), big('R')] }))).toEqual({ kind: 'cuts-document' });
  });

  it('a shaped part is judged by its Shape\'s cuts and sizes, never its own stale keys', () => {
    const shape = { id: 's', length: L, width: W, thickness: T, cuts: gridCuts(3, 1, 2, 1_001), curves: [] };
    expect(capFault(doc({ shapes: [shape], boards: [{ id: 'a', name: 'Side', position: [0, 0, 0], rotation: 0, shape: 's', cuts: [] }] }))).toEqual({ kind: 'cuts-part', name: 'Side' });
  });

  it('the worst real layout measured (32 stopped dados at their own depths, 139k cells) is refused, at once', () => {
    const stopped = Array.from({ length: 32 }, (_, i) => cut({ id: `c${i}`, offset: 1 + (i * 28) / 32, width: 0.4, depth: 0.05 + (i * 0.6) / 32, stopMin: 0.5 + (i * 4) / 32, stopMax: 0.5 + ((32 - i) * 4) / 32 }));
    const t = performance.now();
    expect(capFault(doc({ boards: [part(stopped)] }))).toEqual({ kind: 'cuts-part', name: 'Side' });
    expect(performance.now() - t).toBeLessThan(50);
  });

  it('Generate and Refine reject a model part past the curve limit while converting it, and say why (before any body)', () => {
    // An arch is one arc and its closing line (25 chords): 30 fit in 768, 31 do not.
    const arches = (n: number) => Array.from({ length: n }, (_, i) => ({ kind: 'arch' as const, dirs: ['+x', '+y'] as never, values: [1 + 3 * i, 3 + 3 * i, 0.5] }));
    const apron = (n: number) => ({ name: 'T', assemblies: [], parts: [{ name: 'Apron', role: '', material: 'oak' as const, at: { x: 0, y: 0, z: 0 }, size: { x: 96, y: 4, z: 0.75 }, curves: arches(n) }] });
    const ok = designToDocument(apron(30));
    expect(ok.rejected).toEqual([]);
    expect((ok.doc.boards[0] as { curves: unknown[] }).curves).toHaveLength(30);
    const over = designToDocument(apron(31));
    expect(over.doc.boards).toHaveLength(0);
    expect(over.rejected).toEqual([{ name: 'Apron', reason: 'curve', detail: `Apron has more curve detail than Sloyd can draw: each arc counts 24 and each line 1, and a part's curves may count 768 in all.` }]);
  });

  it('the sentences name what is too much', () => {
    expect(capLoadSentence({ kind: 'cuts-part', name: 'Side' })).toBe('This project is too large for Sloyd to open: it has “Side” with too many cuts, or cuts crossing too finely.');
    expect(capLoadSentence({ kind: 'curves-part', name: 'Top' })).toBe('This project is too large for Sloyd to open: it has “Top” with too much curve detail.');
  });

  it('every edit refusal reads as one sentence, "Sloyd" once (the copy fix, 2026-11-30)', () => {
    const all: CapFault[] = [{ kind: 'magnitude' }, { kind: 'parts' }, { kind: 'holes-part', name: 'Side' }, { kind: 'holes-document' }, { kind: 'depth' },
      { kind: 'cuts-part', name: 'Side' }, { kind: 'cuts-document' }, { kind: 'curves-part', name: 'Top' }, { kind: 'curves-document' }];
    for (const f of all) {
      expect(capEditSentence(f).match(/Sloyd/g)).toHaveLength(1);
      expect(capLoadSentence(f).match(/Sloyd/g)).toHaveLength(1);
    }
    expect(capEditSentence({ kind: 'parts' })).toBe('That change wasn’t made: the project would have more than 2,500 parts, counting every copy, and Sloyd couldn’t open it again.');
    expect(capEditSentence({ kind: 'cuts-part', name: 'Side' })).toBe('That change wasn’t made: the project would have “Side” with too many cuts, or cuts crossing too finely, and Sloyd couldn’t open it again.');
  });
});
