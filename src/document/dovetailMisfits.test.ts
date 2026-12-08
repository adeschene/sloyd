import { describe, expect, it } from 'vitest';
import { createBoard, createDocument } from './document';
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
      expect(got).toContainEqual({ part, dovetail: id, partner: 'f', stored: 0.75, wanted: 0.5, lap: null });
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
});
