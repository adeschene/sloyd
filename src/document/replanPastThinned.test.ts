import { describe, expect, it } from 'vitest';
import { createBoard } from './document';
import { flatDocument, worldParts } from './tree';
import { partBounds } from './worldBounds';
import { applyBoxJoints, boxJointMisfits, boxJointPlan, fingerSets } from './boxJoints';
import { applyDovetails, dovetailMisfits, dovetailPlan } from './dovetails';
import { dovetailsOf } from './dovetailModel';
import { boxJointedDrawer, dovetailedDrawer } from './jointCalloutFixtures';
import { NO_CORNER, cornerIgnored } from './cornerText';
import { applyButtBiscuits, buttBiscuitPlan } from './biscuits';
import { biscuitJoints } from './splines';
import type { Board, Instance, Rotation, SloydDocument } from './types';

/*
 * fu 982 (a), spec 2026-12-08-sloyd-replan-past-thinned-design.md: a part thinned on the MAX side of its corners (Properties keeps
 * the stored min corner) leaves its partners' ends running past it. Dovetail and Box joint recognise such a corner ONLY through the
 * misfit deciders' restored retry (`kind.restored`), move the part out onto the ends (D2), and plan as usual.
 */

type Kind = {
  name: string;
  make: () => SloydDocument;
  plan: (d: SloydDocument, ids: readonly string[]) => { parts: Map<string, Board>; corners: { a: string; b: string }[]; notes: string[] } | string;
  apply: (d: SloydDocument, p: never) => SloydDocument;
  misfits: (w: Board[]) => unknown[];
  /** The thinned thickness per part id (a Back or Side right of the kind's drawer). */
  thin: Record<'b' | 'r', number>;
  jointed: (b: Board) => boolean;
};
const KINDS: Kind[] = [
  {
    name: 'box joints', make: () => boxJointedDrawer(), plan: (d, ids) => boxJointPlan(d, ids, { width: 0.5, swap: false }),
    apply: (d, p) => applyBoxJoints(d, p), misfits: boxJointMisfits, thin: { b: 0.375, r: 0.375 }, jointed: (b) => fingerSets(b).length > 0,
  },
  {
    name: 'dovetails', make: () => dovetailedDrawer({ joint: 'through' }),
    plan: (d, ids) => dovetailPlan(d, ids, { slope: 8, count: 3, swap: false, joint: 'through' }),
    apply: (d, p) => applyDovetails(d, p), misfits: dovetailMisfits, thin: { b: 0.5, r: 0.375 }, jointed: (b) => dovetailsOf(b).length > 0,
  },
];
/** Each thinned part's corner partners and its world thickness axis (Back: Z; Side right: X). */
const PARTNERS: Record<'b' | 'r', [string, string]> = { b: ['l', 'r'], r: ['b', 'f'] };
const AXIS: Record<'b' | 'r', number> = { b: 2, r: 0 };
const NAME: Record<string, string> = { f: 'Front', b: 'Back', l: 'Side left', r: 'Side right' };

const thinned = (d: SloydDocument, id: string, t: number): SloydDocument =>
  ({ ...d, boards: d.boards.map((b) => ('length' in b && b.id === id ? { ...b, thickness: t } : b)) });
const byId = (d: SloydDocument, id: string) => worldParts(d).find((b) => b.id === id)!;
const boxOf = (d: SloydDocument) => {
  const bs = worldParts(d).map(partBounds);
  return [0, 1, 2].map((k) => [Math.min(...bs.map((b) => b.min[k]!)), Math.max(...bs.map((b) => b.max[k]!))]);
};
const ok = <T,>(p: T | string): T => {
  if (typeof p === 'string') throw new Error(`refused: ${p}`);
  return p;
};

describe('re-plan past a thinned part: the part moves out (fu 982 (a) D2)', () => {
  for (const k of KINDS) {
    for (const id of ['b', 'r'] as const) {
      for (const ids of [['f', 'b', 'l', 'r'], [id, ...PARTNERS[id]]]) {
        it(`${k.name}, ${NAME[id]} thinned, [${ids}] selected: every corner planned, ${NAME[id]} moved exactly onto the ends`, () => {
          const fresh = k.make();
          const d = thinned(fresh, id, k.thin[id]);
          const before = byId(d, id);
          const overrun = byId(fresh, id).thickness - k.thin[id];
          const p = ok(k.plan(d, ids));
          expect(p.corners).toHaveLength(ids.length === 4 ? 4 : 2);
          const after = k.apply(d, p as never);
          const moved = byId(after, id);
          const shift = [0, 1, 2].map((a) => moved.position[a]! - before.position[a]!);
          expect(shift).toEqual([0, 1, 2].map((a) => (a === AXIS[id] ? overrun : 0)));
          expect(moved.thickness).toBe(k.thin[id]);
          // The outside of the box is what it was before the thinning; no corner is out of date any more.
          expect(boxOf(after)).toEqual(boxOf(fresh));
          expect(k.misfits(worldParts(after))).toEqual([]);
          const L = id === 'b' ? (k.name === 'box joints' ? '1/8"' : '1/4"') : '1/8"';
          expect(p.notes).toContain(`Moved ${NAME[id]} ${L} out to meet the ends of ${PARTNERS[id].map((x) => NAME[x]).join(' and ')}.`);
          expect(p.notes).not.toContain(cornerIgnored(NAME[id]!));
        });
      }
    }

    it(`${k.name}: a min-side part thinned (Side left) plans as before: nothing moves, no moved line`, () => {
      const d = thinned(k.make(), 'l', 0.375);
      const p = ok(k.plan(d, ['f', 'b', 'l', 'r']));
      expect(p.corners).toHaveLength(4);
      expect(k.apply(d, p as never) && byId(k.apply(d, p as never), 'l').position).toEqual(byId(d, 'l').position);
      expect(p.notes.some((n) => n.startsWith('Moved '))).toBe(false);
    });
  }
});

describe('never by proximity (fu 982 (a) D1)', () => {
  for (const k of KINDS) {
    it(`${k.name}: a Back MOVED in (not thinned), its ends cut for its own thickness, is not a corner and does not move`, () => {
      const d0 = k.make();
      const d: SloydDocument = { ...d0, boards: d0.boards.map((b) => ('length' in b && b.id === 'b' ? { ...b, position: [b.position[0], b.position[1], b.position[2] - 0.25] } : b)) };
      expect(k.plan(d, ['b', 'l', 'r'])).toBe(NO_CORNER);
    });
  }
  it('a plain drawer with Back set in from the sides\' ends: no corner, as before', () => {
    const t = 0.5;
    const side = (id: string, x: number) => createBoard({ id, name: NAME[id]!, posture: 'on-edge', rotation: 90, length: 17, width: 4, thickness: t, position: [x, 0, 0] });
    const back = createBoard({ id: 'b', name: 'Back', posture: 'on-edge', rotation: 0, length: 12, width: 4, thickness: t, position: [t, 0, 16] });
    const d: SloydDocument = { ...boxJointedDrawer(), boards: [back, side('l', 0), side('r', 12.5)] };
    expect(boxJointPlan(d, ['b', 'l', 'r'], { width: 0.5, swap: false })).toBe(NO_CORNER);
  });
});

describe('refusals before any mutation (fu 982 (a) D4)', () => {
  const k = KINDS[0]!;
  const d0 = () => thinned(k.make(), 'b', 0.375);

  it('D4.1: the two corners were cut for different Back thicknesses (a corner re-cut alone between two thinnings)', () => {
    // Back 1/2" → 7/16" (Properties keeps its inside face), moved out 1/16" onto the ends by hand, only Side left's corner re-cut
    // (Side right's left at 1/2"), then Back thinned again to 3/8": restored, Side left's corner puts Back 1/16" out, Side right's 1/8".
    const moveBack = (d: SloydDocument, dz: number): SloydDocument =>
      ({ ...d, boards: d.boards.map((b) => ('length' in b && b.id === 'b' ? { ...b, position: [b.position[0], b.position[1], b.position[2] + dz] } : b)) });
    const once = moveBack(thinned(k.make(), 'b', 0.4375), 0.0625);
    const recut = k.apply(once, ok(k.plan(once, ['b', 'l'])) as never);
    expect(fingerSets(byId(recut, 'l')).map((x) => x.depth).sort()).toEqual([0.4375, 0.5]);
    expect(k.plan(thinned(recut, 'b', 0.375), ['b', 'l', 'r'])).toBe("The ends at Back's corners were cut for different thicknesses of Back: move Back to meet them first.");
  });

  it('D4.2: the closure: Side right\'s end runs past Back too', () => {
    expect(k.plan(d0(), ['b', 'l'])).toBe('Side right\'s end runs past Back too: select Side right as well, so Back can move out to meet every end.');
  });

  // D4.3 (fu 989): a feature refuses only when the move would carry it off a partner: a hole reaching another part, or a recognised
  // joint the written plan no longer recognises. A feature that pairs with nothing moves with its part.
  const row = (face: 'thickness' | 'width', from: 'min' | 'max', inset: number) => ({ id: 'h1', face, from, diameter: 0.125, depth: 0.25,
    along: 'length' as const, alongFrom: 'min' as const, station: 6, count: 1, pitch: 1, acrossFrom: 'min' as const, inset });
  const withBack = (d: SloydDocument, patch: Partial<Board>): SloydDocument =>
    ({ ...d, boards: d.boards.map((b) => ('length' in b && b.id === 'b' ? { ...b, ...patch } : b)) });
  /** A drawer bottom under the walls (13 × 17, 1/2" thick), touching every wall's bottom edge. */
  const withBottom = (d: SloydDocument): SloydDocument => ({ ...d, boards: [...d.boards,
    createBoard({ id: 'bt', name: 'Bottom', posture: 'flat', rotation: 0, length: 13, width: 17, thickness: 0.5, position: [0, -0.5, 0] })] });

  it('D4.3: a hole on Back\'s outside face reaching nothing (a pull) moves with Back', () => {
    const d = withBack(d0(), { holes: [row('thickness', 'max', 2)] });
    const after = k.apply(d, ok(k.plan(d, ['b', 'l', 'r'])) as never);
    const moved = byId(after, 'b');
    expect(moved.position[2]).toBe(byId(d, 'b').position[2]! + 0.125);
    expect(moved.holes).toEqual(byId(d, 'b').holes);
  });

  it('D4.3: a mortise no longer refuses as D4.3; the kind\'s own plain-stock rule still does (as for any mortised part)', () => {
    const d = withBack(d0(), {
      mortises: [{ id: 'm1', face: 'thickness', from: 'min', along: 'length', alongFrom: 'min', station: 5, long: 1, short: 0.25, acrossFrom: 'min', inset: 1.5, depth: 0.25 }],
    } as Partial<Board>);
    expect(k.plan(d, ['b', 'l', 'r'])).toBe('Back has mortises — box joints work on plain stock for now.');
  });

  it('D4.3: a hole in Back\'s bottom edge reaching the Bottom refuses, naming it; with no Bottom it moves', () => {
    const d = withBack(d0(), { holes: [row('width', 'min', 0.1875)] });
    expect(k.plan(withBottom(d), ['b', 'l', 'r'])).toBe('Back would move 1/8" out to meet the ends, which would pull its holes away from Bottom: move it yourself first.');
    expect(typeof k.plan(d, ['b', 'l', 'r'])).not.toBe('string');
  });

  // Fu 1098: an open notch's box stops at the part. A 1" half-hole notch on Back's outside face, opening at its bottom edge (its
  // air runs 1/2" below Back), and a Bottom set `gap` below Back's bottom edge.
  const notch = (patch: Record<string, unknown> = {}) => ({ ...row('thickness', 'max', 0), diameter: 1, open: true, ...patch });
  const bottomAt = (d: SloydDocument, gap: number): SloydDocument => ({ ...d, boards: [...d.boards,
    createBoard({ id: 'bt', name: 'Bottom', posture: 'flat', rotation: 0, length: 13, width: 17, thickness: 0.5, position: [0, -0.5 - gap, 0] })] });
  const pulled = 'Back would move 1/8" out to meet the ends, which would pull its holes away from Bottom: move it yourself first.';

  it('fu 1098: an open notch on Back\'s bottom edge, Bottom 1/10" below: its air reaches nothing, Back moves with its notch', () => {
    const d = bottomAt(withBack(d0(), { holes: [notch()] as Board['holes'] }), 0.1);
    const after = k.apply(d, ok(k.plan(d, ['b', 'l', 'r'])) as never);
    const moved = byId(after, 'b');
    expect(moved.position[2]).toBe(byId(d, 'b').position[2]! + 0.125);
    expect(moved.holes).toEqual(byId(d, 'b').holes);
  });

  it('fu 1098: the same notch with Bottom flush under Back still refuses (as a closed hole at that edge does)', () => {
    expect(k.plan(bottomAt(withBack(d0(), { holes: [notch()] as Board['holes'] }), 0), ['b', 'l', 'r'])).toBe(pulled);
  });

  it('fu 1098: a closed hole breaking out of the same edge, and an open sliver (no notch), still reach Bottom 1/10" below', () => {
    const { open: _o, ...closed } = notch();
    expect(k.plan(bottomAt(withBack(d0(), { holes: [closed] as Board['holes'] }), 0.1), ['b', 'l', 'r'])).toBe(pulled);
    expect(k.plan(bottomAt(withBack(d0(), { holes: [notch({ inset: -0.1 })] as Board['holes'] }), 0.1), ['b', 'l', 'r'])).toBe(pulled);
  });

  it('D4.3 (fu 989 review): a pilot drilled up into Back\'s bottom edge from the Bottom refuses though Back has no hole', () => {
    // The Bottom's top face is its thickness max; a bore from there at Back's middle (x 6.5, z 16.6875 in the Bottom's frame).
    const pilot = { id: 'p1', face: 'thickness' as const, from: 'max' as const, diameter: 0.125, depth: 0.25, along: 'length' as const,
      alongFrom: 'min' as const, station: 6.5, count: 1, pitch: 1, acrossFrom: 'min' as const, inset: 16.6875 };
    const d = withBottom(d0());
    const drilled = { ...d, boards: d.boards.map((b) => ('length' in b && b.id === 'bt' ? { ...b, holes: [pilot] } : b)) };
    expect(k.plan(drilled, ['b', 'l', 'r'])).toBe('Back would move 1/8" out to meet the ends, which would pull its holes away from Bottom: move it yourself first.');
    expect(typeof k.plan(d, ['b', 'l', 'r'])).not.toBe('string');
  });

  it('D4.3 (fu 989 review): a part the kind refuses anyway (a mortise) gets the plain-stock sentence, not "move it yourself"', () => {
    const d = withBottom(withBack(d0(), {
      holes: [row('width', 'min', 0.1875)],
      mortises: [{ id: 'm1', face: 'thickness', from: 'min', along: 'length', alongFrom: 'min', station: 5, long: 1, short: 0.25, acrossFrom: 'min', inset: 1.5, depth: 0.25 }],
    } as Partial<Board>));
    expect(k.plan(d, ['b', 'l', 'r'])).toBe('Back has mortises — box joints work on plain stock for now.');
  });

  it('D4.3: Back face-biscuited to the Bottom (a recognised joint the move breaks) refuses, naming it', () => {
    // dovetailedDrawer's butt drawer (Back 3/4") on a 3/4" Bottom (an edge-to-face butt biscuit needs both parts over 1/2", BB-R25):
    // Back biscuited to the Bottom, then the corners dovetailed (a dovetailed Back's edge reads as already joined, so this order).
    // The planner measures Back's slot from its OUTSIDE face (on-edge thickness runs reversed), which a Properties thinning moves;
    // the same slot re-stored from the inside face (`acrossFrom: 'max'`, the same world place) stays put, so the joint survives the
    // thinning to 5/8" and only the move would pull the slots apart.
    const dk = KINDS[1]!;
    const fb = (id: string, name: string, z: number) => createBoard({ id, name, posture: 'on-edge', rotation: 0, length: 12, width: 6, thickness: 0.75, position: [0.5, 0, z] });
    const side = (id: string, name: string, x: number) => createBoard({ id, name, posture: 'on-edge', rotation: 90, length: 17.5, width: 6, thickness: 0.5, position: [x, 0, 0] });
    const bottom = createBoard({ id: 'bt', name: 'Bottom', posture: 'flat', rotation: 0, length: 13, width: 17.5, thickness: 0.75, position: [0, -0.75, 0] });
    const plain: SloydDocument = { ...dk.make(), boards: [fb('f', 'Front', 0), fb('b', 'Back', 16.75), side('l', 'Side left', 0), side('r', 'Side right', 12.5), bottom] };
    const biscuited = applyButtBiscuits(plain, ok(buttBiscuitPlan(plain, ['b', 'bt'], { size: null, count: null })));
    const jointed = dk.apply(biscuited, ok(dk.plan(biscuited, ['f', 'b', 'l', 'r'])) as never);
    const inside = { ...jointed, boards: jointed.boards.map((b) => ('length' in b && b.id === 'b'
      ? { ...b, biscuitSlots: b.biscuitSlots!.map((x) => ({ ...x, acrossFrom: 'max' as const, inset: b.thickness - x.inset - x.short })) } : b)) };
    const joined = (x: SloydDocument) => {
      const f = flatDocument(x);
      return biscuitJoints(f).map((j) => [f.boards[j.a]!.id, f.boards[j.b]!.id].sort());
    };
    expect(joined(inside)).toEqual([['b', 'bt']]);
    const d = thinned(inside, 'b', 0.625);
    expect(joined(d)).toEqual([['b', 'bt']]);
    expect(dk.plan(d, ['b', 'l', 'r'])).toBe('Back would move 1/8" out to meet the ends, which would pull its biscuit slots away from Bottom: move it yourself first.');
  });

  /** A part standing on nothing in particular, touching or engaging Back from inside (z < 16.5, Back's inside face). */
  const withPart = (z0: number, z1: number): SloydDocument => {
    const d = d0();
    return { ...d, boards: [...d.boards, createBoard({ id: 'x', name: 'Divider', posture: 'on-edge', rotation: 90, length: z1 - z0, width: 3, thickness: 0.5, position: [6, 0.5, z0] })] };
  };
  it('D4.4: a divider butting Back\'s inside face would be left behind', () => {
    expect(k.plan(withPart(0.5, 16.5), ['b', 'l', 'r'])).toBe('Back would move 1/8" out to meet the ends, which would pull it away from Divider: move it yourself first.');
  });
  it('D4.4: a part engaged deeper than the move stays engaged: plans', () => {
    ok(k.plan(withPart(0.5, 16.75), ['b', 'l', 'r']));
  });
  it('D4.4: a part engaged less than the move would come out: refuses', () => {
    expect(k.plan(withPart(0.5, 16.5625), ['b', 'l', 'r'])).toBe('Back would move 1/8" out to meet the ends, which would pull it away from Divider: move it yourself first.');
  });
  it('D4.4: a part the move would push Back into', () => {
    // Behind the drawer, 1/16" off Back's thinned outside face (its old face was 1/8" further out).
    expect(k.plan(withPart(16.9375, 20), ['b', 'l', 'r'])).toBe('Back would move 1/8" out to meet the ends, which would push it into Divider: move it yourself first.');
  });
  it('D4.4: a part the move only reaches (APART → TOUCHING: Back returns to wood it held when cut): plans', () => {
    // Behind the drawer at Back's OLD outside face (17): 1/8" off the thinned Back before, touching it after.
    const p = ok(k.plan(withPart(17, 20), ['b', 'l', 'r']));
    expect(byId(k.apply(withPart(17, 20), p as never), 'b').position[2]).toBe(16.625);
  });
  it('D4.4: a bottom under the walls stays under them: plans', () => {
    const d = d0();
    const bottom = createBoard({ id: 'bt', name: 'Bottom', posture: 'flat', length: 13, width: 17, thickness: 0.5, position: [0, -0.5, 0] });
    ok(k.plan({ ...d, boards: [...d.boards, bottom] }, ['b', 'l', 'r']));
  });
});

describe('a Definition placed twice: every copy moves, every copy is judged (fu 982 (a) D2, D4.4)', () => {
  const k = KINDS[0]!;
  const at = (id: string, x: number, rotation: Rotation): Instance => ({ id, name: id, definition: 'd1', position: [x, 0, 0], rotation });
  const placedTwice = (extra: Board[] = []): SloydDocument => {
    const d = thinned(k.make(), 'b', 0.375);
    return { ...d, boards: extra, instances: [at('p', 0, 0), at('t', 40, 180)], definitions: [{ id: 'd1', boards: d.boards as Board[], instances: [], hardware: [] }] };
  };
  it('planning one copy moves both copies\' Backs onto their ends', () => {
    const d = placedTwice();
    const after = k.apply(d, ok(k.plan(d, ['p/b', 'p/l', 'p/r'])) as never);
    expect(k.misfits(worldParts(after))).toEqual([]);
    for (const c of ['p', 't']) expect(boxOf({ ...after, instances: after.instances.filter((i) => i.id === c) })).toEqual(boxOf({ ...d, instances: d.instances.filter((i) => i.id === c) }));
  });
  it('the OTHER copy\'s Back has a part butting it: refuses, naming that part', () => {
    // The turned copy's Back keeps its INSIDE face too (its stored min corner), here its world max face; a part butting it.
    const t = byId(placedTwice(), 't/b');
    const inside = t.position[2]! + t.thickness;
    const block = createBoard({ id: 'x', name: 'Spacer', posture: 'on-edge', rotation: 90, length: 4, width: 3, thickness: 0.5, position: [t.position[0]! + 3, 0.5, inside] });
    expect(k.plan(placedTwice([block]), ['p/b', 'p/l', 'p/r'])).toBe('p › Back would move 1/8" out to meet the ends, which would pull it away from Spacer: move it yourself first.');
  });
  it('fu 989 review: a hole on the OTHER copy\'s Back reaching a Bottom under that copy refuses, as on the selected copy', () => {
    const row = { id: 'h1', face: 'width' as const, from: 'min' as const, diameter: 0.125, depth: 0.25, along: 'length' as const,
      alongFrom: 'min' as const, station: 6, count: 1, pitch: 1, acrossFrom: 'min' as const, inset: 0.1875 };
    const holed = (extra: Board[]): SloydDocument => {
      const d = placedTwice(extra);
      return { ...d, definitions: d.definitions.map((df) => ({ ...df, boards: df.boards.map((b) => ('length' in b && b.id === 'b' ? { ...b, holes: [row] } : b)) })) };
    };
    /** A Bottom under copy `c`'s walls (1" past them all round), touching their bottom edges. */
    const under = (c: string) => {
      const w = worldParts(holed([])).filter((b) => b.id.startsWith(`${c}/`)).map(partBounds);
      const mn = [0, 1, 2].map((a) => Math.min(...w.map((b) => b.min[a]!)));
      const mx = [0, 1, 2].map((a) => Math.max(...w.map((b) => b.max[a]!)));
      return createBoard({ id: 'bt', name: 'Bottom', posture: 'flat', rotation: 0, length: mx[0]! - mn[0]! + 2, width: mx[2]! - mn[2]! + 2, thickness: 0.5, position: [mn[0]! - 1, mn[1]! - 0.5, mn[2]! - 1] });
    };
    const refusal = 'p › Back would move 1/8" out to meet the ends, which would pull its holes away from Bottom: move it yourself first.';
    expect(k.plan(holed([under('p')]), ['p/b', 'p/l', 'p/r'])).toBe(refusal);
    expect(k.plan(holed([under('t')]), ['p/b', 'p/l', 'p/r'])).toBe(refusal);
    expect(typeof k.plan(holed([]), ['p/b', 'p/l', 'p/r'])).not.toBe('string');
  });
});

describe('the gate (fu 982 (a) D1)', () => {
  it('jointed parts are recognised through the kind only: the drawer fixtures carry their joints', () => {
    for (const k of KINDS) expect(worldParts(k.make()).every(k.jointed)).toBe(true);
  });
});

describe('a flush neighbouring drawer is never a corner of the thinned part (fu 982 (a) review)', () => {
  // A second drawer set flush beside (+X) or behind (+Z) the first puts an end on the thinned part's OLD outside face; the restored
  // retry pairs it, but its slab only touches the part's run (`engages`): it is neither a partner nor a closure refusal. Measured
  // before the fix: all eight cases refused as a closure naming the neighbour's part.
  for (const k of KINDS) {
    const base = k.make();
    const parts = worldParts(base);
    const W = Math.max(...parts.map((b) => partBounds(b).max[0]!));
    const D = Math.max(...parts.map((b) => partBounds(b).max[2]!));
    for (const [layout, off] of [['side by side', [W, 0, 0]], ['back to back', [0, 0, D]]] as const) {
      for (const id of ['b', 'r'] as const) {
        it(`${k.name}, ${layout}, ${NAME[id]} thinned: plans, moves it, names only its own partners`, () => {
          const two = (base.boards as Board[]).flatMap((b) => [b, {
            ...b, id: `${b.id}2`, name: `${b.name} 2`, position: [b.position[0] + off[0], b.position[1], b.position[2] + off[2]] as Board['position'],
          }]);
          const d: SloydDocument = { ...base, boards: two.map((b) => (b.id === id ? { ...b, thickness: k.thin[id] } : b)) };
          const p = ok(k.plan(d, ['f', 'b', 'l', 'r']));
          expect(p.corners).toHaveLength(4);
          const L = id === 'b' && k.name === 'dovetails' ? '1/4"' : '1/8"';
          expect(p.notes).toContain(`Moved ${NAME[id]} ${L} out to meet the ends of ${PARTNERS[id].map((x) => NAME[x]).join(' and ')}.`);
          const after = k.apply(d, p as never);
          expect(k.misfits(worldParts(after))).toEqual([]);
          for (const x of ['f', 'b', 'l', 'r']) expect(byId(after, `${x}2`)).toEqual(byId(d, `${x}2`));
        });
      }
    }
  }
});

describe('a mirrored copy follows the Definition edit (fu 982 (a) review)', () => {
  const at = (id: string, x: number, mirrored: boolean): Instance => ({ id, name: id, definition: 'd1', position: [x, 0, 0], rotation: 0, ...(mirrored ? { mirrored: true } : {}) });
  for (const k of KINDS) {
    it(`${k.name}: Side right thinned (its thickness axis is the mirror axis); planning the plain copy moves both copies outward`, () => {
      const d0 = thinned(k.make(), 'r', k.thin.r);
      const d: SloydDocument = { ...d0, boards: [], instances: [at('p', 0, false), at('m', 40, true)], definitions: [{ id: 'd1', boards: d0.boards as Board[], instances: [], hardware: [] }] };
      const fresh = k.make();
      const freshPlaced: SloydDocument = { ...fresh, boards: [], instances: d.instances, definitions: [{ id: 'd1', boards: fresh.boards as Board[], instances: [], hardware: [] }] };
      const after = k.apply(d, ok(k.plan(d, ['p/f', 'p/b', 'p/l', 'p/r'])) as never);
      expect(k.misfits(worldParts(after))).toEqual([]);
      // Each copy's outside is what it was before the thinning (the mirrored copy's Side right moved toward world -X).
      for (const c of ['p', 'm']) {
        const only = (x: SloydDocument) => ({ ...x, instances: x.instances.filter((i) => i.id === c) });
        expect(boxOf(only(after))).toEqual(boxOf(only(freshPlaced)));
      }
      expect(byId(after, 'm/r').position[0]).toBeLessThan(byId(d, 'm/r').position[0]);
    });
  }
});

describe('half-blind: the pins part thinned past its lap (fu 982 (a) spec test 9)', () => {
  const plan = (d: SloydDocument, ids: readonly string[]) => dovetailPlan(d, ids, { slope: 8, count: 3, swap: false, joint: 'keep' });
  it('Back (pins, lap 1/4") thinned by 3/8": the tails ends run past it; Back moves out 3/8" and the lap is 1/4" again', () => {
    const fresh = dovetailedDrawer({ joint: 'half-blind' });
    const d = thinned(fresh, 'b', 0.375);
    const p = ok(plan(d, ['b', 'l', 'r']));
    expect(p.notes).toContain('Moved Back 3/8" out to meet the ends of Side left and Side right.');
    const after = applyDovetails(d, p);
    expect(byId(after, 'b').position[2]).toBe(byId(fresh, 'b').position[2]! + 0.375);
    expect(dovetailsOf(byId(after, 'b')).map((x) => x.lap)).toEqual([0.25, 0.25]);
    expect(dovetailMisfits(worldParts(after))).toEqual([]);
    expect(boxOf(after)).toEqual(boxOf(fresh));
  });
  it('Back thinned by 1/4" (no more than its lap): the ends are still in its slab, nothing moves (as before)', () => {
    const d = thinned(dovetailedDrawer({ joint: 'half-blind' }), 'b', 0.5);
    const p = ok(plan(d, ['b', 'l', 'r']));
    expect(p.notes.some((n) => n.startsWith('Moved '))).toBe(false);
    expect(byId(applyDovetails(d, p), 'b').position).toEqual(byId(d, 'b').position);
  });
});

describe('perf: a select-all over 20 drawers (80 parts; fu 982 (a) D1, spec test 10)', () => {
  // Measured 2026-12-08 (min of 9 after 3 warm-ups): fitting 29.6 ms (24.5 with the hook off; 135 before `jointedDims` was asked
  // once per board), every Back thinned 49 ms (twice the corners, plus 20 closure scans), joint-free 5.9 ms (as with it off). Each
  // guard is about three times its measurement, the MINIMUM of 9 runs; lower them only.
  const base = boxJointedDrawer();
  const grid = (thin: boolean): SloydDocument => ({
    ...base,
    boards: Array.from({ length: 20 }, (_, n) => (base.boards as Board[]).map((b) => ({
      ...b, id: `${b.id}${n}`, name: `${b.name} ${n}`, thickness: thin && b.id === 'b' ? 0.375 : b.thickness,
      position: [b.position[0] + (n % 5) * 20, b.position[1] + Math.floor(n / 5) * 10, b.position[2]] as Board['position'],
    }))).flat(),
  });
  const minTime = (d: SloydDocument) => {
    const ids = d.boards.map((b) => b.id);
    const times: number[] = [];
    for (let i = 0; i < 12; i += 1) {
      const t0 = performance.now();
      ok(boxJointPlan(d, ids, { width: 0.5, swap: false }));
      if (i >= 3) times.push(performance.now() - t0);
    }
    return Math.min(...times);
  };
  it('every drawer fitting: at most 90 ms', () => {
    expect(minTime(grid(false))).toBeLessThan(90);
  });
  it('every Back thinned: at most 150 ms, and all 80 corners planned', () => {
    expect(ok(boxJointPlan(grid(true), grid(true).boards.map((b) => b.id), { width: 0.5, swap: false })).corners).toHaveLength(80);
    expect(minTime(grid(true))).toBeLessThan(150);
  });
});
