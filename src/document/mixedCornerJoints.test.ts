import { describe, expect, it } from 'vitest';
import { createBoard, createDocument, flatDocument, migrateDocument } from './document';
import { applyBoxJoints, boxJointMisfits, boxJointPlan, fingerCorners, fingerSets, type BoxJointOptions } from './boxJoints';
import { applyDovetails, dovetailMisfits, dovetailPlan, type DovetailOptions } from './dovetails';
import { dovetailsOf } from './dovetailModel';
import { checkDesign, worldBox } from './designCheck';
import { MOVE_OUT_COPY } from './cornerText';
import { buildCutList } from './cutlist';
import { clippedRegion } from './cuts';
import { stretchPlan } from './stretch';
import { sharedOf } from './links';
import { worldParts } from './tree';
import type { Board, Rotation, ShapedBoard, SloydDocument } from './types';
import { boxBesideEdgeLips, boxDovetailsTwoEdges, boxOnDovetailEnd } from './boxJointText';
import { dovetailBoxTwoEdges, dovetailLipsBesideBox, dovetailOnBoxEnd, dovetailPartsBoxJoints } from './dovetailText';

// fu 503 (mixed corner joints design): box joints and dovetails on one part, at different ENDS of one dimension (R1, R2), never
// with dovetail lips along a box-jointed part's edges (R3, R4). The oracle is each kind planned ALONE on the same parts.

const NO_LIMITS = { width: null, depth: null, height: null, maxParts: 100 };
const BOX: BoxJointOptions = { width: 0.5, swap: false };
const DT: DovetailOptions = { slope: 8, count: null, swap: false };

/** A butt drawer on the floor: Front (`f`) and Back (`b`) 13 long on X, on edge, at z 0–0.75 and 16.75–17.5; the sides (`l`, `r`)
 *  between them, on edge turned 90, 16 long on Z, at x 0–0.5 and 12.5–13. Every corner's J is Y. `link` makes the sides one
 *  Shape's users (Side right turned `rot`, mirrored or not). */
function drawer(link?: { rot: Rotation; mirrored: boolean }, sideRot: Rotation = 90): SloydDocument {
  const fb = (id: string, name: string, z: number) => createBoard({ id, name, posture: 'on-edge', rotation: 0, length: 13, width: 6, thickness: 0.75, position: [0, 0, z] });
  const side = (id: string, name: string, x: number) => createBoard({ id, name, posture: 'on-edge', rotation: sideRot, length: 16, width: 6, thickness: 0.5, position: [x, 0, 0.75] });
  const l = side('l', 'Side left', 0);
  if (!link) return { ...createDocument('Mixed'), boards: [fb('f', 'Front', 0), fb('b', 'Back', 16.75), l, side('r', 'Side right', 12.5)] };
  const user = (id: string, name: string, x: number, rotation: Rotation, mirrored: boolean): ShapedBoard =>
    ({ id, name, position: [x, 0, 0.75], rotation, shape: 's1', ...(mirrored ? { mirrored: true as const } : {}) });
  return migrateDocument({ ...createDocument('Linked'), boards: [fb('f', 'Front', 0), fb('b', 'Back', 16.75),
    user('l', 'Side left', 0, 90, false), user('r', 'Side right', 12.5, link.rot, link.mirrored)] as Board[], shapes: [{ id: 's1', ...sharedOf(l) }] });
}
const boxed = (doc: SloydDocument, ids: string[], o: Partial<BoxJointOptions> = {}): SloydDocument | string => {
  const p = boxJointPlan(doc, ids, { ...BOX, ...o });
  return typeof p === 'string' ? p : applyBoxJoints(doc, p);
};
const dovetailed = (doc: SloydDocument, ids: string[], o: Partial<DovetailOptions> = {}): SloydDocument | string => {
  const p = dovetailPlan(doc, ids, { ...DT, ...o });
  return typeof p === 'string' ? p : applyDovetails(doc, p);
};
const ok = (d: SloydDocument | string): SloydDocument => {
  if (typeof d === 'string') throw new Error(`refused: ${d}`);
  return d;
};
const part = (doc: SloydDocument, id: string) => worldParts(doc).find((b) => b.id === id)!;
/** A part's joints, ids dropped: its notches as WORLD boxes (sorted; review finding 3: part-local regions passed only because the
 *  sides are turned 90), its dovetails' fields and its world box. */
const world = (b: Board) => ({
  box: [b.position, b.length, b.width, b.thickness, b.rotation, b.posture],
  notches: fingerSets(b).flatMap((s) => s.cutIds).map((id) => worldBox(b, clippedRegion(b, b.cuts.find((c) => c.id === id)!))).map((r) => JSON.stringify(r)).sort(),
  dovetails: dovetailsOf(b).map(({ id: _id, ...rest }) => JSON.stringify(rest)).sort(),
});
const sound = (doc: SloydDocument) => {
  const ws = worldParts(doc);
  expect(boxJointMisfits(ws)).toEqual([]);
  expect(dovetailMisfits(ws)).toEqual([]);
  expect(checkDesign(flatDocument(doc), NO_LIMITS)).toEqual([]);
};

describe('a drawer dovetailed at the front and box-jointed at the back (R1)', () => {
  const both = (order: 'box first' | 'dovetails first') => (order === 'box first'
    ? ok(dovetailed(ok(boxed(drawer(), ['b', 'l', 'r'])), ['f', 'l', 'r']))
    : ok(boxed(ok(dovetailed(drawer(), ['f', 'l', 'r'])), ['b', 'l', 'r'])));
  for (const order of ['box first', 'dovetails first'] as const) {
    it(`${order}: each side carries fingers at the back and tails at the front, every corner sound`, () => {
      const doc = both(order);
      for (const id of ['l', 'r']) {
        expect(fingerSets(part(doc, id)).length).toBe(1);
        expect(dovetailsOf(part(doc, id)).map((d) => d.role)).toEqual(['tails']);
      }
      expect(fingerCorners(worldParts(doc)).length).toBe(2);
      sound(doc);
    });
  }
  it('the order does not matter: both orders give the same parts, exactly (ids aside)', () => {
    const a = both('box first'), b = both('dovetails first');
    for (const id of ['f', 'b', 'l', 'r']) expect(world(part(a, id)), id).toEqual(world(part(b, id)));
  });
  it('the back and the front are exactly what each kind plans alone on the same corners', () => {
    const doc = both('box first');
    // The back: box joints alone on the plain drawer cut it exactly so (the sides' dovetails change nothing at the back) ...
    expect(world(part(doc, 'b'))).toEqual(world(part(ok(boxed(drawer(), ['b', 'l', 'r'])), 'b')));
    // ... and the front: dovetails alone on the plain drawer.
    expect(world(part(doc, 'f'))).toEqual(world(part(ok(dovetailed(drawer(), ['f', 'l', 'r'])), 'f')));
    // Each side: its back end's notches as box joints alone cut them, its front end's tails as dovetails alone lay them.
    for (const id of ['l', 'r']) {
      expect(world(part(doc, id)).notches, id).toEqual(world(part(ok(boxed(drawer(), ['b', 'l', 'r'])), id)).notches);
      expect(world(part(doc, id)).dovetails, id).toEqual(world(part(ok(dovetailed(drawer(), ['f', 'l', 'r'])), id)).dovetails);
    }
  });
  it('sides turned 270 (their length toward world −Z): still exactly each kind alone, in world terms', () => {
    const doc = ok(dovetailed(ok(boxed(drawer(undefined, 270), ['b', 'l', 'r'])), ['f', 'l', 'r']));
    for (const id of ['l', 'r']) {
      expect(world(part(doc, id)).notches, id).toEqual(world(part(ok(boxed(drawer(undefined, 270), ['b', 'l', 'r'])), id)).notches);
      expect(world(part(doc, id)).dovetails, id).toEqual(world(part(ok(dovetailed(drawer(undefined, 270), ['f', 'l', 'r'])), id)).dovetails);
    }
    expect(fingerCorners(worldParts(doc)).length).toBe(2);
    sound(doc);
  });
  it('re-planning either kind keeps the other exactly', () => {
    const doc = both('dovetails first');
    const again = ok(boxed(doc, ['b', 'l', 'r']));
    const again2 = ok(dovetailed(doc, ['f', 'l', 'r']));
    for (const id of ['f', 'l', 'r']) expect(world(part(again, id)).dovetails).toEqual(world(part(doc, id)).dovetails);
    for (const id of ['b', 'l', 'r']) expect(world(part(again2, id)).notches).toEqual(world(part(doc, id)).notches);
    sound(again);
    sound(again2);
  });
  it('half-blind and lipped (Ends only) fronts', () => {
    for (const joint of ['half-blind', 'lipped'] as const) {
      const doc = ok(dovetailed(ok(boxed(drawer(), ['b', 'l', 'r'])), ['f', 'l', 'r'], { joint, lipEdges: 'ends' }));
      expect(fingerCorners(worldParts(doc)).length, joint).toBe(2);
      sound(doc);
    }
  });
  it('the cut list: the sides are one row with the finger line then the dovetail line', () => {
    const doc = both('box first');
    const rows = buildCutList(flatDocument(doc)).groups.flatMap((g) => g.rows);
    const sides = rows.find((r) => r.names.includes('Side left'))!;
    expect(sides.names).toEqual(['Side left', 'Side right']);
    expect(sides.setup.length).toBe(2);
    expect(sides.setup[0]).toMatch(/^Box joint — 12 fingers/);
    expect(sides.setup[1]).toMatch(/^Through dovetails — 4 tails/);
  });
});

describe('linked sides (one Shape), both orders', () => {
  for (const link of [{ rot: 90 as Rotation, mirrored: false }, { rot: 270 as Rotation, mirrored: true }]) {
    it(`Side right turned ${link.rot}${link.mirrored ? ', mirrored' : ''}: one Shape kept, every corner sound`, () => {
      for (const doc of [ok(dovetailed(ok(boxed(drawer(link), ['b', 'l', 'r'])), ['f', 'l', 'r'])),
        ok(boxed(ok(dovetailed(drawer(link), ['f', 'l', 'r'])), ['b', 'l', 'r']))]) {
        expect(doc.shapes?.length).toBe(1);
        expect(fingerCorners(worldParts(doc)).length).toBe(2);
        sound(doc);
      }
    });
  }
});

describe('R1: never both kinds at one end', () => {
  it('box joints over dovetailed corners refuse, naming the end', () => {
    const doc = ok(dovetailed(drawer(), ['f', 'b', 'l', 'r']));
    const before = JSON.stringify(doc);
    expect(boxJointPlan(doc, ['f', 'l', 'r'], BOX)).toBe(boxOnDovetailEnd('Front', 'length', 'min'));
    expect(JSON.stringify(doc)).toBe(before);
  });
  it('dovetails over box-jointed corners refuse, naming the end', () => {
    const doc = ok(boxed(drawer(), ['f', 'b', 'l', 'r']));
    expect(dovetailPlan(doc, ['f', 'l', 'r'], DT)).toBe(dovetailOnBoxEnd('Front', 'length', 'min'));
  });
  it('the words', () => {
    expect(boxOnDovetailEnd('Side left', 'length', 'max')).toBe('Side left has dovetails in its length max end, where the box joints go — remove them first.');
    expect(dovetailOnBoxEnd('Front', 'length', 'min')).toBe('Front has box joints in its length min end, where the dovetails go — remove them first.');
  });
});

describe('R2: one dimension per part (no three-way corner)', () => {
  // A lid lying on the drawer, its front end meeting the Front's top edge: a corner on the Front's WIDTH, J along X.
  const lid = () => createBoard({ id: 't', name: 'Lid', posture: 'flat', rotation: 90, length: 17.5, width: 13, thickness: 0.5, position: [0, 6, 0] });
  const withLid = (doc: SloydDocument): SloydDocument => ({ ...doc, boards: [...doc.boards, lid()] });
  it('box joints on the top edge of a Front dovetailed at its ends refuse', () => {
    const doc = withLid(ok(dovetailed(drawer(), ['f', 'l', 'r'])));
    expect(boxJointPlan(doc, ['f', 't'], BOX)).toBe(boxDovetailsTwoEdges('Front'));
  });
  it('dovetails at the ends of a Front box-jointed along its top edge refuse', () => {
    const doc = ok(boxed(withLid(drawer()), ['f', 't']));
    expect(fingerSets(part(doc, 'f')).map((s) => s.dim)).toEqual(['width']);
    expect(dovetailPlan(doc, ['f', 'l', 'r'], DT)).toBe(dovetailBoxTwoEdges('Front'));
  });
  it('the words', () => {
    expect(boxDovetailsTwoEdges('Front')).toBe('Front would be box-jointed and dovetailed on two different edges — that isn\'t supported yet.');
    expect(dovetailBoxTwoEdges('Front')).toBe('Front would be dovetailed and box-jointed on two different edges — that isn\'t supported yet.');
  });
});

describe('R3 and R4: dovetail lips along the edges never meet box joints on one part', () => {
  for (const lipEdges of ['all', 'ends-top'] as const) {
    it(`R3: a lipped corner (${lipEdges}) on a Front box-jointed at its other end refuses`, () => {
      const doc = ok(boxed(drawer(), ['f', 'l']));
      expect(dovetailPlan(doc, ['f', 'r'], { ...DT, joint: 'lipped', lipEdges })).toBe(dovetailLipsBesideBox('Front'));
    });
    it(`R4: box joints on a Front whose lips (${lipEdges}) run along its edges refuse, at any finger width`, () => {
      const doc = ok(dovetailed(drawer(), ['f', 'r'], { joint: 'lipped', lipEdges }));
      for (const width of [0.5, 5 / 16, 3 / 8]) expect(boxJointPlan(doc, ['f', 'l'], { width, swap: false }), String(width)).toBe(boxBesideEdgeLips('Front'));
    });
  }
  it('the safety net\'s words (reached only past R1–R3: switching R3 off, the lipped cases refuse with it, mutation-tested)', () => {
    expect(dovetailPartsBoxJoints('Front', 'Side left')).toBe('Dovetails here would part Front\'s box joints from Side left — that isn\'t supported yet.');
  });
  it('Ends only lips beside box joints are fine, either order', () => {
    sound(ok(dovetailed(ok(boxed(drawer(), ['f', 'l'])), ['f', 'r'], { joint: 'lipped', lipEdges: 'ends' })));
    sound(ok(boxed(ok(dovetailed(drawer(), ['f', 'r'], { joint: 'lipped', lipEdges: 'ends' })), ['f', 'l'])));
  });
  it('the words', () => {
    expect(dovetailLipsBesideBox('Front')).toBe('Front has box joints, so its lips can\'t run along its edges — choose Lip edges Ends only, or remove the box joints first.');
    expect(boxBesideEdgeLips('Front')).toBe('Front\'s dovetail lips run along its edges, so box joints can\'t go on its other end — Dovetail the corners again with Lip edges Ends only first.');
  });
});

describe('the move-out (fu 982 D4.3): a part moved out whole carries the other kind with it (review finding 1)', () => {
  /** `doc` with root part `id`'s thickness set to `t`, its min corner kept (a Back thinned after it was jointed). */
  const thinned = (doc: SloydDocument, id: string, t: number): SloydDocument =>
    ({ ...doc, boards: doc.boards.map((b) => (b.id === id ? { ...(b as Board), thickness: t } : b)) });
  it('box joints re-planned at a thinned Back that is dovetailed to Side left refuse, naming Side left', () => {
    const doc = ok(dovetailed(thinned(ok(boxed(drawer(), ['b', 'r'])), 'b', 0.5), ['b', 'l']));
    expect(dovetailMisfits(worldParts(doc))).toEqual([]);
    expect(boxJointPlan(doc, ['b', 'r'], BOX)).toBe(MOVE_OUT_COPY.feature('Back', 0.25, 'dovetails', 'Side left', doc.units));
  });
  it('the control: Side left plain, the same re-plan refuses by D4.4 (a contact the move breaks), as before', () => {
    const doc = thinned(ok(boxed(drawer(), ['b', 'r'])), 'b', 0.5);
    expect(boxJointPlan(doc, ['b', 'r'], BOX)).toBe(MOVE_OUT_COPY.contact('Back', 0.25, 'Side left', false, doc.units));
  });
  it('dovetails re-planned at a thinned Back box-jointed to Side right refuse, naming Side right (not the net)', () => {
    const doc = ok(boxed(thinned(ok(dovetailed(drawer(), ['b', 'l'])), 'b', 0.5), ['b', 'r']));
    expect(boxJointMisfits(worldParts(doc))).toEqual([]);
    expect(dovetailPlan(doc, ['b', 'l'], DT)).toBe(MOVE_OUT_COPY.feature('Back', 0.25, 'box joints', 'Side right', doc.units));
  });
  it('the words', () => {
    expect(MOVE_OUT_COPY.feature('Back', 0.25, 'dovetails', 'Side left', drawer().units))
      .toBe('Back would move 1/4" out to meet the ends, which would pull its dovetails away from Side left: move it yourself first.');
    expect(MOVE_OUT_COPY.carried('Back', 0.25, 'box joints', drawer().units))
      .toBe('Back would move 1/4" out to meet the ends, and its box joints would move with it: move it yourself first.');
  });
});

describe('Stretch on a mixed drawer (inv 64): exactly the drawer planned fresh at the new size', () => {
  const mixed = (doc: SloydDocument) => ok(boxed(ok(dovetailed(doc, ['f', 'l', 'r'])), ['b', 'l', 'r']));
  /** The plain drawer resized before planning: every board's J (Y) extent `h`, or its run along Z `depth`. */
  const resized = (o: { h?: number; depth?: number }): SloydDocument => {
    const d = drawer();
    return { ...d, boards: d.boards.map((b) => {
      const x = b as Board;
      const h = o.h ?? x.width;
      if (o.depth === undefined) return { ...x, width: h };
      return x.id === 'b' ? { ...x, position: [0, 0, o.depth - 0.75] } : x.id === 'l' || x.id === 'r' ? { ...x, length: o.depth - 1.5 } : x;
    }) };
  };
  for (const h of [8, 5, 7.5]) {
    it(`taller or shorter along J, to ${h}`, () => {
      const p = stretchPlan(mixed(drawer()), ['f', 'b', 'l', 'r'], 1, h, 3);
      if (p === null || 'refused' in p) throw new Error(JSON.stringify(p));
      const fresh = mixed(resized({ h }));
      for (const id of ['b', 'l', 'r']) expect(world(part(p.doc, id)).notches, id).toEqual(world(part(fresh, id)).notches);
      sound(p.doc);
    });
  }
  it('deeper along Z, to 20', () => {
    const p = stretchPlan(mixed(drawer()), ['f', 'b', 'l', 'r'], 2, 20, 8);
    if (p === null || 'refused' in p) throw new Error(JSON.stringify(p));
    const fresh = mixed(resized({ depth: 20 }));
    for (const id of ['f', 'b', 'l', 'r']) expect(world(part(p.doc, id)), id).toEqual(world(part(fresh, id)));
    sound(p.doc);
  });
});
