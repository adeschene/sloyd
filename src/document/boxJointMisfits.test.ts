import { describe, expect, it } from 'vitest';
import { checkDesign } from './designCheck';
import { flatDocument, worldParts } from './tree';
import { useStore } from '../store/store';
import { axisDimensions, endFacing } from './geometry';
import { applyBoxJoints, boxJointMisfits, boxJointPlan, fingerSetAt, fingerSets } from './boxJoints';
import { boxJointedDrawer } from './jointCalloutFixtures';
import type { Board, CutFrom, Dimension, SloydDocument } from './types';

const IDS = ['f', 'b', 'l', 'r'];
const thick = (doc: SloydDocument, id: string, t: number): SloydDocument => ({
  ...doc, boards: doc.boards.map((b) => (b.id === id ? { ...b, thickness: t } : b)),
});
const misfits = (doc: SloydDocument) => boxJointMisfits(worldParts(doc));
const LIMITS = { width: null, depth: null, height: null, maxParts: 100 } as const;
const check = (doc: SloydDocument) => checkDesign(flatDocument(doc), LIMITS).map((v) => v.message);
const ok = <T,>(x: T | string): T => { if (typeof x === 'string') throw new Error(x); return x; };
const extent = (b: Board, k: number) => (axisDimensions(b).map((d) => b[d]) as number[])[k]!;

/** `part`'s finger set at the end facing `partner`, read from the document independently of the decider: the end of a face
 *  dimension whose world side points toward the partner's centre and lies inside the partner's span on that axis. */
const setAt = (doc: SloydDocument, part: string, partner: string): { dim: Dimension; end: CutFrom } | undefined => {
  const world = worldParts(doc);
  const p = world.find((b) => b.id === part)!;
  const q = world.find((b) => b.id === partner)!;
  const centre = (b: Board, k: number) => b.position[k]! + extent(b, k) / 2;
  for (const k of [0, 1, 2]) {
    const dim = axisDimensions(p)[k]!;
    if (dim !== 'length' && dim !== 'width') continue;
    for (const side of [-1, 1] as const) {
      const toward = side === -1 ? centre(q, k) < centre(p, k) : centre(q, k) > centre(p, k);
      const edge = side === -1 ? p.position[k]! : p.position[k]! + extent(p, k);
      const qLo = q.position[k]!, qHi = qLo + extent(q, k);
      // Within 1/4" of the partner's span: a thinned max-position partner leaves the end 1/8" past it.
      if (toward && edge >= qLo - 0.25 && edge <= qHi + 0.25) {
        const end = endFacing(p, k, side);
        if (fingerSetAt(p, dim, end)) return { dim, end };
      }
    }
  }
  return undefined;
};

/** The measured table (fu 980): every part thinned to 3/8" and thickened to 5/8" in place. The edited part's two partners
 *  are the stale ones; past only where a MAX-position part (Back, Side right) is thinned. */
const PARTNERS: Record<string, [string, string]> = { f: ['l', 'r'], b: ['l', 'r'], l: ['f', 'b'], r: ['f', 'b'] };

describe('boxJointMisfits (fu 980)', () => {
  it('a fitting drawer has none, at several heights', () => {
    for (const h of [3, 4, 5.25, 7]) expect(misfits(boxJointedDrawer(h))).toEqual([]);
  });

  for (const id of IDS) {
    for (const t of [0.375, 0.625]) {
      it(`${id} at ${t}": exactly its two partners' sets at its end, 1/2" stored, ${t}" wanted`, () => {
        const doc = thick(boxJointedDrawer(), id, t);
        const got = misfits(doc);
        expect(got).toHaveLength(2);
        const past = t < 0.5 && (id === 'b' || id === 'r');
        for (const part of PARTNERS[id]!) {
          const at = setAt(doc, part, id);
          expect(at, `${part}'s set facing ${id}`).toBeTruthy();
          expect(got).toContainEqual({ part, ...at!, partner: id, stored: 0.5, wanted: t, pastPartner: past, width: 0.5 });
        }
      });
    }
  }

  it('the overlaps the design check reports today are still its only reports (no check kind, call 1)', () => {
    const doc = thick(boxJointedDrawer(), 'f', 0.625);
    expect(misfits(doc)).toHaveLength(2);
    // Today's two overlaps, one per side (fu 980's entry quoted the first as its example), and nothing more.
    expect(check(doc)).toEqual(['Side left passes 0.125in into Front along Z.', 'Side right passes 0.125in into Front along Z.']);
    // Thinning adds nothing to the check at all.
    expect(check(thick(boxJointedDrawer(), 'f', 0.375))).toEqual(check(boxJointedDrawer()));
  });

  it('a re-plan clears it', () => {
    const doc = thick(boxJointedDrawer(), 'f', 0.375);
    expect(misfits(doc).length).toBe(2);
    expect(misfits(applyBoxJoints(doc, ok(boxJointPlan(doc, IDS, { width: 0.5, swap: false }))))).toEqual([]);
  });

  it('oracle: wanted equals the depth a re-plan writes', () => {
    for (const [id, t] of [['f', 0.375], ['l', 0.625], ['f', 0.625]] as const) {
      const doc = thick(boxJointedDrawer(), id, t);
      const got = misfits(doc);
      const replanned = applyBoxJoints(doc, ok(boxJointPlan(doc, IDS, { width: 0.5, swap: false })));
      for (const m of got) {
        const b = worldParts(replanned).find((x) => x.id === m.part)!;
        expect(fingerSetAt(b, m.dim, m.end)!.depth).toBeCloseTo(m.wanted, 12);
      }
    }
  });

  it('width (fu 987): the set\'s own finger width, so Box joint again with it keeps the corner\'s layout and clears it', () => {
    // A 3/4" finger drawer, the Front thinned to 3/8": the section's default would be 3/8" (the thinnest part), not the stored 3/4".
    const d = boxJointedDrawer();
    const plain = { ...d, boards: d.boards.map((b) => ({ ...b, cuts: [] })) };
    const doc = thick(applyBoxJoints(plain, ok(boxJointPlan(plain, IDS, { width: 0.75, swap: false }))), 'f', 0.375);
    const got = misfits(doc);
    expect(got).toHaveLength(2);
    for (const m of got) expect(m.width).toBe(0.75);
    const m = got[0]!;
    const again = applyBoxJoints(doc, ok(boxJointPlan(doc, [m.part, m.partner], { width: m.width, swap: false })));
    expect(misfits(again).filter((x) => x.part === m.part)).toEqual([]);
    const before = fingerSetAt(worldParts(doc).find((b) => b.id === m.part)!, m.dim, m.end)!.layout;
    expect(fingerSetAt(worldParts(again).find((b) => b.id === m.part)!, m.dim, m.end)!.layout).toEqual(before);
  });

  it('not the same joint: a Front whose fingers are in phase with the sides pairs nothing (the phase clause stays)', () => {
    // The Front's notches from a Swap-fingers drawer: same layout, same depth, but finger meets finger at both corners.
    const swapped = (() => {
      const d = boxJointedDrawer();
      const plain = { ...d, boards: d.boards.map((b) => ({ ...b, cuts: [] })) };
      return applyBoxJoints(plain, ok(boxJointPlan(plain, IDS, { width: 0.5, swap: true })));
    })();
    const d = boxJointedDrawer();
    const doc: SloydDocument = { ...d, boards: d.boards.map((b) => (b.id === 'f' ? { ...swapped.boards.find((x) => x.id === 'f')!, thickness: 0.375 } : b)) };
    // The control: the swapped Front really differs in phase (the fitting swapped drawer pairs, the hybrid does not).
    expect(misfits(swapped)).toEqual([]);
    expect(misfits(doc).filter((m) => m.partner === 'f' || m.part === 'f')).toEqual([]);
  });

  it('two drawers back to back, the first one\'s Back thinned: only its own sides are named (touching neighbours, no false retry)', () => {
    const a = thick(boxJointedDrawer(), 'b', 0.375);
    // Drawer B starts where A's Back's ORIGINAL outside face was (z = 17), so its Front touches A's sides' ends.
    const z0 = 17;
    const b = boxJointedDrawer().boards.map((x) => ({
      ...x, id: `${x.id}2`, name: `${x.name} 2`, position: [x.position[0]!, x.position[1]!, x.position[2]! + z0] as [number, number, number],
    }));
    const got = misfits({ ...a, boards: [...a.boards, ...b] });
    expect(got.map((m) => `${m.part}>${m.partner}`).sort()).toEqual(['l>b', 'r>b']);
    for (const m of got) expect(m.pastPartner).toBe(true);
    // And fitting back to back: nothing.
    expect(misfits({ ...a, boards: [...boxJointedDrawer().boards, ...b] })).toEqual([]);
  });

  it('two drawers far apart, one thinned: only that drawer', () => {
    const a = thick(boxJointedDrawer(), 'r', 0.375);
    const b = boxJointedDrawer().boards.map((x) => ({
      ...x, id: `${x.id}2`, name: `${x.name} 2`, position: [x.position[0]! + 40, x.position[1]!, x.position[2]!] as [number, number, number],
    }));
    const got = misfits({ ...a, boards: [...a.boards, ...b] });
    expect(got.map((m) => m.part).sort()).toEqual(['b', 'f']);
    for (const m of got) expect(m).toMatchObject({ partner: 'r', pastPartner: true });
  });

  it('mirrored copy: each world part named once, with world ids', () => {
    const d = boxJointedDrawer();
    const boards = d.boards.map((b) => (b.id === 'f' ? { ...b, thickness: 0.375 } : b));
    const doc: SloydDocument = {
      ...d, boards: [],
      instances: [
        { id: 'i1', name: 'A', definition: 'd1', position: [0, 0, 0], rotation: 0 },
        { id: 'i2', name: 'B', definition: 'd1', position: [40, 0, 0], rotation: 0, mirrored: true },
      ],
      definitions: [{ id: 'd1', boards, instances: [], hardware: [] }],
    };
    const world = worldParts(doc);
    const got = boxJointMisfits(world);
    expect(got).toHaveLength(4);
    expect(new Set(got.map((m) => m.part)).size).toBe(4);
    for (const m of got) {
      expect(world.find((b) => b.id === m.partner)!.name).toBe('Front');
      expect(world.find((b) => b.id === m.part)!.name).toMatch(/^Side /);
      expect(m).toMatchObject({ stored: 0.5, wanted: 0.375, pastPartner: false });
    }
  });

  it('linked sides: each world side is named once', () => {
    const doc = thick(boxJointedDrawer(), 'f', 0.375);
    useStore.setState({ doc, selectedIds: [], past: [], future: [], explode: 0, gesturing: false, gestureSnapshotTaken: false });
    useStore.getState().linkBoards(['l', 'r']);
    const linked = useStore.getState().doc;
    expect((linked.shapes ?? []).length).toBeGreaterThan(0);
    const got = misfits(linked);
    expect(got.map((m) => m.part).sort()).toEqual(['l', 'r']);
    for (const m of got) expect(m).toMatchObject({ partner: 'f', stored: 0.5, wanted: 0.375 });
  });

  it('Back thinned through Properties (min corner kept): the retry finds both sides, past', () => {
    useStore.getState().replaceDocument(boxJointedDrawer());
    useStore.getState().updateBoard('b', { thickness: 0.375 });
    const got = misfits(useStore.getState().doc);
    expect(got.map((m) => m.part).sort()).toEqual(['l', 'r']);
    for (const m of got) expect(m).toMatchObject({ partner: 'b', pastPartner: true, wanted: 0.375 });
  });

  it('both parts of a corner resized (Back thinned, Side left thickened, through Properties): every stale set, past only where its partner was restored', () => {
    useStore.getState().replaceDocument(boxJointedDrawer());
    useStore.getState().updateBoard('b', { thickness: 0.375 });
    useStore.getState().updateBoard('l', { thickness: 0.625 });
    const doc = useStore.getState().doc;
    const got = misfits(doc).map((m) => ({ ...m }));
    const want = [
      // The sides' Back ends: 1/2" against a 3/8" Back, each end now past it.
      { part: 'l', partner: 'b', stored: 0.5, wanted: 0.375, pastPartner: true },
      { part: 'r', partner: 'b', stored: 0.5, wanted: 0.375, pastPartner: true },
      // The Back's and the Front's Side left ends: 1/2" against a 5/8" Side left; the Back's end is NOT past Side left.
      { part: 'b', partner: 'l', stored: 0.5, wanted: 0.625, pastPartner: false },
      { part: 'f', partner: 'l', stored: 0.5, wanted: 0.625, pastPartner: false },
    ];
    expect(got).toHaveLength(4);
    for (const w of want) expect(got).toContainEqual({ ...w, ...setAt(doc, w.part, w.partner)!, width: 0.5 });
  });

  it('the retry restores only the thickness the end was cut for: a Back moved in AND thinned is not found (non-goal, a moved partner)', () => {
    // Planned with a 3/4" Front, so each side carries a 3/4" set (Front end) and a 1/2" set (Back end).
    const d = boxJointedDrawer();
    const plain = { ...d, boards: d.boards.map((b) => ({ ...b, cuts: [], ...(b.id === 'f' ? { thickness: 0.75 } : {}) })) };
    const doc0 = applyBoxJoints(plain, ok(boxJointPlan(plain, IDS, { width: 0.5, swap: false })));
    expect(misfits(doc0)).toEqual([]);
    const l = worldParts(doc0).find((b) => b.id === 'l')!;
    expect(fingerSets(l).map((x) => x.depth).sort()).toEqual([0.5, 0.75]);
    // The Back moved 0.1" into the drawer and thinned to 3/8": restoring it to 1/2" (what the side's Back end was cut for)
    // leaves the end past it; only 3/4" (the Front end's depth) would reach, and that is not what this end was cut for.
    const moved = { ...doc0, boards: doc0.boards.map((b) => (b.id === 'b'
      ? { ...b, thickness: 0.375, position: [b.position[0]!, b.position[1]!, b.position[2]! - 0.1] as [number, number, number] } : b)) };
    expect(misfits(moved).filter((m) => m.partner === 'b')).toEqual([]);
  });

  it('a box-joint-free document pairs nothing, and a lone fingered part is gated out', () => {
    const d = boxJointedDrawer();
    expect(misfits({ ...d, boards: d.boards.map((b) => ({ ...b, cuts: [] })) })).toEqual([]);
    expect(misfits({ ...d, boards: d.boards.filter((b) => b.id === 'f') })).toEqual([]);
    expect(fingerSets(worldParts(d).find((b) => b.id === 'f')!).length).toBe(2);
  });

  it('perf (inv 50): 20 drawers, each Back thinned (the retry on every one), stays under 3× its measured median', () => {
    const one = thick(boxJointedDrawer(), 'b', 0.375);
    const boards = Array.from({ length: 20 }, (_, k) => one.boards.map((b) => ({
      ...b, id: `${b.id}${k}`, name: `${b.name} ${k}`, position: [b.position[0]! + 30 * k, b.position[1]!, b.position[2]!] as [number, number, number],
    }))).flat();
    const world = worldParts({ ...one, boards });
    const got = boxJointMisfits(world);
    expect(got).toHaveLength(40);
    for (const m of got) expect(m).toMatchObject({ partner: `b${m.part.slice(1)}`, pastPartner: true });
    for (let i = 0; i < 20; i++) boxJointMisfits(world);
    const runs: number[] = [];
    for (let i = 0; i < 9; i++) {
      const t = performance.now();
      boxJointMisfits(world);
      runs.push(performance.now() - t);
    }
    // Quiet runs measured 2026-12-08 (MINIMUM of 9 after 20 warm-ups): median about 12.2 ms, minimum about 10.5 ms (20 fitting
    // drawers: about 10 ms; `fingerCorners` on them about 5.5 ms); bound 3 x median, never raised (inv 50).
    expect(Math.min(...runs)).toBeLessThan(37);
  });
});
