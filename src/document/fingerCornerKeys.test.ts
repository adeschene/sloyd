import { describe, expect, it } from 'vitest';
import { createDocument, flatDocument } from './document';
import { unevenBoxDrawer } from './boxJointsUnevenFixtures';
import { fingerSets, notchCuts, peeledSetAt } from './boxJoints';
import type { Board, Definition, Instance, SloydDocument } from './types';
import { planFingerSets, printedFingerSets } from './fingerCornerKeys';

/** Uneven-corners spec, Amended 2026-11-29, PR-4: the printed-set lookup, a stored part's end printing the paired set only when
 *  every world copy of it is paired there to the same reading. */

const D = () => unevenBoxDrawer({ below: 0, above: 0.5 });
const inst = (id: string, def: string, x: number, mirrored = false): Instance => ({
  id, name: id, definition: def, position: [x, 0, 0], rotation: 0, ...(mirrored ? { mirrored: true as const } : {}),
});
const docWith = (over: Partial<SloydDocument>): SloydDocument => ({ ...createDocument('Placed'), ...over });

const sorted = (ids: readonly string[]) => [...ids].sort();
const frontOf = (boards: readonly Board[], suffix = 'f') => boards.filter((b) => b.id === suffix || b.id.endsWith(`/${suffix}`));

/** Every entry of `b`'s own `fingerSets` is answered in `b`'s own frame: same dim, end and cut ids, and the span `b` itself reads. */
function expectOwnFrame(get: ReturnType<typeof planFingerSets>, b: Board) {
  const own = fingerSets(b);
  expect(own).toHaveLength(2);
  for (const asked of own) {
    const got = get(b, asked)!;
    expect(got).toBeDefined();
    expect([got.dim, got.end]).toEqual([asked.dim, asked.end]);
    expect(sorted(got.cutIds)).toEqual(sorted(asked.cutIds));
    expect(got).toEqual(peeledSetAt(b, asked.dim, asked.end));
    expect(got.layout.count).toBe(7);
    expect(got.span).toEqual(peeledSetAt(b, asked.dim, asked.end)!.span);
  }
}

describe('planFingerSets (fu 869, PR-4, R8)', () => {
  it('drawer D: the front prints the peeled set (7 over its span), the sides print their own reading (undefined)', () => {
    const doc = D();
    const boards = flatDocument(doc).boards;
    const get = planFingerSets(doc, null);
    expectOwnFrame(get, boards.find((b) => b.id === 'f')!);
    for (const id of ['l', 'r', 'b']) for (const s of fingerSets(boards.find((b) => b.id === id)!)) {
      expect(get(boards.find((b) => b.id === id)!, s)).toBeUndefined();
    }
  });

  it('an even drawer: nothing is peeled, so the lookup is undefined everywhere', () => {
    const doc = unevenBoxDrawer({ below: 0, above: 0 });
    const boards = flatDocument(doc).boards;
    const get = planFingerSets(doc, null);
    for (const b of boards) for (const s of fingerSets(b)) expect(get(b, s)).toBeUndefined();
    expect(printedFingerSets(boards).every((x) => x === null)).toBe(true);
  });

  const def = (): Definition => ({ id: 'd', boards: flatDocument(D()).boards, instances: [], hardware: [] });

  it('Review Focus 1: drawer D placed twice, one mirrored: each piece-trio front copy is answered in its own frame', () => {
    const d = def();
    const doc = docWith({ definitions: [d], instances: [inst('i1', 'd', 0), inst('i2', 'd', 60, true)] });
    const boards = flatDocument(doc).boards;
    const fronts = frontOf(boards);
    expect(fronts).toHaveLength(2);
    // The mirror swaps the world ends the same cuts sit at (the reason the answer is re-read on the asking board).
    expect(sorted(fingerSets(fronts[0]!)[0]!.cutIds)).toEqual(sorted(fingerSets(fronts[1]!)[1]!.cutIds));
    const get = planFingerSets(doc, null);
    for (const f of fronts) expectOwnFrame(get, f);
  });

  it('a single mirrored copy answers in its own frame too', () => {
    const doc = docWith({ definitions: [def()], instances: [inst('i1', 'd', 0, true)] });
    const f = frontOf(flatDocument(doc).boards)[0]!;
    expectOwnFrame(planFingerSets(doc, null), f);
  });

  it('an assembly trio whose FIRST flat copy is mirrored: the stored front is answered in the stored frame', () => {
    const d = def();
    const doc = docWith({ definitions: [d], instances: [inst('i1', 'd', 0, true), inst('i2', 'd', 60)] });
    const stored = d.boards.find((b) => b.id === 'f') as Board;
    expectOwnFrame(planFingerSets(doc, { ...d, id: 'd' }), stored);
  });

  /** The front stored once in a definition and placed twice. Copy 1 sits at drawer D's sides (peeled); copy 2's sides are `second`:
   *  none (unpaired), or sides rewritten for the front's own 8-finger pass-1 reading, so copy 2 pairs to a DIFFERENT reading. */
  function frontTwice(second: 'none' | 'peeled' | 'pass1'): { doc: SloydDocument; get: ReturnType<typeof planFingerSets>; front: Board } {
    const all = flatDocument(D()).boards;
    const front = all.find((b) => b.id === 'f')!;
    const others = all.filter((b) => b.id !== 'f');
    const shift = (b: Board, over: Partial<Board> = {}): Board => ({
      ...b, ...over, id: `${b.id}2`, position: [b.position[0] + 100, b.position[1], b.position[2]],
    });
    let extra: Board[] = [];
    if (second === 'peeled') extra = others.map((b) => shift(b));
    if (second === 'pass1') {
      // Drawer-height-5 3/4" sides, re-notched in the phase the Front's own 8 × reading (odd end max) complements.
      const even = flatDocument(unevenBoxDrawer({ h: 5.75, below: 0, above: 0 })).boards.filter((b) => b.id !== 'f');
      extra = even.map((b) => {
        let cuts = b.cuts;
        for (const set of fingerSets(b)) {
          const ids = Array.from({ length: set.layout.count }, (_, k) => `${b.id}-${set.end}-${k}`);
          cuts = [...cuts.filter((c) => !set.cutIds.includes(c.id)),
            ...notchCuts(set.layout, true, 'max', set.dim, set.end, set.dim === 'length' ? 'width' : 'length', set.depth, ids)];
        }
        return shift(b, { cuts });
      });
    }
    const d: Definition = { id: 'fd', boards: [front], instances: [], hardware: [] };
    const doc = docWith({ boards: [...others, ...extra], definitions: [d], instances: [inst('i1', 'fd', 0), inst('i2', 'fd', 100)] });
    return { doc, get: planFingerSets(doc, { ...d, id: 'fd' }), front };
  }
  const answers = (x: ReturnType<typeof frontTwice>) => fingerSets(x.front).map((s) => x.get(x.front, s));

  it('control: the same front placed twice, each with its sides: both copies peeled, the front prints the paired set', () => {
    const x = frontTwice('peeled');
    expect(answers(x).every((a) => a?.layout.count === 7)).toBe(true);
  });

  it('the copy rule: the second copy has no sides, so it is unpaired and the lookup is undefined', () => {
    expect(answers(frontTwice('none')).every((a) => a === undefined)).toBe(true);
  });

  it('two copies paired to DIFFERENT readings (one peeled, one pass 1): undefined', () => {
    const x = frontTwice('pass1');
    // The fixture really pairs copy 2 at pass 1 (not peeled), so the disagreement is the one under test.
    const boards = flatDocument(x.doc).boards;
    expect(printedFingerSets(boards)[boards.findIndex((b) => b.id === 'i1/f')]).not.toBeNull();
    expect(printedFingerSets(boards)[boards.findIndex((b) => b.id === 'i2/f')]).toBeNull();
    expect(answers(x).every((a) => a === undefined)).toBe(true);
  });

  it('printedFingerSets on drawer D: the front has the peeled 7 at both ends, the sides null; a mirrored copy keeps its own frame', () => {
    const boards = flatDocument(D()).boards;
    const out = printedFingerSets(boards);
    const f = out[boards.findIndex((b) => b.id === 'f')]!;
    expect(f.filter((s) => s.layout.count === 7 && s.span)).toHaveLength(2);
    expect(out[boards.findIndex((b) => b.id === 'l')]).toBeNull();
    expect(out[boards.findIndex((b) => b.id === 'r')]).toBeNull();
    const doc = docWith({ definitions: [{ id: 'd', boards, instances: [], hardware: [] }], instances: [inst('i1', 'd', 0), inst('i2', 'd', 60, true)] });
    const world = flatDocument(doc).boards;
    const printed = printedFingerSets(world);
    world.forEach((b, k) => {
      if (!b.id.endsWith('/f')) return;
      expect(printed[k]!.map((s) => [s.dim, s.end])).toEqual(fingerSets(b).map((s) => [s.dim, s.end]));
      printed[k]!.forEach((s, i) => expect(sorted(s.cutIds)).toEqual(sorted(fingerSets(b)[i]!.cutIds)));
    });
  });
});
