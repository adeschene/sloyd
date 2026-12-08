import { describe, expect, it } from 'vitest';
import { createBoard, createDocument, flatDocument } from './document';
import { checkDesign } from './designCheck';
import { worldParts } from './tree';
import { useStore } from '../store/store';
import { axisDimensions, endFacing } from './geometry';
import { dovetailsOf } from './dovetailModel';
import { applyDovetails, dovetailMisfits, dovetailPlan } from './dovetails';
import { dovetailedDrawer } from './jointCalloutFixtures';
import type { Board, SloydDocument } from './types';

const thick = (doc: SloydDocument, id: string, t: number): SloydDocument => ({
  ...doc, boards: doc.boards.map((b) => (b.id === id ? { ...b, thickness: t } : b)),
});
const misfits = (doc: SloydDocument) => dovetailMisfits(worldParts(doc));
/** The id of `part`'s dovetail at the end that faces `partner`, read from the document independently of the decider: the
 *  end of the part's run dimension whose world side points toward the partner's centre. */
const dtAt = (doc: SloydDocument, part: string, partner: string): string | undefined => {
  const world = worldParts(doc);
  const p = world.find((b) => b.id === part)!;
  const q = world.find((b) => b.id === partner)!;
  const centre = (b: Board, k: number) => b.position[k]! + (axisDimensions(b).map((d) => b[d]) as number[])[k]! / 2;
  for (const k of [0, 1, 2]) {
    const dim = axisDimensions(p)[k]!;
    if (dim !== 'length' && dim !== 'width') continue;
    for (const side of [-1, 1] as const) {
      const toward = side === -1 ? centre(q, k) < centre(p, k) : centre(q, k) > centre(p, k);
      // Only the end at the partner's side, and only where the partner overlaps the part's end region.
      const ext = (axisDimensions(p).map((d) => p[d]) as number[])[k]!;
      const edge = side === -1 ? p.position[k]! : p.position[k]! + ext;
      const qLo = q.position[k]!, qHi = qLo + (axisDimensions(q).map((d) => q[d]) as number[])[k]!;
      if (toward && edge >= qLo - 1e-9 && edge <= qHi + 1e-9) {
        const end = endFacing(p, k, side);
        const d = dovetailsOf(p).find((x) => x.dim === dim && x.end === end);
        if (d) return d.id;
      }
    }
  }
  return undefined;
};

describe('dovetailMisfits (fu 514)', () => {
  it('a fitting drawer has none, in every style', () => {
    for (const joint of ['through', 'half-blind', 'lipped'] as const) {
      expect(dovetailMisfits(worldParts(dovetailedDrawer({ joint })))).toEqual([]);
    }
  });

  it('through, Front thinned to 1/2": each side\'s Front end, 3/4" stored, 1/2" wanted', () => {
    const doc = thick(dovetailedDrawer({ joint: 'through' }), 'f', 0.5);
    const got = misfits(doc);
    expect(got).toHaveLength(2);
    for (const part of ['l', 'r']) {
      const id = dtAt(doc, part, 'f');
      expect(id).toBeTruthy();
      expect(got).toContainEqual({ part, dovetail: id, partner: 'f', stored: 0.75, wanted: 0.5, lap: null, pastPartner: false });
    }
    expect(got.some((m) => m.partner === 'b')).toBe(false);
    // The Back's end of each side has its own, different dovetail.
    expect(dtAt(doc, 'l', 'b')).not.toBe(dtAt(doc, 'l', 'f'));
  });

  it('through, Side left thinned to 3/8": the Front\'s and Back\'s pins at Side left', () => {
    const got = misfits(thick(dovetailedDrawer({ joint: 'through' }), 'l', 0.375));
    expect(got.map((m) => m.part).sort()).toEqual(['b', 'f']);
    for (const m of got) expect(m).toMatchObject({ partner: 'l', stored: 0.5, wanted: 0.375, lap: null });
  });

  it('half-blind, Front thinned to 5/8": tails wanted 3/8" (lap 1/4")', () => {
    const got = misfits(thick(dovetailedDrawer({ joint: 'half-blind' }), 'f', 0.625));
    expect(got.map((m) => m.part).sort()).toEqual(['l', 'r']);
    for (const m of got) expect(m).toMatchObject({ partner: 'f', stored: 0.5, wanted: 0.375, lap: 0.25 });
  });

  it('lipped', () => {
    // This test is what goes red if the kind is dropped from the pairing (a lipped corner pairs only with its stored lip).
    const got = misfits(thick(dovetailedDrawer({ joint: 'lipped' }), 'f', 0.625));
    expect(got.map((m) => m.part).sort()).toEqual(['l', 'r']);
    for (const m of got) expect(m).toMatchObject({ partner: 'f', stored: 0.5, wanted: 0.375, lap: 0.25 });
  });

  it('thickened, both ways', () => {
    const a = misfits(thick(dovetailedDrawer({ joint: 'through' }), 'f', 1));
    expect(a.map((m) => m.part).sort()).toEqual(['l', 'r']);
    for (const m of a) expect(m.wanted).toBe(1);
    const b = misfits(thick(dovetailedDrawer({ joint: 'through' }), 'l', 0.75));
    expect(b.map((m) => m.part).sort()).toEqual(['b', 'f']);
    for (const m of b) expect(m).toMatchObject({ partner: 'l', wanted: 0.75 });
  });

  it('faulted: a half-blind front thinned to its lap reports nothing for the front', () => {
    const got = misfits(thick(dovetailedDrawer({ joint: 'half-blind' }), 'f', 0.25));
    expect(got.some((m) => m.part === 'f')).toBe(false);
    expect(got.some((m) => m.partner === 'f')).toBe(false);
  });

  it('a re-plan clears it', () => {
    const doc = thick(dovetailedDrawer({ joint: 'through' }), 'f', 0.5);
    expect(misfits(doc).length).toBeGreaterThan(0);
    const plan = dovetailPlan(doc, ['f', 'b', 'l', 'r'], { slope: 8, count: 3, swap: false });
    if (typeof plan === 'string') throw new Error(plan);
    expect(misfits(applyDovetails(doc, plan))).toEqual([]);
  });

  it('mirrored copy', () => {
    const d = dovetailedDrawer({ joint: 'through' });
    const boards = d.boards.map((b) => (b.id === 'f' ? { ...b, thickness: 0.5 } : b));
    const doc: SloydDocument = {
      ...d, boards: [],
      instances: [
        { id: 'i1', name: 'A', definition: 'd1', position: [0, 0, 0], rotation: 0 },
        { id: 'i2', name: 'B', definition: 'd1', position: [40, 0, 0], rotation: 0, mirrored: true },
      ],
      definitions: [{ id: 'd1', boards, instances: [], hardware: [] }],
    };
    const world = worldParts(doc);
    const got = dovetailMisfits(world);
    expect(got).toHaveLength(4);
    const ids = new Set(world.map((b: Board) => b.id));
    for (const m of got) {
      expect(ids.has(m.part)).toBe(true);
      expect(ids.has(m.partner)).toBe(true);
    }
    expect(new Set(got.map((m) => m.part)).size).toBe(4);
    // Every partner is the Front of its own placement; every dovetail is the definition's Front-end dovetail of that side,
    // read from the plain (unplaced) drawer independently of the decider.
    for (const m of got) {
      expect(world.find((b) => b.id === m.partner)!.name).toBe('Front');
      const side = world.find((b) => b.id === m.part)!;
      const storedSide = d.boards.find((b) => b.name === side.name)!;
      expect(m.dovetail).toBe(dtAt(d, storedSide.id, 'f'));
    }
  });

  it('a dovetail-free document pairs nothing', () => {
    const doc = {
      ...createDocument('Plain'),
      boards: [
        createBoard({ id: 'a', name: 'A', posture: 'on-edge', rotation: 0, length: 12, width: 6, thickness: 0.75, position: [0.5, 0, 0] }),
        createBoard({ id: 'c', name: 'C', posture: 'on-edge', rotation: 90, length: 17.5, width: 6, thickness: 0.5, position: [0, 0, 0] }),
      ],
    };
    expect(misfits(doc)).toEqual([]);
  });

  it('perf: the decider on the dovetailed drawer stays under 3× its measured median', () => {
    const world = worldParts(thick(dovetailedDrawer({ joint: 'half-blind' }), 'f', 0.625));
    const runs: number[] = [];
    for (let i = 0; i < 9; i++) {
      const t = performance.now();
      dovetailMisfits(world);
      runs.push(performance.now() - t);
    }
    const min = Math.min(...runs);
    // Quiet median of the 9 runs measured 2026-12-08: about 0.25 ms (minimum about 0.17 ms); bound 3 x median, never raised (inv 50).
    expect(min).toBeLessThan(0.75);
  });

  it('perf (fu 984): the retry on 20 drawers, each Back thinned, stays under 3× its measured median', () => {
    // 20 through drawers 30" apart on X, each Back thinned in place to 1/2" (min corner kept), so every side's Back end
    // is past its Back and found only by the restored-thickness retry (C1).
    const one = thick(dovetailedDrawer({ joint: 'through' }), 'b', 0.5);
    const boards = Array.from({ length: 20 }, (_, k) => one.boards.map((b) => ({
      ...b, id: `${b.id}${k}`, name: `${b.name} ${k}`, position: [b.position[0]! + 30 * k, b.position[1]!, b.position[2]!] as [number, number, number],
    }))).flat();
    const world = worldParts({ ...one, boards });
    const got = dovetailMisfits(world);
    // The retry really runs: 2 sides × 20 drawers, each past its own Back, never another drawer's.
    expect(got).toHaveLength(40);
    for (const m of got) expect(m).toMatchObject({ partner: `b${m.part.slice(1)}`, pastPartner: true });
    // The MINIMUM of 9 runs after 20 warm-ups (looseHalvesPerf's method: cold runs here measured 30-60 ms, JIT, not the code).
    for (let i = 0; i < 20; i++) dovetailMisfits(world);
    const runs: number[] = [];
    for (let i = 0; i < 9; i++) {
      const t = performance.now();
      dovetailMisfits(world);
      runs.push(performance.now() - t);
    }
    const min = Math.min(...runs);
    // Quiet runs measured 2026-12-08: median about 7.5 ms, minimum about 7 ms (the retry about 2 ms of it); bound 3 x median,
    // never raised (inv 50). Mutation: the retry made 10x slower turns it red; 5x does not (the pair loop dominates).
    expect(min).toBeLessThan(22);
  });

  it('linked sides: each world side is named once', () => {
    const doc = thick(dovetailedDrawer({ joint: 'through' }), 'f', 0.5);
    useStore.setState({ doc, selectedIds: [], past: [], future: [], explode: 0, gesturing: false, gestureSnapshotTaken: false });
    useStore.getState().linkBoards(['l', 'r']);
    const linked = useStore.getState().doc;
    expect((linked.shapes ?? []).length).toBeGreaterThan(0);
    const got = misfits(linked);
    expect(got.map((m) => m.part).sort()).toEqual(['l', 'r']);
    for (const m of got) expect(m).toMatchObject({ partner: 'f', stored: 0.75, wanted: 0.5 });
  });

  it('oracle: wanted equals the depth a re-plan writes', () => {
    for (const [joint, t] of [['through', 0.5], ['half-blind', 0.625], ['lipped', 0.625]] as const) {
      const doc = thick(dovetailedDrawer({ joint }), 'f', t);
      const got = misfits(doc);
      expect(got.length).toBeGreaterThan(0);
      const plan = dovetailPlan(doc, ['f', 'b', 'l', 'r'], { slope: 8, count: 3, swap: false, joint });
      if (typeof plan === 'string') throw new Error(plan);
      const after = worldParts(applyDovetails(doc, plan));
      for (const m of got) {
        const before = dovetailsOf(worldParts(doc).find((b) => b.id === m.part)!).find((x) => x.id === m.dovetail)!;
        const written = dovetailsOf(after.find((b) => b.id === m.part)!).find((x) => x.dim === before.dim && x.end === before.end)!;
        expect(Math.abs(written.depth - m.wanted)).toBeLessThan(1e-9);
      }
    }
  });

  // ---- Fix wave (final review C1, I2, I3) ----

  /** Thin (or thicken) `id` exactly as Properties does: the store's `updateBoard`, which keeps the part's min corner. */
  const resized = (doc: SloydDocument, id: string, t: number): SloydDocument => {
    useStore.setState({ doc, selectedIds: [], past: [], future: [], explode: 0, gesturing: false, gestureSnapshotTaken: false });
    const refused = useStore.getState().updateBoard(id, { thickness: t });
    if (refused) throw new Error(refused);
    return useStore.getState().doc;
  };
  /** `part`'s dovetail at its end facing `partner` along the PARTNER's thickness axis (read independently of the decider: the
   *  side toward the partner's centre). Unlike `dtAt`, no overlap test, so a lipped pins end running past works too. */
  const dtToward = (doc: SloydDocument, part: string, partner: string): string | undefined => {
    const world = worldParts(doc);
    const p = world.find((b) => b.id === part)!;
    const q = world.find((b) => b.id === partner)!;
    const k = axisDimensions(q).indexOf('thickness');
    const centre = (b: Board) => b.position[k]! + (axisDimensions(b).map((d) => b[d]) as number[])[k]! / 2;
    const side = centre(q) > centre(p) ? 1 : -1;
    const dim = axisDimensions(p)[k]!;
    return dovetailsOf(p).find((x) => x.dim === dim && x.end === endFacing(p, k, side))?.id;
  };
  const sorted = (ms: ReturnType<typeof misfits>) => [...ms].sort((a, b) => `${a.part}${a.partner}`.localeCompare(`${b.part}${b.partner}`));
  const OVERLAP_LIMITS = { width: null, depth: null, height: null, maxParts: 100 } as const;
  const overlaps = (doc: SloydDocument) => checkDesign(flatDocument(doc), OVERLAP_LIMITS).map((v) => v.message);

  describe('C1: a thinned MAX-position part (its far face pulled in, the other end now past it)', () => {
    it('through, Back thinned to 1/2": each side\'s Back end, past the Back', () => {
      const plain = dovetailedDrawer({ joint: 'through' });
      const doc = resized(plain, 'b', 0.5);
      expect(doc.boards.find((b) => b.id === 'b')!.position[2]).toBe(16.75);   // min corner kept (the Properties path)
      expect(sorted(misfits(doc))).toEqual(['l', 'r'].map((part) => (
        { part, dovetail: dtToward(plain, part, 'b'), partner: 'b', stored: 0.75, wanted: 0.5, lap: null, pastPartner: true })));
    });

    it('half-blind and lipped, Back thinned to 3/8" (past the side ends): tails wanted 1/8" (lap 1/4")', () => {
      for (const joint of ['half-blind', 'lipped'] as const) {
        const plain = dovetailedDrawer({ joint });
        expect(sorted(misfits(resized(plain, 'b', 0.375)))).toEqual(['l', 'r'].map((part) => (
          { part, dovetail: dtToward(plain, part, 'b'), partner: 'b', stored: 0.5, wanted: 0.125, lap: 0.25, pastPartner: true })));
      }
    });

    it('half-blind and lipped, Back thinned to 1/2": the side ends still reach it, so the ordinary pairing (pastPartner false)', () => {
      for (const joint of ['half-blind', 'lipped'] as const) {
        const plain = dovetailedDrawer({ joint });
        expect(sorted(misfits(resized(plain, 'b', 0.5)))).toEqual(['l', 'r'].map((part) => (
          { part, dovetail: dtToward(plain, part, 'b'), partner: 'b', stored: 0.5, wanted: 0.25, lap: 0.25, pastPartner: false })));
      }
    });

    it('Side right thinned to 3/8", every style: the Front\'s and Back\'s pins at Side right, past it', () => {
      for (const joint of ['through', 'half-blind', 'lipped'] as const) {
        const plain = dovetailedDrawer({ joint });
        expect(sorted(misfits(resized(plain, 'r', 0.375)))).toEqual(['b', 'f'].map((part) => (
          { part, dovetail: dtToward(plain, part, 'r'), partner: 'r', stored: 0.5, wanted: 0.375, lap: null, pastPartner: true })));
      }
    });

    it('Side left thinned to 3/8", every style: the ordinary pairing', () => {
      for (const joint of ['through', 'half-blind', 'lipped'] as const) {
        const plain = dovetailedDrawer({ joint });
        expect(sorted(misfits(resized(plain, 'l', 0.375)))).toEqual(['b', 'f'].map((part) => (
          { part, dovetail: dtToward(plain, part, 'l'), partner: 'l', stored: 0.5, wanted: 0.375, lap: null, pastPartner: false })));
      }
    });

    it('false-retry guard: two dovetailed drawers far apart pair nothing across', () => {
      const a = dovetailedDrawer({ joint: 'through' });
      const far = a.boards.map((b) => ({ ...b, id: `B${b.id}`, name: `${b.name} 2`, position: [b.position[0] + 40, b.position[1], b.position[2]] as [number, number, number] }));
      expect(misfits({ ...a, boards: [...a.boards, ...far] })).toEqual([]);
    });

    it('false-retry guard: a restored thickness that reproduces a DIFFERENT end\'s depth invents no corner', () => {
      // A through drawer planned with a 1" Front and a 3/4" Back: each side's Front-end tails are 1" deep, its Back-end
      // tails 3/4". Then the Back is thinned to 1/2" AND moved 1/4" toward the Front (16.75..17.25 world z; the side ends
      // are at 17.75). Restoring the Back to 3/4" (its own end's cut) still leaves it short: no corner. Restoring it to 1"
      // (the FRONT end's cut) reaches, but the Back end was never cut for 1", so the retry must refuse it.
      const raw = {
        ...createDocument('Drawer'),
        boards: [
          createBoard({ id: 'f', name: 'Front', posture: 'on-edge', rotation: 0, length: 12, width: 6, thickness: 1, position: [0.5, 0, 0] }),
          createBoard({ id: 'b', name: 'Back', posture: 'on-edge', rotation: 0, length: 12, width: 6, thickness: 0.75, position: [0.5, 0, 17] }),
          createBoard({ id: 'l', name: 'Side left', posture: 'on-edge', rotation: 90, length: 17.75, width: 6, thickness: 0.5, position: [0, 0, 0] }),
          createBoard({ id: 'r', name: 'Side right', posture: 'on-edge', rotation: 90, length: 17.75, width: 6, thickness: 0.5, position: [12.5, 0, 0] }),
        ],
      };
      const plan = dovetailPlan(raw, ['f', 'b', 'l', 'r'], { slope: 8, count: 3, swap: false });
      if (typeof plan === 'string') throw new Error(plan);
      const planned = applyDovetails(raw, plan);
      const depths = (id: string) => dovetailsOf(worldParts(planned).find((b) => b.id === id)!).map((d) => d.depth).sort();
      expect(depths('l')).toEqual([0.75, 1]);   // the fixture's premise: two different tails depths on one side
      expect(misfits(planned)).toEqual([]);
      const moved = {
        ...planned,
        boards: planned.boards.map((b) => (b.id === 'b' ? { ...b, thickness: 0.5, position: [b.position[0], b.position[1], 16.75] as [number, number, number] } : b)),
      };
      expect(misfits(moved)).toEqual([]);
      // Control: thinned in place (no move) it IS the Back's own corner, found by the retry.
      const thinned = resized(planned, 'b', 0.5);
      expect(sorted(misfits(thinned)).map((m) => [m.part, m.partner, m.stored, m.wanted, m.pastPartner]))
        .toEqual([['l', 'b', 0.75, 0.5, true], ['r', 'b', 0.75, 0.5, true]]);
    });
  });

  describe('I2: flush neighbouring drawers (the planner\'s touchingNeighbours, fu 891)', () => {
    const copyOf = (doc: SloydDocument, shift: [number, number, number], suffix: string): SloydDocument['boards'] => doc.boards.map((b) => ({
      ...b, id: `${b.id}${suffix}`, name: `${b.name} ${suffix}`,
      position: [b.position[0] + shift[0], b.position[1] + shift[1], b.position[2] + shift[2]] as [number, number, number],
    }));

    it("back to back, B's Front thickened to 1\": nothing for A names B's Front; B's own stale corner is still reported", () => {
      const a = dovetailedDrawer({ joint: 'through' });
      const two = { ...a, boards: [...a.boards, ...copyOf(a, [0, 0, 17.5], '2')] };
      expect(misfits(two)).toEqual([]);
      const doc = resized(two, 'f2', 1);
      const got = misfits(doc);
      expect(got.some((m) => !m.part.endsWith('2'))).toBe(false);
      expect(sorted(got).map((m) => [m.part, m.partner, m.stored, m.wanted, m.pastPartner]))
        .toEqual([['l2', 'f2', 0.75, 1, false], ['r2', 'f2', 0.75, 1, false]]);
    });

    it("side by side, B's Side left thickened to 3/4\": A's Front and Back are not reported at it; B's own corner is", () => {
      const a = dovetailedDrawer({ joint: 'through' });
      const two = { ...a, boards: [...a.boards, ...copyOf(a, [13, 0, 0], '3')] };
      expect(misfits(two)).toEqual([]);
      const got = misfits(resized(two, 'l3', 0.75));
      expect(got.some((m) => m.partner === 'l3' && !m.part.endsWith('3'))).toBe(false);
      expect(sorted(got).map((m) => [m.part, m.partner, m.stored, m.wanted, m.pastPartner]))
        .toEqual([['b3', 'l3', 0.5, 0.75, false], ['f3', 'l3', 0.5, 0.75, false]]);
    });

    it("back to back, A's Back thinned to 1/2\": A's sides are reported at A's Back (the retry), never at B's Front", () => {
      const a = dovetailedDrawer({ joint: 'through' });
      const two = { ...a, boards: [...a.boards, ...copyOf(a, [0, 0, 17.5], '2')] };
      const got = misfits(resized(two, 'b', 0.5));
      expect(sorted(got).map((m) => [m.part, m.partner, m.stored, m.wanted, m.pastPartner]))
        .toEqual([['l', 'b', 0.75, 0.5, true], ['r', 'b', 0.75, 0.5, true]]);
    });
  });

  describe('I3: the thickened rows, in every style: the misfit AND exactly the overlap checkDesign reports', () => {
    for (const joint of ['through', 'half-blind', 'lipped'] as const) {
      const tailsStored = joint === 'through' ? 0.75 : 0.5;
      const lap = joint === 'through' ? null : 0.25;
      it(`${joint}: Front thickened to 1"`, () => {
        const plain = dovetailedDrawer({ joint });
        const doc = resized(plain, 'f', 1);
        expect(sorted(misfits(doc))).toEqual(['l', 'r'].map((part) => (
          { part, dovetail: dtToward(plain, part, 'f'), partner: 'f', stored: tailsStored, wanted: 1 - (lap ?? 0), lap, pastPartner: false })));
        expect(overlaps(doc)).toEqual(['Side left passes 0.25in into Front along Z.', 'Side right passes 0.25in into Front along Z.']);
      });
      it(`${joint}: Side left thickened to 3/4"`, () => {
        const plain = dovetailedDrawer({ joint });
        const doc = resized(plain, 'l', 0.75);
        expect(sorted(misfits(doc))).toEqual(['b', 'f'].map((part) => (
          { part, dovetail: dtToward(plain, part, 'l'), partner: 'l', stored: 0.5, wanted: 0.75, lap: null, pastPartner: false })));
        expect(overlaps(doc)).toEqual(['Side left passes 0.25in into Front along X.', 'Side left passes 0.25in into Back along X.']);
      });
      it(`${joint}: Front thinned (the table's thinning row, via updateBoard)`, () => {
        const plain = dovetailedDrawer({ joint });
        const t = joint === 'through' ? 0.5 : 0.625;
        const doc = resized(plain, 'f', t);
        expect(sorted(misfits(doc))).toEqual(['l', 'r'].map((part) => (
          { part, dovetail: dtToward(plain, part, 'f'), partner: 'f', stored: tailsStored, wanted: t - (lap ?? 0), lap, pastPartner: false })));
        expect(overlaps(doc)).toEqual([]);
      });
    }
  });
});
