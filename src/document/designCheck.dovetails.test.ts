import { describe, expect, it } from 'vitest';
import { createBoard, createDocument, flatDocument, type FlatDocument } from './document';
import { checkDesign, contactRegions, contactSolids, realBodied, type DesignLimits } from './designCheck';
import { applyDovetails, builtDovetails, dovetailFaults, dovetailPlan, type DovetailPlan } from './dovetails';
import { dovetailsOf, withDovetails } from './dovetailModel';
import { buildCutList } from './cutlist';
import { boardExtents } from './geometry';
import { worldParts } from './tree';
import type { Board, Dovetail, SloydDocument } from './types';
import { lippedCorner } from './dovetailFixtures';

/**
 * The design check reads dovetails (dovetails spec §5.3, the user's ruling 2026-10-27; inv 38, 39): a part with a BUILT
 * dovetail is measured on its real bodies (overlap), and its contacts are its wood behind each baseline plus, per tail or pin,
 * the box INSCRIBED at its narrowest span. No new kind of support: the fixtures below must pass on inv 39's rules as written.
 */

const NO_LIMITS: DesignLimits = { width: null, depth: null, height: null, maxParts: 100 };
const ok = (p: DovetailPlan | string): DovetailPlan => {
  if (typeof p === 'string') throw new Error(`refused: ${p}`);
  return p;
};
const flat = (doc: SloydDocument): FlatDocument => flatDocument(doc);
const docOf = (boards: Board[]): SloydDocument => ({ ...createDocument('Dovetails'), boards });
const part = (doc: SloydDocument, id: string) => worldParts(doc).find((b) => b.id === id)!;
/** The document with plain root part `id` replaced (these fixtures hold no Shapes: asserted). */
const withPart = (doc: SloydDocument, id: string, fn: (b: Board) => Board): SloydDocument => ({
  ...doc,
  boards: doc.boards.map((b) => {
    if (b.id !== id) return b;
    expect('shape' in b).toBe(false);
    return fn(b as Board);
  }),
});

/** A butt drawer on the floor (the planner's fixture): Front/Back on edge along X between the sides, which run along Z. */
function drawer(): SloydDocument {
  const h = 6, tS = 0.5, tFB = 0.75, iw = 12, id = 16;
  const fb = (id_: string, name: string, z: number) => createBoard({
    id: id_, name, posture: 'on-edge', rotation: 0, length: iw, width: h, thickness: tFB, position: [tS, 0, z],
  });
  const side = (id_: string, name: string, x: number) => createBoard({
    id: id_, name, posture: 'on-edge', rotation: 90, length: id + 2 * tFB, width: h, thickness: tS, position: [x, 0, 0],
  });
  const doc = docOf([fb('f', 'Front', 0), fb('b', 'Back', id + tFB), side('l', 'Side left', 0), side('r', 'Side right', iw + tS)]);
  return applyDovetails(doc, ok(dovetailPlan(doc, ['f', 'b', 'l', 'r'], { slope: 8, count: null, swap: false })));
}

/** A carcass: two upright sides 3/4 × 11 × 30 (thickness on X, width on Z) under a flat top 3/4 × 11 × 24 spanning their
 *  outside faces, the top OFF the floor; dovetailed with the TAILS on the top (it runs along X, ranking before the sides'
 *  Y, so it takes tails by default). */
function carcass(): SloydDocument {
  const side = (id: string, name: string, x: number) => createBoard({
    id, name, posture: 'upright', rotation: 90, length: 30, width: 11, thickness: 0.75, position: [x, 0, 0],
  });
  const top = createBoard({ id: 't', name: 'Top', posture: 'flat', rotation: 0, length: 24, width: 11, thickness: 0.75, position: [0, 29.25, 0] });
  const doc = docOf([side('l', 'Side left', 0), side('r', 'Side right', 23.25), top]);
  return applyDovetails(doc, ok(dovetailPlan(doc, ['l', 'r', 't'], { slope: 8, count: null, swap: false })));
}

const shared = (p: { min: number[]; max: number[] }, q: { min: number[]; max: number[] }, k: number) =>
  Math.min(p.max[k]!, q.max[k]!) - Math.max(p.min[k]!, q.min[k]!);

describe('the design check reads dovetails (spec §5.3)', () => {
  it('the fixtures are what they say: the carcass top has the tails, off the floor, and every dovetail builds', () => {
    const doc = carcass();
    const top = part(doc, 't');
    expect(dovetailsOf(top).map((d) => d.role)).toEqual(['tails', 'tails']);
    expect(top.position[1]).toBeGreaterThan(0);
    expect(boardExtents(part(doc, 'l'))).toEqual([0.75, 30, 11]);
    for (const b of [...worldParts(doc), ...worldParts(drawer())]) {
      expect(dovetailsOf(b).length).toBeGreaterThan(0);
      expect(builtDovetails(b).length).toBe(dovetailsOf(b).length);
      expect(realBodied(b)).toBe(true);
    }
  });

  it('a dovetailed four-sided drawer on the floor checks clean', () => {
    expect(checkDesign(flat(drawer()), NO_LIMITS)).toEqual([]);
  });

  it('a carcass dovetailed with the tails on the top checks clean: each tail rests on the pins\' baseline', () => {
    expect(checkDesign(flat(carcass()), NO_LIMITS)).toEqual([]);
  });

  it('the contact boxes of every corner never interpenetrate (pairwise ≤ 1e-9)', () => {
    for (const doc of [drawer(), carcass()]) {
      const parts = worldParts(doc);
      for (let i = 0; i < parts.length; i += 1) {
        for (let j = 0; j < i; j += 1) {
          for (const p of contactSolids(parts[i]!)) {
            for (const q of contactSolids(parts[j]!)) {
              expect(Math.min(...[0, 1, 2].map((k) => shared(p, q, k)))).toBeLessThanOrEqual(1e-9);
            }
          }
        }
      }
    }
  });

  it('the inscribed spans, by hand: a tail at its baseline, a pin and a half pin at the outside face', () => {
    // The carcass's left corner: H = 11 (Z), p = 1/4, s = 8, depth = 3/4 both ways. The tail count is read back (Auto);
    // every span below is computed here from H, p, N, s and depth, never through `dovetailLayout`.
    const doc = carcass();
    const top = part(doc, 't');
    const side = part(doc, 'l');
    const tails = dovetailsOf(top).find((d) => d.end === 'min')!;
    const N = tails.count;
    const H = 11, p = 0.25, s = 8, depth = 0.75;
    expect([tails.pin, tails.slope, tails.depth, tails.dim]).toEqual([p, s, depth, 'length']);
    const Te = (H - (N + 1) * p) / N;
    // Top: tails k on width (J) at length [0, 3/4], full thickness.
    const topEnd = contactRegions(top).filter((r) => r.length[1] <= depth + 1e-12).map((r) => r.width).sort((a, b) => a[0] - b[0]);
    expect(topEnd.length).toBe(N);
    topEnd.forEach(([lo, hi], k) => {
      expect(lo).toBeCloseTo(p + k * (Te + p) + depth / s, 12);
      expect(hi).toBeCloseTo(p + k * (Te + p) + Te - depth / s, 12);
    });
    // Side: pins k (half pins at 0 and N) on width at length [30 − 3/4, 30], their outside-face spans.
    const sideEnd = contactRegions(side).filter((r) => r.length[0] >= 30 - depth - 1e-12).map((r) => r.width).sort((a, b) => a[0] - b[0]);
    expect(sideEnd.length).toBe(N + 1);
    sideEnd.forEach(([lo, hi], k) => {
      expect(lo).toBeCloseTo(k === 0 ? 0 : p + (k - 1) * (Te + p) + Te, 12);
      expect(hi).toBeCloseTo(k === N ? H : p + k * (Te + p), 12);
    });
    // Behind the baseline: the rest of each part, whole.
    expect(contactRegions(side).filter((r) => r.length[1] <= 30 - depth + 1e-12)).toEqual([
      { length: [0, 30 - depth], width: [0, 11], thickness: [0, 0.75] },
    ]);
  });

  it('a corner whose one side is resized along J by 1/2" (its dovetail no longer matches) reports an overlap there', () => {
    // H 6 → 6 1/2 does not FAULT the dovetail (6 1/2 is wide enough), it rebuilds a different layout: misaligned wood.
    const doc = drawer();
    const resized = withPart(doc, 'l', (b) => ({ ...b, width: b.width + 0.5 }));
    const l = part(resized, 'l');
    expect(builtDovetails(l).length).toBe(dovetailsOf(l).length);
    const v = checkDesign(flat(resized), NO_LIMITS);
    expect(v.map((x) => x.kind)).toEqual(['overlap', 'overlap']);
    expect(v.every((x) => x.parts.includes('Side left'))).toBe(true);
    expect(v.map((x) => x.parts.find((n) => n !== 'Side left')).sort()).toEqual(['Back', 'Front']);
  });

  it('a faulted dovetail builds nothing, so its part checks exactly as its dovetail-free twin (and overlaps its partner)', () => {
    const doc = drawer();
    const fault = (b: Board) => withDovetails(b, dovetailsOf(b).map((d, i): Dovetail => (i === 0 ? { ...d, slope: 13 } : d)));
    const faulted = withPart(doc, 'f', fault);
    const f = part(faulted, 'f');
    const first = dovetailsOf(f)[0]!;
    expect(dovetailFaults(f, first)).toEqual(['slope']);
    expect(builtDovetails(f).length).toBe(dovetailsOf(f).length - 1);
    // The twin: that one dovetail removed (the other still builds).
    const twin = withPart(doc, 'f', (b) => withDovetails(b, dovetailsOf(b).slice(1)));
    const v = checkDesign(flat(faulted), NO_LIMITS);
    expect(v).toEqual(checkDesign(flat(twin), NO_LIMITS));
    expect(v.filter((x) => x.kind === 'overlap').length).toBe(1);
    expect(v.find((x) => x.kind === 'overlap')!.parts).toContain('Front');
    // And the whole part faulted: it is not real-bodied at all (`realBodied` reads BUILT dovetails, never stored ones).
    const all = withDovetails(f, dovetailsOf(f).map((d) => ({ ...d, slope: 13 })));
    expect(realBodied(all)).toBe(false);
    expect(contactRegions(all)).toEqual([{ length: [0, all.length], width: [0, all.width], thickness: [0, all.thickness] }]);
  });
});

describe('the design check reads the lap (half-blind spec §3.4, §10)', () => {
  const HB = { slope: 8, count: null, swap: false, joint: 'half-blind' as const };
  const rawDrawer = (): SloydDocument => {
    const h = 6, tS = 0.5, tFB = 0.75, iw = 12, id = 16;
    const fb = (id_: string, name: string, z: number) => createBoard({
      id: id_, name, posture: 'on-edge', rotation: 0, length: iw, width: h, thickness: tFB, position: [tS, 0, z],
    });
    const side = (id_: string, name: string, x: number) => createBoard({
      id: id_, name, posture: 'on-edge', rotation: 90, length: id + 2 * tFB, width: h, thickness: tS, position: [x, 0, 0],
    });
    return docOf([fb('f', 'Front', 0), fb('b', 'Back', id + tFB), side('l', 'Side left', 0), side('r', 'Side right', iw + tS)]);
  };
  /** A half-blind front, a through back, the sides as tails at both. */
  function hbFrontDrawer(): SloydDocument {
    const doc = rawDrawer();
    const a = applyDovetails(doc, ok(dovetailPlan(doc, ['f', 'l', 'r'], HB)));
    return applyDovetails(a, ok(dovetailPlan(a, ['b', 'l', 'r'], { slope: 8, count: null, swap: false, joint: 'through' })));
  }
  function hbCarcass(): SloydDocument {
    const side = (id: string, name: string, x: number) => createBoard({
      id, name, posture: 'upright', rotation: 90, length: 30, width: 11, thickness: 0.75, position: [x, 0, 0],
    });
    const top = createBoard({ id: 't', name: 'Top', posture: 'flat', rotation: 0, length: 24, width: 11, thickness: 0.75, position: [0, 29.25, 0] });
    const doc = docOf([side('l', 'Side left', 0), side('r', 'Side right', 23.25), top]);
    return applyDovetails(doc, ok(dovetailPlan(doc, ['l', 'r', 't'], HB)));
  }
  const lapOf = (b: Board) => dovetailsOf(b).filter((d) => d.role === 'pins' && d.lap !== undefined);
  /** Regions that are exactly a lap slab: the dovetail's run along dim, full J, thickness [outside .. lap plane]. */
  const slabs = (b: Board) => lapOf(b).flatMap((d) => {
    const J = d.dim === 'length' ? 'width' : 'length';
    const run = d.end === 'min' ? [0, d.depth] : [b[d.dim] - d.depth, b[d.dim]];
    const th = d.outside === 'max' ? [b.thickness - d.lap!, b.thickness] : [0, d.lap!];
    return contactRegions(b).filter((r) => r[d.dim][0] === run[0] && r[d.dim][1] === run[1] && r.thickness[0] === th[0]
      && r.thickness[1] === th[1] && r[J][0] === 0 && r[J][1] === b[J]);
  });

  it('a drawer with a half-blind front and a through back checks clean', () => {
    const doc = hbFrontDrawer();
    expect(lapOf(part(doc, 'f')).length).toBe(2);
    expect(lapOf(part(doc, 'b')).length).toBe(0);
    expect(checkDesign(flat(doc), NO_LIMITS)).toEqual([]);
  });

  it('a carcass with half-blind corners (top off the floor) checks clean', () => {
    const doc = hbCarcass();
    expect(dovetailsOf(part(doc, 'l')).some((d) => d.lap !== undefined) || dovetailsOf(part(doc, 't')).some((d) => d.lap !== undefined)).toBe(true);
    expect(checkDesign(flat(doc), NO_LIMITS)).toEqual([]);
  });

  it('the lap slab box is in contactRegions for a half-blind pins part, absent for a through one', () => {
    const doc = hbFrontDrawer();
    expect(slabs(part(doc, 'f')).length).toBe(2);
    const through = drawer();
    expect(lapOf(part(through, 'f')).length).toBe(0);
    expect(slabs(part(doc, 'b')).length).toBe(0);
  });

  it('a faulted half-blind front (lap >= thickness) checks as its plain twin', () => {
    const doc = withPart(hbFrontDrawer(), 'f', (b) => ({
      ...b, dovetails: b.dovetails!.map((d) => ({ ...d, lap: b.thickness })),
    }));
    const f = part(doc, 'f');
    expect(dovetailFaults(f, dovetailsOf(f)[0]!)).toContain('lap');
    expect(builtDovetails(f).length).toBe(0);
    expect(slabs(f).length).toBe(0);
    expect(contactRegions(f)).toEqual(contactRegions({ ...f, dovetails: undefined } as Board));
  });
});

describe('the design check reads the lip (lipped fronts spec §3.4, §7)', () => {
  const rawDrawer = (): SloydDocument => {
    const h = 6, tS = 0.5, tFB = 0.75, iw = 12, id = 16;
    const fb = (id_: string, name: string, z: number) => createBoard({
      id: id_, name, posture: 'on-edge', rotation: 0, length: iw, width: h, thickness: tFB, position: [tS, 0, z],
    });
    const side = (id_: string, name: string, x: number) => createBoard({
      id: id_, name, posture: 'on-edge', rotation: 90, length: id + 2 * tFB, width: h, thickness: tS, position: [x, 0, 0],
    });
    return docOf([fb('f', 'Front', 0), fb('b', 'Back', id + tFB), side('l', 'Side left', 0), side('r', 'Side right', iw + tS)]);
  };
  const build = (joint: 'lipped' | 'half-blind'): SloydDocument => {
    const doc = rawDrawer();
    const a = applyDovetails(doc, ok(dovetailPlan(doc, ['f', 'l', 'r'], { slope: 8, count: null, swap: false, joint })));
    return applyDovetails(a, ok(dovetailPlan(a, ['b', 'l', 'r'], { slope: 8, count: null, swap: false, joint: 'through' })));
  };
  const lippedDrawer = () => build('lipped');
  const pinsOf = (b: Board) => dovetailsOf(b).filter((d) => d.role === 'pins' && (d.lip ?? 0) > 0);

  it('a drawer with a lipped front, a through back and the sides as tails checks clean', () => {
    const doc = lippedDrawer();
    expect(pinsOf(part(doc, 'f')).length).toBe(2);
    expect(builtDovetails(part(doc, 'f')).length).toBe(2);
    expect(checkDesign(flat(doc), NO_LIMITS)).toEqual([]);
  });

  it('no contact region of the lipped front meets the end rabbet\'s air; the joint boxes sit behind the shoulder', () => {
    const f = part(lippedDrawer(), 'f');
    const regions = contactRegions(f);
    for (const d of pinsOf(f)) {
      const E = d.end === 'max' ? f[d.dim] : 0;
      const sigma = d.end === 'max' ? -1 : 1;
      const run: [number, number] = [Math.min(E, E + sigma * d.lip!), Math.max(E, E + sigma * d.lip!)];
      const J = d.dim === 'length' ? 'width' : 'length';
      // The rabbet: the run [E − σL, E] × the inside face .. the lap plane × all of J.
      const th: [number, number] = d.outside === 'max' ? [0, f.thickness - d.lap!] : [d.lap!, f.thickness];
      const rabbet = { [d.dim]: run, thickness: th, [J]: [0, f[J]] } as Record<string, [number, number]>;
      for (const r of regions) {
        const m = (['length', 'width', 'thickness'] as const).map((k) =>
          Math.min(r[k][1], rabbet[k]![1]) - Math.max(r[k][0], rabbet[k]![0]));
        expect(m.every((v) => v > 1e-9)).toBe(false);
      }
      // The wood behind starts exactly at the baseline `depth + lip` from the end: no region straddles it (the trim reads `dovetailRun`).
      const baseline = d.end === 'max' ? f[d.dim] - d.depth - d.lip! : d.depth + d.lip!;
      expect(regions.some((r) => r[d.dim][0] < baseline - 1e-9 && r[d.dim][1] > baseline + 1e-9)).toBe(false);
      // Nothing but the lap slab reaches the shoulder-to-end strip.
      expect(regions.some((r) => r[d.dim][0] === run[0] && r[d.dim][1] === run[1])).toBe(false);
    }
  });

  it('the lap slab of a lipped front runs from the baseline to the END face, outside face to lap plane, all of J', () => {
    const f = part(lippedDrawer(), 'f');
    for (const d of pinsOf(f)) {
      const J = d.dim === 'length' ? 'width' : 'length';
      const run = d.end === 'max' ? [f[d.dim] - d.depth - d.lip!, f[d.dim]] : [0, d.depth + d.lip!];
      const th = d.outside === 'max' ? [f.thickness - d.lap!, f.thickness] : [0, d.lap!];
      const hit = contactRegions(f).filter((r) => r[d.dim][0] === run[0] && r[d.dim][1] === run[1]
        && r.thickness[0] === th[0] && r.thickness[1] === th[1] && r[J][0] === 0 && r[J][1] === f[J]);
      expect(hit.length).toBe(1);
    }
  });

  it('a faulted lipped front checks as its plain twin', () => {
    const doc = withPart(lippedDrawer(), 'f', (b) => ({ ...b, dovetails: b.dovetails!.map((d) => ({ ...d, lap: b.thickness })) }));
    const f = part(doc, 'f');
    expect(dovetailFaults(f, dovetailsOf(f)[0]!).length).toBeGreaterThan(0);
    expect(builtDovetails(f).length).toBe(0);
    expect(contactRegions(f)).toEqual(contactRegions({ ...f, dovetails: undefined } as Board));
  });

  describe('overlay (spec §7): a false front 14 × 7 × 3/4 over the half-blind drawer, 1/2" past each side', () => {
    for (const y of [0, 0.25]) {
      it(`checks clean at y = ${y}, and has its own cut list row`, () => {
        const base = build('half-blind');
        const ff = createBoard({
          id: 'ff', name: 'False front', posture: 'on-edge', rotation: 0, length: 14, width: 7, thickness: 0.75, position: [-0.5, y, -0.75],
        });
        const doc = { ...base, boards: [...base.boards, ff] };
        expect(checkDesign(flat(doc), NO_LIMITS)).toEqual([]);
        const rows = buildCutList(flat(doc)).groups.flatMap((g) => g.rows);
        const row = rows.find((r) => r.boardIds.includes('ff'));
        expect(row).toBeDefined();
        expect(row!.boardIds).toEqual(['ff']);
        expect(row!.qty).toBe(1);
      });
    }
  });
});

describe('the design check reads lips on the edges (lipped fronts spec §3.4, §3.5)', () => {
  /** A drawer on the floor, through-cornered (each part run out to the other's outside face), the front lipped BY HAND at both
   *  ends and on `edges` (`lippedCorner`), the sides the tails. */
  const jDrawer = (edges: 'min' | 'max' | 'both') => {
    const h = 6, tS = 0.5, tFB = 0.75, iw = 12, id = 16;
    let f = createBoard({ id: 'f', name: 'Front', posture: 'on-edge', rotation: 0, length: iw + 2 * tS, width: h, thickness: tFB, position: [0, 0, 0] });
    let l = createBoard({ id: 'l', name: 'Side left', posture: 'on-edge', rotation: 90, length: id + 2 * tFB, width: h, thickness: tS, position: [0, 0, 0] });
    let r = createBoard({ id: 'r', name: 'Side right', posture: 'on-edge', rotation: 90, length: id + 2 * tFB, width: h, thickness: tS, position: [iw + tS, 0, 0] });
    const a = lippedCorner(l, 'length', f, 'length', 4, 8, 0.25, 0.25, 0.25, edges);
    l = a.tails; f = a.pins;
    const c = lippedCorner(r, 'length', f, 'length', 4, 8, 0.25, 0.25, 0.25, edges);
    r = c.tails; f = c.pins;
    return { f, l, r };
  };
  const meets = (r: Record<string, [number, number]>, q: Record<string, [number, number]>) =>
    (['length', 'width', 'thickness'] as const).every((k) => Math.min(r[k]![1], q[k]![1]) - Math.max(r[k]![0], q[k]![0]) > 1e-9);
  for (const edges of ['min', 'max', 'both'] as const) {
    it(`${edges}: no contact region meets a J rabbet's air; the J lip's wood behind the joints is still a contact`, () => {
      const { f } = jDrawer(edges);
      const d = f.dovetails![0]!;
      expect(builtDovetails(f)).toHaveLength(2);
      expect(d.lipEdges).toBe(edges);
      const L = 0.25;
      const strips: [number, number][] = [...(edges !== 'max' ? [[0, L] as [number, number]] : []), ...(edges !== 'min' ? [[f.width - L, f.width] as [number, number]] : [])];
      const air: [number, number] = d.outside === 'max' ? [0, f.thickness - d.lap!] : [d.lap!, f.thickness];
      const lipWood: [number, number] = d.outside === 'max' ? [f.thickness - d.lap!, f.thickness] : [0, d.lap!];
      const behind: [number, number] = [L + d.depth, f.length - L - d.depth];
      const regions = contactRegions(f);
      for (const strip of strips) {
        for (const r of regions) expect(meets(r, { length: [0, f.length], width: strip, thickness: air })).toBe(false);
        // The lip beside the air, behind the joints: wood, so some region still covers it.
        expect(regions.some((r) => meets(r, { length: behind, width: strip, thickness: lipWood }))).toBe(true);
      }
      // The wood behind off the strips, across the whole thickness, is still a contact.
      const mid: [number, number] = [strips.length && strips[0]![0] === 0 ? L : 0, edges === 'min' ? f.width : f.width - L];
      expect(regions.some((r) => meets(r, { length: behind, width: mid, thickness: air }))).toBe(true);
    });
  }
  it('a drawer with a front lipped on its ends and top checks clean (no new kind of support)', () => {
    const { f, l, r } = jDrawer('max');
    expect(checkDesign(flat(docOf([f, l, r])), NO_LIMITS)).toEqual([]);
  });
});

describe('the design check reads the plain wood of an uneven corner (uneven corners spec §3.7; fu 485)', () => {
  // A 1/2"-stock drawer (sides 6" tall, on edge along Z; Front/Back 3/4" on edge along X between them), every number below
  // from these inputs (inv 23). `low` lowers a part's bottom to the floor `dy` below the sides; `feet` notches its bottom
  // edge `dy` deep between its dovetailed ends, so its only floor contacts are its two end plain bands.
  const h = 6, tS = 0.5, tFB = 0.75, iw = 12, id = 16;
  type Joint = 'through' | 'half-blind' | 'lipped';
  const OPTS: Record<Joint, Partial<Parameters<typeof dovetailPlan>[2]>> = {
    through: { joint: 'through' }, 'half-blind': { joint: 'half-blind', lap: 0.25 }, lipped: { joint: 'lipped', lap: 0.25, lip: 0.25 },
  };
  /** The drawer: the Front (and, `back`, the Back) `dy` lower and `up` higher than the sides, the sides off the floor by `dy`. */
  function uneven(joint: Joint, o: { dy?: number; up?: number; back?: boolean; feet?: boolean } = {}): SloydDocument {
    const dy = o.dy ?? 0, up = o.up ?? 0;
    const notch = (low: boolean) => (o.feet && low
      ? { cuts: [{ id: 'feet', face: 'width' as const, from: 'min' as const, across: 'thickness' as const, offset: tS, width: iw - 2 * tS, depth: dy, stopMin: 0, stopMax: 0 }] }
      : {});
    const fb = (i: string, name: string, z: number, low: boolean) => createBoard({
      id: i, name, posture: 'on-edge', rotation: 0, length: iw, width: h + (low ? dy + up : 0), thickness: tFB, position: [tS, low ? 0 : dy, z],
    });
    const side = (i: string, name: string, x: number) => createBoard({
      id: i, name, posture: 'on-edge', rotation: 90, length: id + 2 * tFB, width: h, thickness: tS, position: [x, dy, 0],
    });
    const doc = docOf([fb('f', 'Front', 0, true), fb('b', 'Back', id + tFB, o.back ?? false), side('l', 'Side left', 0), side('r', 'Side right', iw + tS)]);
    const out = applyDovetails(doc, ok(dovetailPlan(doc, ['f', 'b', 'l', 'r'], { slope: 8, count: null, swap: false, ...OPTS[joint] })));
    // The notch is added AFTER planning (the planner refuses a cut near a dovetailed end); it stops exactly at each baseline.
    return withPart(o.back ? withPart(out, 'b', (b) => ({ ...b, ...notch(true) })) : out, 'f', (b) => ({ ...b, ...notch(true) }));
  }
  /** Whether a board-local point lies strictly inside one of `b`'s contact regions. */
  const covered = (b: Board, at: Record<'length' | 'width' | 'thickness', number>) =>
    contactRegions(b).some((r) => (['length', 'width', 'thickness'] as const).every((k) => r[k][0] < at[k] && at[k] < r[k][1]));
  const JOINTS: Joint[] = ['through', 'half-blind', 'lipped'];

  it('the fixtures are what they say: the Front carries the margin (pins, Hi), every dovetail builds, the feet stop at the baselines', () => {
    for (const joint of JOINTS) {
      const doc = uneven(joint, { dy: 0.5, back: true, feet: true });
      for (const id_ of ['f', 'b']) {
        const b = part(doc, id_);
        expect(b.position[1]).toBe(0);
        expect(dovetailsOf(b).map((d) => [d.role, d.plainMin, d.plainMax])).toEqual([['pins', 0.5, undefined], ['pins', 0.5, undefined]]);
        expect(dovetailsOf(b).every((d) => d.depth + (d.lip ?? 0) === tS + (d.lip ?? 0))).toBe(true);
      }
      for (const b of worldParts(doc)) expect(builtDovetails(b).length).toBe(dovetailsOf(b).length);
      expect(part(doc, 'l').position[1]).toBe(0.5);
    }
  });

  it.each(JOINTS)('%s: a drawer standing on its Front and Back\'s end plain bands (feet), the sides 1/2" up, checks clean', (joint) => {
    expect(checkDesign(flat(uneven(joint, { dy: 0.5, back: true, feet: true })), NO_LIMITS)).toEqual([]);
  });

  it.each(JOINTS)('%s: the Front 1" above the sides checks clean, and every Front contact region lies inside its stock', (joint) => {
    const doc = uneven(joint, { up: 1 });
    expect(checkDesign(flat(doc), NO_LIMITS)).toEqual([]);
    const f = part(doc, 'f');
    expect(dovetailsOf(f).map((d) => d.plainMax)).toEqual([1, 1]);
    for (const r of contactRegions(f)) {
      for (const k of ['length', 'width', 'thickness'] as const) {
        expect(r[k][0]).toBeGreaterThanOrEqual(0);
        expect(r[k][1]).toBeLessThanOrEqual(f[k]);
        expect(r[k][0]).toBeLessThan(r[k][1]);
      }
    }
  });

  it.each(JOINTS)('%s: the plain band\'s end wood is a contact over the whole run; a lipped Front\'s rabbet air is not', (joint) => {
    const f = part(uneven(joint, { dy: 0.5, up: 1 }), 'f');
    for (const d of dovetailsOf(f)) {
      expect([d.plainMin, d.plainMax]).toEqual([0.5, 1]);
      const E = f.length;
      const lip = d.lip ?? 0;
      const run = d.depth + lip;
      // From the end face, along the run: `s` in from the end at this entry's end.
      const atRun = (s: number) => (d.end === 'min' ? s : E - s);
      // The outside lap strip and the inside (rabbet) side on the thickness, from the entry's own `outside`.
      // A through entry has no lap: a quarter of the thickness in from its outside face stands for the strip.
      const lapT = d.lap ?? f.thickness / 2;
      const outsideT = d.outside === 'max' ? f.thickness - lapT / 2 : lapT / 2;
      const insideT = d.outside === 'max' ? (f.thickness - lapT) / 2 : lapT + (f.thickness - lapT) / 2;
      for (const w of [0.25, f.width - 0.5]) {
        // Behind the shoulder (the joint's own run, `lip` in from the end): the whole thickness is wood.
        for (const t of [outsideT, insideT, f.thickness / 2]) expect(covered(f, { length: atRun(lip + d.depth / 2), width: w, thickness: t }), `${d.end} ${w} ${t}`).toBe(true);
        expect(covered(f, { length: atRun(run - 1e-3), width: w, thickness: insideT })).toBe(true);
        if (lip > 0) {
          // The end-most `lip`: the lap strip is wood, the rabbet beside it air.
          expect(covered(f, { length: atRun(lip / 2), width: w, thickness: outsideT })).toBe(true);
          expect(covered(f, { length: atRun(lip / 2), width: w, thickness: insideT })).toBe(false);
        } else {
          expect(covered(f, { length: atRun(1e-3), width: w, thickness: insideT })).toBe(true);
        }
      }
    }
  });

  it('a through tails part made taller (a side 1" above the Front and Back): the side\'s plain band is a contact; checks clean', () => {
    const doc0 = docOf([
      createBoard({ id: 'f', name: 'Front', posture: 'on-edge', rotation: 0, length: iw, width: h, thickness: tFB, position: [tS, 0, 0] }),
      createBoard({ id: 'l', name: 'Side left', posture: 'on-edge', rotation: 90, length: id + 2 * tFB, width: h + 1, thickness: tS, position: [0, 0, 0] }),
    ]);
    const doc = applyDovetails(doc0, ok(dovetailPlan(doc0, ['f', 'l'], { slope: 8, count: null, swap: false, joint: 'through' })));
    const l = part(doc, 'l');
    const d = dovetailsOf(l).find((x) => x.plainMin !== undefined || x.plainMax !== undefined)!;
    expect(d.role).toBe('tails');
    const band = d.plainMax !== undefined ? l.width - 0.5 : 0.5;
    expect(covered(l, { length: d.end === 'min' ? d.depth / 2 : l.length - d.depth / 2, width: band, thickness: l.thickness / 2 })).toBe(true);
    expect(checkDesign(flat(doc), NO_LIMITS)).toEqual([]);
  });

  it('the contact boxes of every uneven corner never interpenetrate (pairwise ≤ 1e-9)', () => {
    for (const joint of JOINTS) {
      for (const doc of [uneven(joint, { dy: 0.5, up: 1 }), uneven(joint, { dy: 0.5, back: true, feet: true })]) {
        const parts = worldParts(doc);
        for (let i = 0; i < parts.length; i += 1) {
          for (let j = 0; j < i; j += 1) {
            for (const p of contactSolids(parts[i]!)) {
              for (const q of contactSolids(parts[j]!)) {
                expect(Math.min(...[0, 1, 2].map((k) => shared(p, q, k))), `${joint} ${parts[i]!.id} ${parts[j]!.id}`).toBeLessThanOrEqual(1e-9);
              }
            }
          }
        }
      }
    }
  });
});
