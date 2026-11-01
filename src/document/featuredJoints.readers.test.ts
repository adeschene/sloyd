import { beforeEach, describe, expect, it, vi } from 'vitest';
import { useStore } from '../store/store';
import { buildCutList, createBoard, createDocument, flatDocument, migrateDocument } from './document';
import type { BandType, Board, CurveCut, SloydDocument } from './types';
import { worldParts } from './tree';
import { archCurve } from './curves';
import { checkDesign, contactSolids, type Box, type DesignLimits } from './designCheck';
import { dovetailsOf } from './dovetailModel';
import { builtDovetails } from './dovetails';
import { fingerSets } from './boxJoints';
import { fingerSetLine } from './boxJointText';
import { boardBodies, bodyVolume, boardEdges } from './bodies';
import { catalogOf } from './materials';
import { weightOf } from './weight';
import { sectionCaps, type Section } from './section';
import { strips } from './banding';
import { bandLine } from './bandText';
import { dovetailLine } from './dovetailText';
import { curveLines } from './curveText';
import { curveDrawEdges, silhouetteLines } from './curveDrawing';
import { drawView, FRONT, SIDE, TOP, type Seg2, type View } from './drawing';
import { endFacing } from './geometry';
import { toWorld } from './snapPoints';
import { keepsExactly, keptParts } from './leanKeep';
import { documentToDesign } from './refineDesign';
import { ARCH } from './curveFixtures';
import { loop } from './sweepFixtures';
import { expectIntersection, featuredCases } from './featuredJointFixtures';
import { runRefine } from '../generate/run';
import { REFINE_MAX, plainForRefine } from '../generate/refine';
import { toWireDesign, type GeneratedDesign } from './generated';
import type { LlmClient, LlmRequest, LlmResult } from '../llm/types';

/**
 * Joints on featured parts, Task 7 (spec §5): the READERS on a corner-jointed part that carries other features — the design
 * checks (inv 38, 39: contacts trimmed by the curve's waste, joints held through the inscribed boxes), weight (inv 63), the
 * section caps (inv 51), the cut list, a kept overlap's drawing and row (the Task 6 ruling), and Refine (inv 56: kept
 * exactly). No reader changed: each must already read the joint ∩ the feature.
 */
const s = () => useStore.getState();
const setup = (doc: SloydDocument) => {
  useStore.setState({ doc, selectedIds: [], openPath: null, hiddenIds: [], past: [], future: [], tool: 'select', grabbed: null, tapeAnchor: null, tapeHover: null, tapeAxis: null, explode: 0, gesturing: false, gestureSnapshotTaken: false });
};
const part = (id: string) => worldParts(s().doc).find((b) => b.id === id)!;
const docOf = (boards: Board[], extra: Partial<SloydDocument> = {}): SloydDocument => ({ ...createDocument('Chest'), boards, ...extra });
const NO_LIMITS: DesignLimits = { width: null, depth: null, height: null, maxParts: 100 };
const SOLID: BandType = { id: 'bt-solid', name: 'Maple edging', kind: 'solid', thickness: 0.25, lengthAllowance: 0.5, material: 'maple', widthAllowance: 0.0625 };
const vol = (b: Board) => boardBodies(b).reduce((t, body) => t + bodyVolume(body), 0);

beforeEach(() => setup(docOf([])));

// ---- The chest (checks) -------------------------------------------------------------------------------------------

/**
 * A chest: the sides 1/2" on edge along Z, 8" tall, standing on the floor, each with a centred arch foot cutout on its
 * bottom edge (3" from each end, 1-1/2" rise), so it stands on two feet; the Front and Back 3/4" on edge along X between
 * the sides, 6" tall, carried 2" up — above the arches, OFF the floor, so only the corner joints hold them (the sides' J
 * span holds theirs: an uneven corner, the sides' plain wood below). Every number from these inputs (inv 23).
 */
const T_S = 0.5, T_FB = 0.75, IW = 30, ID = 16, H = 6, LIFT = 2;
const SIDE_L = ID + 2 * T_FB;
const FOOT = 3;
const footArch = (id: string): CurveCut =>
  ({ id, ...archCurve({ through: 'thickness', along: 'length', side: 'min', from: 'min', start: FOOT, span: SIDE_L - 2 * FOOT, rise: 1.5 }) }) as CurveCut;
function chest(curved = true, lift = LIFT): Board[] {
  const fb = (id: string, name: string, z: number) => createBoard({
    id, name, posture: 'on-edge', rotation: 0, length: IW, width: H, thickness: T_FB, position: [T_S, lift, z],
  });
  const side = (id: string, name: string, x: number) => createBoard({
    id, name, posture: 'on-edge', rotation: 90, length: SIDE_L, width: H + lift, thickness: T_S, position: [x, 0, 0], curves: curved ? [footArch(`c${id}`)] : [],
  });
  return [fb('f', 'Front', 0), fb('b', 'Back', ID + T_FB), side('l', 'Side left', 0), side('r', 'Side right', IW + T_S)];
}
const IDS = ['f', 'b', 'l', 'r'];
// Swap puts the tails on the Front and Back (unswapped, the sides along Z would take them). Box joints: 5/16" fingers (the
// uneven corner needs an odd count, the planner's own suggestion for these sizes).
const JOINTS = {
  dovetails: () => s().dovetailCorners(IDS, 8, null, true, 'through', null, null, 'ends'),
  'box joints': () => s().boxJointCorners(IDS, 5 / 16, false),
} as const;
const planned = (kind: keyof typeof JOINTS, curved = true, lift = LIFT) => {
  setup(docOf(chest(curved, lift)));
  expect(JOINTS[kind]()).toBeNull();
  return s().doc;
};
/** Two contact boxes TOUCH: within 1e-9 face to face on one axis, sharing more than 1e-9 on both others. */
function touching(p: Box, q: Box): boolean {
  for (let k = 0; k < 3; k += 1) {
    const face = Math.abs(p.min[k]! - q.max[k]!) <= 1e-9 || Math.abs(q.min[k]! - p.max[k]!) <= 1e-9;
    const others = [0, 1, 2].filter((i) => i !== k).every((i) => Math.min(p.max[i]!, q.max[i]!) - Math.max(p.min[i]!, q.min[i]!) > 1e-9);
    if (face && others) return true;
  }
  return false;
}
/** The arch's world span along Z on a side, read through `toWorld` from its stored station (never `endFacing`). */
const archSpan = (b: Board): [number, number] => {
  const c = b.curves[0]!;
  const z = [FOOT, SIDE_L - FOOT].map((u) => toWorld(b, { length: u, width: 0, thickness: 0 })[2]!).sort((a, q) => a - q);
  expect(c.uFrom).toBe('min');
  return [z[0]!, z[1]!];
};

describe('the checks on a jointed chest whose sides have arch feet (inv 38, 39)', () => {
  it.each(Object.keys(JOINTS) as (keyof typeof JOINTS)[])('%s: the fixture is what it says', (kind) => {
    planned(kind);
    for (const id of ['l', 'r']) {
      const b = part(id);
      expect(b.length).toBe(SIDE_L);                                              // the sides never move
      expect(b.curves).toHaveLength(1);
      // The arch is on the bottom edge: its middle at world y = 0.
      expect(toWorld(b, { length: SIDE_L / 2, width: 0, thickness: 0 })[1]).toBe(0);
      expect(b.position[1]).toBe(0);
    }
    for (const id of ['f', 'b']) expect(part(id).position[1]).toBe(LIFT);
    if (kind === 'dovetails') {
      for (const id of ['f', 'b']) expect(dovetailsOf(part(id)).map((d) => d.role)).toEqual(['tails', 'tails']);
      for (const id of ['l', 'r']) {
        expect(dovetailsOf(part(id)).map((d) => [d.role, d.plainMin])).toEqual([['pins', LIFT], ['pins', LIFT]]);
        expect(builtDovetails(part(id))).toHaveLength(2);
      }
    } else {
      for (const id of IDS) expect(fingerSets(part(id))).toHaveLength(2);
    }
  });

  it.each(Object.keys(JOINTS) as (keyof typeof JOINTS)[])('%s: every check passes, the Front and Back off the floor', (kind) => {
    const doc = planned(kind);
    for (const id of ['f', 'b']) expect(contactSolids(part(id)).every((q) => q.min[1]! >= LIFT - 1e-9)).toBe(true);
    expect(checkDesign(flatDocument(doc), NO_LIMITS)).toEqual([]);
  });

  it.each(Object.keys(JOINTS) as (keyof typeof JOINTS)[])('%s: the sides touch the floor only at the two feet, never under the arch', (kind) => {
    planned(kind);
    for (const id of ['l', 'r']) {
      const b = part(id);
      const [za, zb] = archSpan(b);
      expect([za, zb]).toEqual([FOOT, SIDE_L - FOOT]);
      const floor = contactSolids(b).filter((q) => q.min[1]! <= 1e-9);
      // No floor box shares any of the arch's open span on Z.
      for (const q of floor) expect(Math.min(q.max[2]!, zb) - Math.max(q.min[2]!, za), `${id} [${q.min[2]}, ${q.max[2]}]`).toBeLessThanOrEqual(1e-9);
      // ... and each foot stands (not vacuous).
      expect(floor.some((q) => q.max[2]! <= za + 1e-9)).toBe(true);
      expect(floor.some((q) => q.min[2]! >= zb - 1e-9)).toBe(true);
    }
  });

  it.each(Object.keys(JOINTS) as (keyof typeof JOINTS)[])('%s, the control: the same chest with no arches has floor wood under the middle', (kind) => {
    planned(kind, false);
    const floor = contactSolids(part('l')).filter((q) => q.min[1]! <= 1e-9);
    expect(floor.some((q) => Math.min(q.max[2]!, SIDE_L - FOOT) - Math.max(q.min[2]!, FOOT) > 1)).toBe(true);
  });

  it.each(Object.keys(JOINTS) as (keyof typeof JOINTS)[])('%s: the Front and Back are held through the joint: at each end, a box through the joint\'s run touches the side', (kind) => {
    planned(kind);
    for (const id of ['f', 'b']) {
      const fb = part(id);
      const L = fb.length;
      expect(L).toBe(IW + 2 * T_S);                                                // both ends grew through the sides
      for (const [sid, run] of [['l', [0, T_S]], ['r', [L - T_S, L]]] as const) {
        const theirs = contactSolids(part(sid));
        const mine = contactSolids(fb).filter((q) => theirs.some((t) => touching(q, t)));
        expect(mine.length, `${id}-${sid}`).toBeGreaterThan(0);
        // A box running through the side's thickness — the joint's run on X — touches the side: a tail's inscribed box
        // (wholly in the run) or a finger's cell (the part's whole length, through the run). The wood behind the
        // baseline, which the side's pins also touch, stops at the run and does not count.
        const inRun = mine.filter((q) => q.min[0]! <= run[0] + 1e-9 && q.max[0]! >= run[1] - 1e-9);
        expect(inRun.length, `${id}-${sid}`).toBeGreaterThan(0);
      }
    }
  });
});

/** Spec §5's literal chest, EVEN (final review item 8; JF-SD10 built the raised one): the Front and Back on the floor, LIFT 0,
 *  the sides as tall as they are, so every corner is even (no `plainMin`, no finger `span`). */
describe('the EVEN chest (§5 as written): the Front and Back on the floor', () => {
  it.each(Object.keys(JOINTS) as (keyof typeof JOINTS)[])('%s: an even corner, every check passes, and the sides touch the floor only at the feet', (kind) => {
    const doc = planned(kind, true, 0);
    for (const id of ['f', 'b']) expect(part(id).position[1]).toBe(0);
    if (kind === 'dovetails') {
      for (const id of IDS) expect(dovetailsOf(part(id)).every((d) => d.plainMin === undefined && d.plainMax === undefined)).toBe(true);
      for (const id of IDS) expect(builtDovetails(part(id))).toHaveLength(2);
    } else {
      for (const id of IDS) expect(fingerSets(part(id)).map((f) => f.span)).toEqual([undefined, undefined]);
    }
    expect(checkDesign(flatDocument(doc), NO_LIMITS)).toEqual([]);
    for (const id of ['l', 'r']) {
      const b = part(id);
      const [za, zb] = archSpan(b);
      const floor = contactSolids(b).filter((q) => q.min[1]! <= 1e-9);
      for (const q of floor) expect(Math.min(q.max[2]!, zb) - Math.max(q.min[2]!, za), `${id} [${q.min[2]}, ${q.max[2]}]`).toBeLessThanOrEqual(1e-9);
      expect(floor.some((q) => q.max[2]! <= za + 1e-9)).toBe(true);
      expect(floor.some((q) => q.min[2]! >= zb - 1e-9)).toBe(true);
    }
  });
});

// ---- Weight -------------------------------------------------------------------------------------------------------

describe('weight of a dovetailed arched side (inv 63)', () => {
  it('= its intersection volume (vol(joint) + vol(feature) − vol(plain)) × the material\'s density', () => {
    const c = featuredCases()[3]!;
    expect(c.name).toMatch(/^4: tails at both ends \+ ARCH/);
    expectIntersection(c);
    const flat = flatDocument(docOf([c.both]));
    const density = catalogOf(flat).get(c.both.material)!.density!;
    expect(density).toBeGreaterThan(0);
    const expected = ((vol(c.joint) + vol(c.feature) - vol(c.plain)) / 1728) * density;
    const w = weightOf(flat);
    expect(w.unweighed).toEqual([]);
    expect(Math.abs(w.pounds - expected) / expected).toBeLessThanOrEqual(1e-9);
    // Premise: both the joint and the arch take wood the plain part's weight would count.
    expect(expected).toBeLessThan(weightOf(flatDocument(docOf([c.plain]))).pounds - 1e-6);
  });
});

// ---- Section caps -------------------------------------------------------------------------------------------------

type P2 = [number, number];
/** A cap's pieces in the plane's two other world axes. */
const planar = (pieces: readonly (readonly number[])[][], k: number): P2[][] => {
  const [a, b] = [0, 1, 2].filter((i) => i !== k) as [number, number];
  return pieces.map((poly) => poly.map((p) => [p[a]!, p[b]!] as P2));
};
const shoelace = (poly: readonly P2[]) => Math.abs(poly.reduce((t, p, i) => {
  const q = poly[(i + 1) % poly.length]!;
  return t + p[0] * q[1] - q[0] * p[1];
}, 0)) / 2;
const capArea = (pieces: P2[][]) => pieces.reduce((t, p) => t + shoelace(p), 0);
/** Signed distance-like test against one convex piece (either winding): < 0 strictly inside, > 0 outside, ~0 on an edge. */
function outsideBy(poly: readonly P2[], p: P2): number {
  const sign = poly.reduce((t, a, i) => { const b = poly[(i + 1) % poly.length]!; return t + a[0] * b[1] - b[0] * a[1]; }, 0) > 0 ? 1 : -1;
  let m = -Infinity;
  for (let i = 0; i < poly.length; i += 1) {
    const a = poly[i]!, b = poly[(i + 1) % poly.length]!;
    const len = Math.hypot(b[0] - a[0], b[1] - a[1]);
    if (len === 0) continue;
    // Left of a→b is inside for a counter-clockwise piece.
    const cross = ((b[0] - a[0]) * (p[1] - a[1]) - (b[1] - a[1]) * (p[0] - a[0])) / len;
    m = Math.max(m, -sign * cross);
  }
  return m;
}

describe('section caps of the lipped thumbnail front, cut through the joint (inv 51)', () => {
  // Case 2: lipped pins at length max (depth 1/2, lip 3/8, Ends and top), a 3/8 × 3/16 thumbnail loop on the show face.
  const c = featuredCases()[1]!;
  const d = c.both.dovetails![0]!;
  const L = c.both.length;
  const atLocal = { 'the joint\'s run (between baseline and shoulder)': L - d.lip! - d.depth / 2, 'the lip (the end rabbet)': L - d.lip! / 2 };

  it.each(Object.entries(atLocal))('a cut square to the run in %s: the caps are the joint-only caps ∩ the profile-only caps', (_n, u) => {
    expect(builtDovetails(c.both)).toHaveLength(1);
    // The plane on the run's world axis, read through `toWorld` (the front is on edge at turn 0: length on X).
    const w0 = toWorld(c.both, { length: 0, width: 0, thickness: 0 });
    const w1 = toWorld(c.both, { length: 1, width: 0, thickness: 0 });
    const k = [0, 1, 2].find((i) => w1[i] !== w0[i])!;
    expect(k).toBe(0);
    const section: Section = { axis: 'side', at: toWorld(c.both, { length: u, width: 0, thickness: 0 })[k]!, flip: false };
    const [P, J, F, B] = [c.plain, c.joint, c.feature, c.both].map((b) => planar(sectionCaps(b, section)!.pieces, k));
    const [aP, aJ, aF, aB] = [P, J, F, B].map((x) => capArea(x!)) as [number, number, number, number];
    // Premise: both the joint's waste and the profile's are in this plane.
    expect(aJ).toBeLessThan(aP - 1e-6);
    expect(aF).toBeLessThan(aP - 1e-6);
    // Area: an admitted pairing's wastes are disjoint, so |J ∩ F| = |J| + |F| − |plain|.
    expect(Math.abs(aB - (aJ + aF - aP))).toBeLessThanOrEqual(1e-9);
    // Pointwise: inside(both) === inside(joint) && inside(feature) on a 61 × 61 grid over the plain cap's bounds, skipping
    // points within 1e-6 of any piece's edge; the grid must see each waste.
    const xs = P!.flat().map((p) => p[0]), ys = P!.flat().map((p) => p[1]);
    const [x0, x1, y0, y1] = [Math.min(...xs), Math.max(...xs), Math.min(...ys), Math.max(...ys)];
    const inside = (pieces: P2[][], p: P2) => pieces.some((poly) => outsideBy(poly, p) < 0);
    const near = (p: P2) => [P, J, F, B].some((pieces) => pieces!.some((poly) => Math.abs(outsideBy(poly, p)) <= 1e-6));
    const n = 61;
    const bad: string[] = [];
    let seenJ = 0, seenF = 0;
    for (let i = 0; i < n; i += 1) {
      for (let j = 0; j < n; j += 1) {
        const p: P2 = [x0 + ((i + 0.5) / n) * (x1 - x0), y0 + ((j + 0.5) / n) * (y1 - y0)];
        if (near(p)) continue;
        const inP = inside(P!, p), inJ = inside(J!, p), inF = inside(F!, p), inB = inside(B!, p);
        if (inP && !inJ) seenJ += 1;
        if (inP && !inF) seenF += 1;
        if (inB !== (inJ && inF)) bad.push(`(${p.join(', ')})`);
      }
    }
    expect(seenJ).toBeGreaterThan(0);
    expect(seenF).toBeGreaterThan(0);
    expect(bad).toEqual([]);
  });
});

// ---- The cut list -------------------------------------------------------------------------------------------------

describe('the cut list: a carcase side dovetailed at its top end, banded on its bottom end\'s edge only', () => {
  /** `designCheck.dovetails.test.ts`' carcass (copied): two upright sides under a flat top, OFF the floor; the left side
   *  edged with solid maple on its bottom end (the end facing world −Y), then dovetailed through the store. */
  const carcass = () => {
    const side = (id: string, name: string, x: number) => createBoard({
      id, name, posture: 'upright', rotation: 90, length: 30, width: 11, thickness: 0.75, position: [x, 0, 0],
    });
    const top = createBoard({ id: 't', name: 'Top', posture: 'flat', rotation: 0, length: 24, width: 11, thickness: 0.75, position: [0, 29.25, 0] });
    const l = side('l', 'Side left', 0);
    const edged: Board = { ...l, bands: [{ side: { across: 'length', from: endFacing(l, 1, -1) }, type: SOLID.id }] };
    return docOf([edged, side('r', 'Side right', 23.25), top], { bandTypes: [SOLID] });
  };

  it('the row prints the dovetail line and the band line; the strip is the edge\'s, as on the plain side', () => {
    setup(carcass());
    expect(s().dovetailCorners(['l', 'r', 't'], 8, null, false, 'through', null, null, 'ends')).toBeNull();
    const l = part('l');
    const top = endFacing(l, 1, 1);
    expect(dovetailsOf(l).map((d) => [d.dim, d.end])).toEqual([['length', top]]);
    expect(l.bands).toHaveLength(1);
    expect(l.bands[0]!.side).toEqual({ across: 'length', from: endFacing(l, 1, -1) });
    const units = s().doc.units;
    const row = buildCutList(flatDocument(s().doc)).groups.flatMap((g) => g.rows).find((r) => r.names.includes('Side left'))!;
    const band = bandLine(l, [SOLID], units);
    expect(band).not.toBeNull();
    expect(row.setup).toContain(dovetailLine(l, dovetailsOf(l)[0]!, units));
    expect(row.setup).toContain(band);
    const { dovetails: _d, ...plain } = l;
    void _d;
    const [mine] = strips(l, [SOLID]);
    const [twin] = strips(plain as Board, [SOLID]);
    expect(strips(l, [SOLID])).toHaveLength(1);
    expect(mine!.finished).toBe(11);                                                // the end's edge: the side's width
    expect([mine!.finished, mine!.length, mine!.width, mine!.thickness]).toEqual([twin!.finished, twin!.length, twin!.width, twin!.thickness]);
  });
});

// ---- A kept overlap: the drawing and the row (the Task 6 ruling) --------------------------------------------------

/** Kept-overlap case A (`jointOverlap.test.ts`' first case, rebuilt here): a 30" side, tails 3/4" deep at length max, ARCH
 *  clear of them, shortened to 27 1/2" by a Properties resize, which brings a sliver of the arch into the joint's zone. */
function keptOverlapA(): Board {
  const tails = { id: 'd1', dim: 'length' as const, end: 'max' as const, role: 'tails' as const, count: 3, slope: 8, pin: 0.25, depth: 0.75 };
  setup(docOf([{ ...createBoard({ id: 'l', name: 'Side', length: 30, width: 5, thickness: 0.75, curves: [ARCH] }), dovetails: [tails] }]));
  expect(s().updateBoard('l', { length: 27.5 })).toBeUndefined();
  const b = part('l');
  expect(builtDovetails(b)).toHaveLength(1);
  return b;
}

type W2 = [P2, P2];
const proj = (v: View, p: readonly number[]): P2 => [p[0]! * v.right[0] + p[1]! * v.right[1] + p[2]! * v.right[2], p[0]! * v.up[0] + p[1]! * v.up[1] + p[2]! * v.up[2]];
const toSeg = (p: P2, a: P2, b: P2) => {
  const ab = [b[0] - a[0], b[1] - a[1]], ap = [p[0] - a[0], p[1] - a[1]];
  const L2 = ab[0]! ** 2 + ab[1]! ** 2;
  const t = L2 === 0 ? 0 : Math.max(0, Math.min(1, (ab[0]! * ap[0]! + ab[1]! * ap[1]!) / L2));
  return Math.hypot(a[0] + t * ab[0]! - p[0], a[1] + t * ab[1]! - p[1]);
};
/** The part's drawn edges in `view`: every `boardEdges` segment, each fine-path piece `curveDrawEdges` draws on an arc's
 *  model chord, and each curved face's silhouette, projected. */
function edgeLines(b: Board, view: View): W2[] {
  const W = (p: readonly number[]) => toWorld(b, { length: p[0]!, width: p[1]!, thickness: p[2]! });
  const out: W2[] = boardEdges(b).map(([p, q]) => [proj(view, W([p.length, p.width, p.thickness])), proj(view, W([q.length, q.width, q.thickness]))]);
  for (const e of curveDrawEdges(b)) {
    if (!e.path) continue;
    for (let i = 0; i + 1 < e.path.pts.length; i += 1) out.push([proj(view, W(e.path.pts[i]!)), proj(view, W(e.path.pts[i + 1]!))]);
  }
  for (const sl of silhouetteLines(b, view.toward)) out.push([proj(view, sl.A), proj(view, sl.E)]);
  return out;
}
/** Drawn segments of `b` lying on none of its edges (both ends within 1e-6 of ONE projected edge). */
const offEdges = (segs: readonly Seg2[], lines: readonly W2[]) =>
  segs.filter((sg) => !lines.some(([a, c]) => toSeg(sg.a, a, c) <= 1e-6 && toSeg(sg.b, a, c) <= 1e-6));

describe('the readers on kept-overlap case A: drawView and the cut list (spec §4.2)', () => {
  it.each([['Front', FRONT], ['Side', SIDE], ['Plan', TOP]] as const)('drawView (%s): no throw; every drawn segment of the part lies on its edges', (_n, view) => {
    const b = keptOverlapA();
    const d = drawView([b], view);
    const segs = [...d.visible, ...d.hidden].filter((sg) => sg.part === b.id);
    expect(segs.length).toBeGreaterThan(0);
    const lines = edgeLines(b, view);
    expect(offEdges(segs, lines)).toEqual([]);
    // Not vacuous: the check sees a stray segment, and the drawing has lines in the joint's run.
    expect(offEdges([{ a: [1000, 1000], b: [1001, 1000], part: b.id }], lines)).toHaveLength(1);
    const run = [b.length - 0.75, b.length].map((u) => proj(view, toWorld(b, { length: u, width: 0, thickness: 0 }))[0]).sort((a, q) => a - q);
    if (view !== SIDE) expect(segs.some((sg) => [sg.a, sg.b].every((p) => p[0] >= run[0]! - 1e-9 && p[0] <= run[1]! + 1e-9))).toBe(true);
  });

  it('the cut list row prints the curve\'s line and the dovetail line (the view curves never print as curves)', () => {
    const b = keptOverlapA();
    const units = s().doc.units;
    const row = buildCutList(flatDocument(s().doc)).groups.flatMap((g) => g.rows).find((r) => r.names.includes('Side'))!;
    const curves = curveLines(b, units);
    expect(curves).toHaveLength(1);
    expect(row.setup).toContain(curves[0]);
    expect(row.setup).toContain(dovetailLine(b, dovetailsOf(b)[0]!, units));
    expect(row.setup).toHaveLength(2);
  });
});

/** The box-joint twin of case A (`jointOverlap.test.ts`' case E): case 6 (five hand-cut fingers at length max, ARCH) shortened
 *  to 27 1/2" by a Properties resize, which brings the arch's sliver into the finger zone (the notch at width [0, 1]). */
function keptOverlapBox(): Board {
  setup(docOf([{ ...featuredCases()[5]!.both, id: 'a', name: 'Apron' }]));
  expect(s().updateBoard('a', { length: 27.5 })).toBeUndefined();
  const b = part('a');
  expect(fingerSets(b)).toHaveLength(1);
  return b;
}

describe('the readers on the box-joint kept overlap: drawView and the cut list (final review item 3)', () => {
  it.each([['Front', FRONT], ['Side', SIDE], ['Plan', TOP]] as const)('drawView (%s): no throw; every drawn segment of the part lies on its edges', (_n, view) => {
    const b = keptOverlapBox();
    const d = drawView([b], view);
    const segs = [...d.visible, ...d.hidden].filter((sg) => sg.part === b.id);
    expect(segs.length).toBeGreaterThan(0);
    expect(offEdges(segs, edgeLines(b, view))).toEqual([]);
  });

  it('the cut list row prints the curve\'s line and the finger set\'s line', () => {
    const b = keptOverlapBox();
    const units = s().doc.units;
    const row = buildCutList(flatDocument(s().doc)).groups.flatMap((g) => g.rows).find((r) => r.names.includes('Apron'))!;
    const curves = curveLines(b, units);
    expect(curves).toHaveLength(1);
    expect(row.setup).toContain(curves[0]);
    expect(row.setup).toContain(fingerSetLine(fingerSets(b)[0]!, units));
  });
});

// ---- Refine (inv 56) ----------------------------------------------------------------------------------------------

const usage = { inputTokens: 10, outputTokens: 5, cacheReadTokens: 0, cacheWriteTokens: 0 };
/** A scripted model (`dovetailsRefine.test.ts`' pattern, copied): each step answered in turn, a design in the wire form. */
function fakeClient(steps: unknown[]) {
  const seen: unknown[][] = [];
  let i = 0;
  const client: LlmClient = {
    userTurn: (text) => ({ role: 'user', text }),
    estimateCostUsd: () => 0,
    complete: vi.fn(async (req: LlmRequest): Promise<LlmResult> => {
      seen.push([...req.messages]);
      const step = steps[Math.min(i, steps.length - 1)] as Partial<GeneratedDesign>;
      const turn = Object.freeze({ role: 'assistant', n: i++ });
      const json = step && Array.isArray(step.parts) && Array.isArray(step.assemblies) ? toWireDesign(step as GeneratedDesign) : step;
      return { json, assistantTurn: turn, usage };
    }),
  };
  return { client, seen };
}
const RS = { instruction: 'change it', width: null, depth: null, height: null, detail: 'moderate' as const };
const plainEcho = (d: SloydDocument) => {
  const p = plainForRefine(d); if ('refused' in p) throw new Error(p.refused.message);
  const r = documentToDesign(p.plain, REFINE_MAX); if ('refused' in r) throw new Error(r.refused.message);
  return r.design;
};
const bp = (name: string, at: [number, number, number], size: [number, number, number]) =>
  ({ name, role: '', miters: [], bevels: [], chamfers: [], holes: [], bands: [], tapers: [], material: 'pine', at: { x: at[0], y: at[1], z: at[2] }, size: { x: size[0], y: size[1], z: size[2] } });

describe('Refine keeps the lipped, profiled front exactly (inv 56)', () => {
  /** `cornerPlanFeatured.test.ts`' drawer (copied, butt, unturned): the Front with a 3/8 × 3/16 thumbnail loop on its show
   *  face (thickness max), lipped through the store (Ends and top); a plain shelf beside it for the model. */
  const project = () => {
    const iw = 12, h = 6;
    const fb = (id: string, name: string, z: number, extra: Partial<Board> = {}) => createBoard({
      id, name, posture: 'on-edge', rotation: 0, length: iw, width: h, thickness: T_FB, position: [T_S, 0, z], ...extra,
    });
    const sd = (id: string, name: string, x: number) => createBoard({
      id, name, posture: 'on-edge', rotation: 90, length: ID + 2 * T_FB, width: h, thickness: T_S, position: [x, 0, 0],
    });
    const thumb = { ...loop('p1', 0.375, 'thumbnail', 'max'), depth: 3 / 16 };
    setup(docOf([fb('f', 'Front', 0, { profiles: [thumb] }), fb('b', 'Back', ID + T_FB), sd('l', 'Side left', 0), sd('r', 'Side right', iw + T_S)]));
    expect(s().dovetailCorners(IDS, 8, null, false, 'lipped', null, null, 'ends-top')).toBeNull();
    const shelf = createBoard({ id: 'sh', name: 'Shelf', length: 20, width: 10, thickness: 0.75, posture: 'flat', position: [40, 0, 0] });
    const doc = migrateDocument({ ...s().doc, boards: [...s().doc.boards, shelf] });
    const front = doc.boards.find((b) => b.name === 'Front') as Board;
    expect(front).toEqual(s().doc.boards.find((b) => b.name === 'Front'));          // the loader changes nothing
    expect(dovetailsOf(front).every((d) => d.lip !== undefined && d.lipEdges !== undefined)).toBe(true);
    expect(front.profiles).toEqual([thumb]);
    return doc;
  };
  const DRAWER = ['Front', 'Back', 'Side left', 'Side right'];

  it('the front is kept exactly, the model sees it as fixed, and a reused name is dropped', async () => {
    const doc = project();
    const front = doc.boards.find((b) => b.name === 'Front') as Board;
    expect(keepsExactly(front)).toBe(true);
    expect(keptParts(doc).names).toEqual(DRAWER);
    const echo = plainEcho(doc);
    expect(echo.parts.map((q) => q.name)).toEqual(['Shelf']);
    const { client, seen } = fakeClient([{ ...echo, parts: [...echo.parts, bp('Front', [0, 0, 0], [12, 6, 0.75])] }]);
    const out = await runRefine(client, doc, RS, new AbortController().signal, () => {});
    if ('refused' in out) throw new Error(out.refused.message);
    const after = out.doc.boards.filter((b) => b.name === 'Front');
    expect(after).toHaveLength(1);
    expect(JSON.stringify(after[0])).toBe(JSON.stringify(front));                    // byte for byte: dovetails and profiles
    for (const n of DRAWER) expect(out.doc.boards.filter((b) => b.name === n), n).toEqual(doc.boards.filter((b) => b.name === n));
    expect(out.leaning).toEqual({ kept: DRAWER, why: DRAWER.map(() => 'dovetails'), replaced: ['Front'] });
    const sent = JSON.stringify(seen[0]);
    expect(sent).toContain('\\"Front\\" has dovetails and is kept as is:');
  });
});
