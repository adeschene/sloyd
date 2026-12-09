// fu 504: Remove takes the JOINT. `dovetailPartners` pairs through the misfit decider's own corners (`storedCorners`) and follows
// shared storage (a linked twin) to a fixed point; an end with no stored partner takes only itself.
import { describe, expect, it } from 'vitest';
import { createBoard, createDocument } from './document';
import { applyDovetails, dovetailMisfits, dovetailPartners, dovetailPlan } from './dovetails';
import { dovetailsOf } from './dovetailModel';
import { toWorld } from './snapPoints';
import { sharedOf } from './links';
import { worldParts } from './tree';
import type { Board, Shape, ShapedBoard, SloydDocument } from './types';

/** A drawer (sides 1/2", Front and Back 3/4", inside 12 × 16, 6" tall), ids suffixed `tag`, min corner at x0. */
function drawerParts(tag = '', x0 = 0): Board[] {
  const h = 6, tS = 0.5, tF = 0.75, iw = 12, id = 16;
  const fb = (i: string, name: string, z: number) => createBoard({ id: i + tag, name: name + tag, posture: 'on-edge', rotation: 0, length: iw, width: h, thickness: tF, position: [x0 + tS, 0, z] });
  const side = (i: string, name: string, x: number) => createBoard({ id: i + tag, name: name + tag, posture: 'on-edge', rotation: 90, length: id + 2 * tF, width: h, thickness: tS, position: [x, 0, 0] });
  return [fb('f', 'Front', 0), fb('b', 'Back', tF + id), side('l', 'Side left', x0), side('r', 'Side right', x0 + iw + tS)];
}
const planned = (doc: SloydDocument, ids: string[]): SloydDocument => {
  const p = dovetailPlan(doc, ids, { slope: 8, count: 3, swap: false });
  if (typeof p === 'string') throw new Error(p);
  return applyDovetails(doc, p);
};
const docOf = (boards: Board[], extra: Partial<SloydDocument> = {}): SloydDocument => ({ ...createDocument('Drawer'), boards, ...extra });
const ids = (tag = '') => ['f', 'b', 'l', 'r'].map((i) => i + tag);

/** The stored dovetail of world part `id` whose END (its face centre, mapped to world by `toWorld`) is nearer world part `toward`'s
 *  centre. */
function endToward(world: Board[], id: string, toward: string) {
  const p = world.find((b) => b.id === id)!;
  const t = world.find((b) => b.id === toward)!;
  const centre = toWorld(t, { length: t.length / 2, width: t.width / 2, thickness: t.thickness / 2 });
  const endAt = (d: { dim: 'length' | 'width' | 'thickness'; end: 'min' | 'max' }) => {
    const q = { length: p.length / 2, width: p.width / 2, thickness: p.thickness / 2 };
    q[d.dim] = d.end === 'min' ? 0 : p[d.dim];
    const w = toWorld(p, q);
    return Math.hypot(w[0] - centre[0], w[1] - centre[1], w[2] - centre[2]);
  };
  return [...dovetailsOf(p)].sort((a, b) => endAt(a) - endAt(b))[0]!;
}

describe('dovetailPartners (fu 504)', () => {
  it('a plain drawer: Side left\'s front end takes the Front\'s left end, and nothing else', () => {
    const world = worldParts(planned(docOf(drawerParts()), ids())) as Board[];
    const mine = endToward(world, 'l', 'f');
    const theirs = endToward(world, 'f', 'l');
    expect(mine.role).not.toBe(theirs.role);
    expect([...dovetailPartners(world, mine.id)].sort()).toEqual([mine.id, theirs.id].sort());
    expect([...dovetailPartners(world, theirs.id)].sort()).toEqual([mine.id, theirs.id].sort());
  });

  it('an end with no partner (the Front deleted) takes only itself', () => {
    const world = (worldParts(planned(docOf(drawerParts()), ids())) as Board[]);
    const mine = endToward(world, 'l', 'f');
    expect([...dovetailPartners(world.filter((b) => b.id !== 'f'), mine.id)]).toEqual([mine.id]);
  });

  it('a FAULTED partner is still followed (the misfit decider skips it; Remove must not)', () => {
    const world = worldParts(planned(docOf(drawerParts()), ids())) as Board[];
    const mine = endToward(world, 'l', 'f');
    const theirs = endToward(world, 'f', 'l');
    const faulted = world.map((b) => (b.id === 'f' ? { ...b, dovetails: dovetailsOf(b).map((d) => (d.id === theirs.id ? { ...d, slope: 20 } : d)) } : b));
    expect([...dovetailPartners(faulted, mine.id)].sort()).toEqual([mine.id, theirs.id].sort());
  });

  it('a THINNED partner (min corner kept, its end now runs past): found through the restored retry', () => {
    const world = worldParts(planned(docOf(drawerParts()), ids())) as Board[];
    const thinned = world.map((b) => (b.id === 'b' ? { ...b, thickness: 0.5 } : b));
    expect(dovetailMisfits(thinned).some((m) => m.pastPartner)).toBe(true);
    const side = dovetailMisfits(thinned).find((m) => m.pastPartner)!;
    const sideEnd = dovetailsOf(thinned.find((b) => b.id === side.part)!).find((d) => d.id === side.dovetail)!;
    const got = dovetailPartners(thinned, sideEnd.id);
    expect(got.size).toBe(2);
    const other = [...got].find((x) => x !== sideEnd.id)!;
    expect(dovetailsOf(thinned.find((b) => b.id === side.partner)!).some((d) => d.id === other)).toBe(true);
  });

  it('side by side drawers: A\'s right side never reaches B\'s left side, flush beside it', () => {
    const A = drawerParts('', 0);
    const B = drawerParts('2', 13);
    const doc = planned(planned(docOf([...A, ...B]), ids()), ids('2'));
    const world = worldParts(doc) as Board[];
    for (const d of dovetailsOf(world.find((b) => b.id === 'r')!)) {
      const got = dovetailPartners(world, d.id);
      expect(got.size).toBe(2);
      for (const x of got) expect(['r', 'f', 'b'].some((id) => dovetailsOf(world.find((b) => b.id === id)!).some((y) => y.id === x))).toBe(true);
    }
  });

  it('LINKED sides (one Shape, Side right mirrored along its run): the shared end is followed to the corner it makes on the OTHER side', () => {
    const parts = drawerParts();
    const l = parts.find((b) => b.id === 'l')!;
    const shape: Shape = { id: 's1', ...sharedOf(l) };
    const user = (b: Board, mirrored: boolean): ShapedBoard =>
      ({ id: b.id, name: b.name, position: b.position, rotation: b.rotation, shape: 's1', ...(mirrored ? { mirrored: true as const } : {}) });
    const linked = docOf(parts.map((b) => (b.id === 'l' ? user(b, false) : b.id === 'r' ? user(b, true) : b)) as Board[], { shapes: [shape] });
    const world = worldParts(planned(linked, ids())) as Board[];
    const frontLeft = endToward(world, 'f', 'l');
    const sideLeftFront = endToward(world, 'l', 'f');
    // The sides share ONE stored list, and Side right is mirrored along its run: the stored end at Side left's FRONT is at Side
    // right's BACK, where it pairs with the Back's right end. Removing the Front's left end must take that corner too, or the
    // Back's right tails would sit over a plain end (the overlap fu 504 is about, on another corner).
    expect(endToward(world, 'r', 'b').id).toBe(sideLeftFront.id);
    const backRight = endToward(world, 'b', 'r');
    const got = dovetailPartners(world, frontLeft.id);
    expect([...got].sort()).toEqual([frontLeft.id, sideLeftFront.id, backRight.id].sort());
    // The other two corners are untouched.
    expect(got.has(endToward(world, 'f', 'r').id)).toBe(false);
    expect(got.has(endToward(world, 'b', 'l').id)).toBe(false);
  });
});
