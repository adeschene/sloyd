import { describe, expect, it } from 'vitest';
import { squareStoolDocument } from './stoolFixture';
import { flatDocument, worldParts } from './tree';
import { mapWorld } from './treeEdit';
import {
  defaultHeight, railsPair, refitPlan, stretcherEnds, stretcherOf, stretcherPlan, withTenonDepth, type RefitPlan, type StretcherPlan,
} from './stretchers';
import { checkDesign, type DesignLimits } from './designCheck';
import { seatedIn } from './tenonJoints';
import { tenonsOf } from './roundTenons';
import { partAxis } from './legSockets';
import {
  STRETCHER_RAILS_NOT_PARALLEL, stretcherPastShoulders, stretcherRailsLinked, stretcherRailsNoOverlap,
} from './stretcherText';
import { linkByRole } from './roleLinks';
import { createBoard, createDocument, migrateDocument } from './document';
import { withTenons } from './roundTenons';
import type { Board, SloydDocument } from './types';

/** H stretchers (fu 476, spec 2026-12-19-sloyd-h-stretchers-design.md): a middle rung between two parallel stretchers. */

const NO_LIMITS: DesignLimits = { width: null, depth: null, height: null, maxParts: 100 };
const kindsOf = (doc: SloydDocument) => checkDesign(flatDocument(doc), NO_LIMITS).map((v) => `${v.kind}:${v.parts.join(',')}`);
const O = { size: 1, diameter: 5 / 8 };
const world = (d: SloydDocument) => worldParts(d);
const byName = (d: SloydDocument, n: string) => world(d).find((b) => b.name === n)!;
const byId = (d: SloydDocument, id: string) => world(d).find((b) => b.id === id)!;

function apply(doc: SloydDocument, p: StretcherPlan): SloydDocument {
  let out: SloydDocument = { ...doc, boards: [...doc.boards, p.rung] };
  for (const e of p.legs) out = mapWorld(out, (w) => w.map((b) => (b.id === e.id ? { ...b, holes: e.holes } : b)));
  return out;
}
function applyRefit(doc: SloydDocument, p: RefitPlan): SloydDocument {
  return mapWorld(doc, (w) => w.map((b) => {
    const r = p.rungs.find((e) => e.id === b.id);
    const l = p.legs.find((e) => e.id === b.id);
    return r || l ? { ...b, ...(r ? r.patch : {}), ...(l ? { holes: l.holes } : {}) } : b;
  }));
}
function add(doc: SloydDocument, ids: [string, string], height: number, o = O): { doc: SloydDocument; rung: string } {
  const p = stretcherPlan(doc, ids, { height, ...o });
  if (typeof p === 'string') throw new Error(p);
  return { doc: apply(doc, p), rung: p.rung.id };
}

/** The square stool with its two SIDE rungs (front leg to back leg, along Z) at `h`: the rails of an H. */
function sides(h = 6): { doc: SloydDocument; left: string; right: string } {
  const d0 = squareStoolDocument();
  const l = add(d0, [byName(d0, 'Front left').id, byName(d0, 'Back left').id], h);
  const r = add(l.doc, [byName(l.doc, 'Front right').id, byName(l.doc, 'Back right').id], h);
  return { doc: r.doc, left: l.rung, right: r.rung };
}

describe('H stretchers: the add', () => {
  it('two side rungs are a rails pair; two legs, a leg and a rung, or one rung twice are not', () => {
    const { doc, left, right } = sides();
    const w = world(doc);
    expect(railsPair(w, byId(doc, left), byId(doc, right))).toBe(true);
    expect(railsPair(w, byId(doc, left), byId(doc, left))).toBe(false);
    expect(railsPair(w, byName(doc, 'Front left'), byName(doc, 'Back left'))).toBe(false);
    expect(railsPair(w, byName(doc, 'Front left'), byId(doc, right))).toBe(false);
    expect(railsPair(w, byName(doc, 'Seat'), byId(doc, right))).toBe(false);
  });

  it('adds a middle rung along X, centred on the rails, held by its two seated tenons, and the design check is clean', () => {
    const s = sides();
    const h = defaultHeight(s.doc, [s.left, s.right], O.diameter);
    expect(h).toBe(6);
    const m = add(s.doc, [s.left, s.right], h);
    const rung = byId(m.doc, m.rung);
    const A = byId(m.doc, s.left);
    const B = byId(m.doc, s.right);
    // Along X (turn 0), its axis at height 6 and at the rails' shoulder-span middle on Z.
    expect(rung.rotation).toBe(0);
    expect(partAxis(rung).u).toEqual([1, 0, 0]);
    expect(partAxis(rung).p[1]).toBeCloseTo(6, 9);
    // The square stool is symmetric about z = 0, and so are the side rails' shoulder spans (±5.5625).
    expect(partAxis(rung).p[2]).toBeCloseTo(0, 9);
    // Each tenon is seated in a socket of its own rail, entering the face that looks at the other rail.
    const ts = tenonsOf(rung);
    expect(ts).toHaveLength(2);
    const seatedIn2 = (rail: Board) => ts.filter((t) => rail.holes.some((r) => seatedIn(rung, t, rail, r))).length;
    expect(seatedIn2(A)).toBe(1);
    expect(seatedIn2(B)).toBe(1);
    expect(kindsOf(m.doc)).toEqual([]);
    // Found again, seated, between the rails, at its height; its depth fields are there (fu 479).
    const f = stretcherOf(world(m.doc), rung)!;
    expect(f).not.toBeNull();
    expect(f.seated).toBe(true);
    expect(new Set(f.legs.map((l) => l.id))).toEqual(new Set([s.left, s.right]));
    expect(f.height).toBeCloseTo(6, 9);
    expect(stretcherEnds(world(m.doc), rung)).not.toBeNull();
    // The rails themselves are still leg stretchers, seated.
    expect(stretcherOf(world(m.doc), A)!.seated).toBe(true);
    expect(stretcherOf(world(m.doc), B)!.seated).toBe(true);
    // The length on the grid: rails' centre planes apart, rounded down to 1/16.
    const D = Math.abs(partAxis(A).p[0] - partAxis(B).p[0]);
    expect(rung.length).toBe(Math.floor(D * 16 + 1e-9) / 16);
  });

  it('removing one middle socket reports the rung, as a stale rung is reported (the support is the joint)', () => {
    const s = sides();
    const m = add(s.doc, [s.left, s.right], 6);
    const A = byId(m.doc, s.left);
    const noSocket = mapWorld(m.doc, (w) => w.map((b) => (b.id === A.id ? { ...b, holes: b.holes.slice(0, -1) } : b)));
    expect(kindsOf(noSocket)).not.toEqual([]);
    expect(stretcherOf(world(noSocket), byId(noSocket, m.rung))!.seated).toBe(false);
  });

  it('refuses rails that are not parallel: a side rung and the front rung', () => {
    const s = sides();
    const f = add(s.doc, [byName(s.doc, 'Front right').id, byName(s.doc, 'Front left').id], 8);
    // Not offered (the gate wants parallel rails), and the planner refuses it in so many words.
    expect(railsPair(world(f.doc), byId(f.doc, s.left), byId(f.doc, f.rung))).toBe(false);
    expect(stretcherPlan(f.doc, [s.left, f.rung], { height: 7, ...O })).toBe(STRETCHER_RAILS_NOT_PARALLEL);
  });

  it('refuses rails whose shoulder spans do not overlap by more than the rung', () => {
    // Two rails along Z on plain posts: x = 0 from z 0 to 10, and x = 10 from z 12 to 22 (no common span).
    const post = (name: string, x: number, z: number, s = 1.5) =>
      createBoard({ name, posture: 'upright', length: 30, width: s, thickness: s, position: [x - s / 2, 0, z - s / 2] });
    let d = migrateDocument({ ...createDocument('Posts'), boards: [post('P1', 0, 0), post('P2', 0, 10), post('P3', 10, 12), post('P4', 10, 22)] });
    const a = add(d, [byName(d, 'P1').id, byName(d, 'P2').id], 6);
    const b = add(a.doc, [byName(a.doc, 'P3').id, byName(a.doc, 'P4').id], 6);
    d = b.doc;
    expect(railsPair(world(d), byId(d, a.rung), byId(d, b.rung))).toBe(true);
    expect(stretcherPlan(d, [a.rung, b.rung], { height: 6, ...O })).toBe(stretcherRailsNoOverlap(byId(d, a.rung).name, byId(d, b.rung).name));
    // Overlapping by more than the rung (2" posts P3/P4 at z 6 and 16): it adds.
    let e = migrateDocument({ ...createDocument('Posts'), boards: [post('P1', 0, 0), post('P2', 0, 10), post('P3', 10, 6, 2), post('P4', 10, 16, 2)] });
    const c = add(e, [byName(e, 'P1').id, byName(e, 'P2').id], 6);
    const g = add(c.doc, [byName(c.doc, 'P3').id, byName(c.doc, 'P4').id], 6);
    e = g.doc;
    const m = add(e, [c.rung, g.rung], 6);
    const rung = byId(m.doc, m.rung);
    // Centred on the common SHOULDER span: z from 7 (the 2" posts' faces) to 9.25 → 8.125 (the rails' world extents, tip to
    // tip, would give 6 to 10 → 8).
    expect(partAxis(rung).p[2]).toBeCloseTo(8.125, 9);
    expect(kindsOf(m.doc)).toEqual([]);
  });

  it('refuses two rails that share a Shape and face the same way, with its own words', () => {
    const s = sides();
    const linked = linkByRole(s.doc, new Map([[s.left, 'rail'], [s.right, 'rail']]));
    expect(byId(linked, s.left).shape).toBeDefined();
    expect(byId(linked, s.left).shape).toBe(byId(linked, s.right).shape);
    expect(railsPair(world(linked), byId(linked, s.left), byId(linked, s.right))).toBe(true);
    const r = stretcherPlan(linked, [s.left, s.right], { height: 6, ...O });
    expect(r).toBe(stretcherRailsLinked(byId(linked, s.left).name, byId(linked, s.right).name));
  });

  it('a rung with one tenon through a rail into a post behind it is not a stretcher (one kind or the other)', () => {
    const post = (name: string, x: number, z: number) =>
      createBoard({ name, posture: 'upright', length: 30, width: 1.5, thickness: 1.5, position: [x - 0.75, 0, z - 0.75] });
    const d0 = migrateDocument({ ...createDocument('Posts'), boards: [
      post('P1', 0, 0), post('P2', 0, 10), post('P3', 10, 0), post('P4', 10, 10), post('Q', 11.6, 5),
    ] });
    const a = add(d0, [byName(d0, 'P1').id, byName(d0, 'P2').id], 6);
    const b = add(a.doc, [byName(a.doc, 'P3').id, byName(a.doc, 'P4').id], 6);
    // A rung along X from x 0 to x 11 (the left rail spans x -0.5..0.5, the right x 9.5..10.5; Q's wood starts at 10.85):
    // its min tenon (1" long) ends in the left rail; its max tenon (1.5" long) crosses the right rail AND enters Q.
    const base = createBoard({ name: 'Mixed', posture: 'flat', rotation: 0, length: 11, width: 1, thickness: 1, position: [0, 5.5, 4.5] });
    const rung = withTenons(base, [{ id: 't0', end: 'min', diameter: 0.5, length: 1 }, { id: 't1', end: 'max', diameter: 0.5, length: 1.5 }]);
    const d = { ...b.doc, boards: [...b.doc.boards, rung] };
    expect(stretcherOf(world(d), byId(d, rung.id))).toBeNull();
  });
});

describe('H stretchers: Fit again', () => {
  it('a middle rung moved along its rails re-fits where it was moved to; past the shoulders it refuses', () => {
    const s = sides();
    const m = add(s.doc, [s.left, s.right], 6);
    const shift = (d: SloydDocument, dz: number) =>
      mapWorld(d, (w) => w.map((b) => (b.id === m.rung ? { ...b, position: [b.position[0], b.position[1], b.position[2] + dz] } : b)));
    const near = shift(m.doc, 2);
    expect(stretcherOf(world(near), byId(near, m.rung))!.seated).toBe(false);
    const p = refitPlan(near, m.rung);
    if (typeof p === 'string') throw new Error(p);
    const fitted = applyRefit(near, p);
    const rung = byId(fitted, m.rung);
    expect(stretcherOf(world(fitted), rung)!.seated).toBe(true);
    expect(partAxis(rung).p[2]).toBeCloseTo(partAxis(byId(m.doc, m.rung)).p[2] + 2, 9);
    expect(kindsOf(fitted)).toEqual([]);
    // Fitted, the old rows were MOVED in place: each rail still has exactly one bore for it.
    expect(byId(fitted, s.left).holes.length).toBe(byId(m.doc, s.left).holes.length);
    // 5.2 along: the section (4.7 to 5.7) passes the rails' shoulders at 5.5625. (Further, at 6.2, the tenons reach the front
    // legs and the rung is found as an ordinary leg-to-leg stretcher, the upright scan first.)
    const far = shift(m.doc, 5.2);
    const f = stretcherOf(world(far), byId(far, m.rung))!;
    expect(new Set(f.legs.map((l) => l.id))).toEqual(new Set([s.left, s.right]));
    expect(refitPlan(far, m.rung)).toBe(stretcherPastShoulders(byId(far, m.rung).name, f.legs[0].name, f.legs[1].name));
  });

  it('a side rung re-fitted does not carry the middle rung (no cascade, spec non-goal): it reads stale or stays seated', () => {
    const s = sides();
    const m = add(s.doc, [s.left, s.right], 6);
    const p = refitPlan(m.doc, s.left);
    if (typeof p === 'string') throw new Error(p);
    expect(p.rungs.map((r) => r.id)).not.toContain(m.rung);
  });
});

describe('H stretchers: nothing else changes', () => {
  it('the no-overlap sentence names both rails', () => {
    expect(stretcherRailsNoOverlap('A', 'B')).toBe("A and B don't overlap enough for a rung between them.");
  });
});

describe('H stretchers: review follow-ups', () => {
  /** The side rails linked (one Shape), Right side turned 270 so its local faces mirror Left side's: facing each other. */
  function facingLinked() {
    const s = sides();
    const turned = mapWorld(s.doc, (w) => w.map((b) => (b.id === s.right ? { ...b, rotation: 270 as const } : b)));
    expect(stretcherOf(world(turned), byId(turned, s.right))!.seated).toBe(true);
    const linked = linkByRole(turned, new Map([[s.left, 'rail'], [s.right, 'rail']]));
    expect(byId(linked, s.left).shape).toBe(byId(linked, s.right).shape);
    return { ...s, doc: linked };
  }

  it('linked rails facing each other: Add reuses the shared row, both ends seated, the design clean', () => {
    const s = facingLinked();
    const p = stretcherPlan(s.doc, [s.left, s.right], { height: 6, ...O });
    if (typeof p === 'string') throw new Error(p);
    const d = apply(s.doc, p);
    const rung = byId(d, p.rung.id);
    expect(stretcherOf(world(d), rung)!.seated).toBe(true);
    expect(byId(d, s.left).holes).toHaveLength(1);
    expect(byId(d, s.right).holes).toHaveLength(1);
    expect(kindsOf(d)).toEqual([]);
  });

  it('linked rails facing each other: Fit again off their middle refuses with the link words; at the middle it fits', () => {
    const s = facingLinked();
    const m = add(s.doc, [s.left, s.right], 6);
    const moved = mapWorld(m.doc, (w) => w.map((b) => (b.id === m.rung ? { ...b, position: [b.position[0], b.position[1], b.position[2] + 2] } : b)));
    // Off their middle, the turned twin's copy of the shared row is mirrored about the middle: refused with the link words
    // (never the closure's "linked legs" sentence naming the rung twice).
    expect(refitPlan(moved, m.rung)).toBe(stretcherRailsLinked(byId(moved, s.left).name, byId(moved, s.right).name));
    // Back at their middle it fits: one shared row, seated at both ends.
    const p = refitPlan(m.doc, m.rung);
    if (typeof p === 'string') throw new Error(p);
    const d = applyRefit(m.doc, p);
    expect(stretcherOf(world(d), byId(d, m.rung))!.seated).toBe(true);
    expect(byId(d, s.left).holes).toHaveLength(1);
    expect(kindsOf(d)).toEqual([]);
  });

  it('linked rails with a socket removed: Fit again refuses with the link words, never a second row (final review)', () => {
    // A: facing twins, the shared row removed, the rung moved off the middle.
    const s = facingLinked();
    const m = add(s.doc, [s.left, s.right], 6);
    const bare = mapWorld(m.doc, (w) => w.map((b) => (b.id === s.left ? { ...b, holes: [] } : b)));
    expect(byId(bare, s.right).holes).toHaveLength(0);
    const movedA = mapWorld(bare, (w) => w.map((b) => (b.id === m.rung ? { ...b, position: [b.position[0], b.position[1], b.position[2] + 2] } : b)));
    expect(refitPlan(movedA, m.rung)).toBe(stretcherRailsLinked(byId(movedA, s.left).name, byId(movedA, s.right).name));
    // B: same-facing rails, the rung added unlinked, both sockets removed, then the rails linked.
    const u = sides();
    const mu = add(u.doc, [u.left, u.right], 6);
    const stripped = mapWorld(mu.doc, (w) => w.map((b) => (b.id === u.left || b.id === u.right ? { ...b, holes: [] } : b)));
    const linked = linkByRole(stripped, new Map([[u.left, 'rail'], [u.right, 'rail']]));
    expect(refitPlan(linked, mu.rung)).toBe(stretcherRailsLinked(byId(linked, u.left).name, byId(linked, u.right).name));
    // At the middle of facing twins with the shared row removed, it re-bores ONE shared row and seats both ends.
    const p = refitPlan(bare, m.rung);
    if (typeof p === 'string') throw new Error(p);
    const d = applyRefit(bare, p);
    expect(byId(d, s.left).holes).toHaveLength(1);
    expect(stretcherOf(world(d), byId(d, m.rung))!.seated).toBe(true);
  });

  it('a typed depth on a middle rung (fu 479): bored exact; one past the rail is a socket refusal, never a throw', () => {
    const s = sides();
    const m = add(s.doc, [s.left, s.right], 6);
    const rung = byId(m.doc, m.rung);
    const end = tenonsOf(rung)[0]!.end;
    const deeper = mapWorld(m.doc, (w) => w.map((b) => (b.id === m.rung ? withTenonDepth(b, end, 0.75) : b)));
    const p = refitPlan(deeper, m.rung);
    if (typeof p === 'string') throw new Error(p);
    const d = applyRefit(deeper, p);
    expect(stretcherOf(world(d), byId(d, m.rung))!.seated).toBe(true);
    const depths = [...byId(d, s.left).holes, ...byId(d, s.right).holes].map((r) => r.depth);
    expect(depths).toContain(0.75);
    expect(kindsOf(d)).toEqual([]);
    const tooDeep = mapWorld(m.doc, (w) => w.map((b) => (b.id === m.rung ? withTenonDepth(b, end, 1.25) : b)));
    expect(() => refitPlan(tooDeep, m.rung)).not.toThrow();
    expect(typeof refitPlan(tooDeep, m.rung)).toBe('string');
  });

  it('a rail running ALONG the rung is never its holder (the perpendicular rule)', () => {
    const post = (name: string, x: number, z: number) =>
      createBoard({ name, posture: 'upright', length: 30, width: 1.5, thickness: 1.5, position: [x - 0.75, 0, z - 0.75] });
    // A Z-rail at x 0 (posts z 0, 10) and an X-rail along z 5 from x 12 to x 22 (posts at x 12, 22, z 5).
    const d0 = migrateDocument({ ...createDocument('Posts'), boards: [post('P1', 0, 0), post('P2', 0, 10), post('P3', 12, 5), post('P4', 22, 5)] });
    const a = add(d0, [byName(d0, 'P1').id, byName(d0, 'P2').id], 6);
    const b = add(a.doc, [byName(a.doc, 'P3').id, byName(a.doc, 'P4').id], 6);
    // A rung along X on z 5 from x 0 to x 14: its min tenon ends in the Z-rail, its max tenon in the X-rail's end (x 12.75+).
    const base = createBoard({ name: 'Along', posture: 'flat', rotation: 0, length: 14, width: 1, thickness: 1, position: [0, 5.5, 4.5] });
    const rung = withTenons(base, [{ id: 't0', end: 'min', diameter: 0.5, length: 1 }, { id: 't1', end: 'max', diameter: 0.5, length: 1 }]);
    const d = { ...b.doc, boards: [...b.doc.boards, rung] };
    expect(stretcherOf(world(d), byId(d, rung.id))).toBeNull();
  });
});
