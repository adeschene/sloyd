import { describe, expect, it } from 'vitest';
import { createDocument, flatDocument } from './document';
import { unevenBoxDrawer } from './boxJointsUnevenFixtures';
import type { Board, Definition, Instance, SloydDocument } from './types';
import { planFingerSets, printedFingerSets } from './fingerCornerKeys';

/** Uneven-corners spec, Amended 2026-11-29, PR-4: the printed-set lookup, a stored part's end printing the paired set only when
 *  every world copy of it is paired there to the same reading. */

const close = (a: number, b: number) => Math.abs(a - b) <= 1e-9;
const D = () => unevenBoxDrawer({ below: 0, above: 0.5 });
const inst = (id: string, def: string, x: number, mirrored = false): Instance => ({
  id, name: id, definition: def, position: [x, 0, 0], rotation: 0, ...(mirrored ? { mirrored: true as const } : {}),
});
const docWith = (over: Partial<SloydDocument>): SloydDocument => ({ ...createDocument('Placed'), ...over });
/** The front's end that pairs in drawer D (its world dim and end), from the flat boards. */
const frontEnds = (boards: readonly Board[]) => printedFingerSets(boards)[boards.findIndex((b) => b.id.endsWith('f'))]!.filter((s) => s.span);

describe('planFingerSets (fu 869, PR-4)', () => {
  it('drawer D: the front prints the paired set, 7 fingers over its span', () => {
    const doc = D();
    const f = flatDocument(doc).boards.find((b) => b.id === 'f')!;
    const peeled = printedFingerSets(flatDocument(doc).boards)[flatDocument(doc).boards.indexOf(f)]!.filter((s) => s.span);
    expect(peeled).toHaveLength(2);
    const s = planFingerSets(doc, null)('f', peeled[0]!.dim, peeled[0]!.end)!;
    expect(s.layout.count).toBe(7);
    expect(s.span).toBeDefined();
  });

  it('an even drawer: paired everywhere to its own reading, so nothing differs from fingerSets', () => {
    const doc = unevenBoxDrawer({ below: 0, above: 0 });
    const boards = flatDocument(doc).boards;
    expect(printedFingerSets(boards).every((x) => x === null)).toBe(true);
  });

  it('Review Focus 1: drawer D placed twice, one mirrored: the front prints the paired set at both copies', () => {
    const def: Definition = { id: 'd', boards: flatDocument(D()).boards, instances: [], hardware: [] };
    const doc = docWith({ definitions: [def], instances: [inst('i1', 'd', 0), inst('i2', 'd', 60, true)] });
    const boards = flatDocument(doc).boards;
    // Both copies' fronts print peeled sets, compared part-locally.
    const ends = boards.map((_, k) => printedFingerSets(boards)[k]).filter((x, k) => x && boards[k]!.id.endsWith('f'));
    expect(ends).toHaveLength(2);
    const container = { ...def, id: 'd' };
    const got = planFingerSets(doc, container);
    const sets = ends[0]!.filter((s) => s.span);
    expect(sets.length).toBeGreaterThan(0);
    // The stored part's lookup at each end the unmirrored copy prints peeled, and at the other's.
    const hits = (['length', 'width'] as const).flatMap((dim) => (['min', 'max'] as const).map((end) => got('f', dim, end))).filter(Boolean);
    expect(hits).toHaveLength(2); // both ends: the mirrored copy reads them at the opposite world ends, and still agrees
    expect(hits.every((h) => h!.layout.count === 7 && close(h!.layout.length, 5.25))).toBe(true);
  });

  /** The front stored once in a definition, placed twice; the sides and back are root parts at the first copy only. */
  function frontTwice(withSecondSides: boolean): { doc: SloydDocument; get: ReturnType<typeof planFingerSets> } {
    const all = flatDocument(D()).boards;
    const front = all.find((b) => b.id === 'f')!;
    const others = all.filter((b) => b.id !== 'f');
    const def: Definition = { id: 'fd', boards: [front], instances: [], hardware: [] };
    const second = withSecondSides ? others.map((b) => ({ ...b, id: `${b.id}2`, position: [b.position[0] + 100, b.position[1], b.position[2]] as [number, number, number] })) : [];
    const doc = docWith({ boards: [...others, ...second], definitions: [def], instances: [inst('i1', 'fd', 0), inst('i2', 'fd', 100)] });
    return { doc, get: planFingerSets(doc, { ...def, id: 'fd' }) };
  }
  const anyEnd = (get: ReturnType<typeof planFingerSets>) => (['length', 'width'] as const)
    .flatMap((dim) => (['min', 'max'] as const).map((end) => get('f', dim, end))).filter(Boolean);

  it('control: the same front placed twice, each with its sides: the front prints the paired set', () => {
    const { get } = frontTwice(true);
    const hits = anyEnd(get);
    expect(hits.length).toBeGreaterThan(0);
    expect(hits.every((h) => h!.layout.count === 7)).toBe(true);
  });

  it('the copy rule: the second copy has no sides, so it is unpaired and the lookup is undefined', () => {
    const { get } = frontTwice(false);
    expect(anyEnd(get)).toEqual([]);
  });

  it('printedFingerSets on drawer D: the front has the peeled 7, the sides null (their pass 1 already prints)', () => {
    const boards = flatDocument(D()).boards;
    const out = printedFingerSets(boards);
    const f = out[boards.findIndex((b) => b.id === 'f')]!;
    expect(f.filter((s) => s.layout.count === 7 && s.span)).toHaveLength(2);
    expect(out[boards.findIndex((b) => b.id === 'l')]).toBeNull();
    expect(out[boards.findIndex((b) => b.id === 'r')]).toBeNull();
    expect(frontEnds(boards)).toHaveLength(2);
  });
});
