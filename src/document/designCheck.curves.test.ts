import { describe, expect, it } from 'vitest';
import { checkDesign, contactSolids, faceContacts, partMass, TOUCH } from './designCheck';
import type { DesignLimits } from './designCheck';
import { createBoard, createDocument, flatDocument } from './document';
import { boardExtents } from './geometry';
import { arcChords, archCurve, bowCurve, cornerCurve, curveFaults, CURVE_SEGMENTS_MAX, CURVE_TOLERANCE, localSegments } from './curves';
import { designToDocument, parseDesign } from './generated';
import { SHAKER_TABLE_JSON } from './shakerTableFixture';
import type { Board, FlatDocument } from './types';

const NO_LIMITS: DesignLimits = { width: null, depth: null, height: null, maxParts: 100 };

describe('a curve-free document (AI-curves spec §1 anti-goal: the checks change not at all)', () => {
  // Pinned on the code from before curves joined the checks (AI-curves plan Task 1, Step 0). The shaker table's legs are
  // tapered, so it runs the real-bodied paths (`realBodied`, `contactRegions`, `partMass` on bodies) as well as the box ones.
  const shaker = (): FlatDocument => flatDocument(designToDocument(parseDesign(SHAKER_TABLE_JSON)!, { centre: false }).doc);
  it('the shaker table checks byte for byte as before', () => {
    const doc = shaker();
    expect({
      violations: checkDesign(doc, NO_LIMITS),
      contacts: doc.boards.map((b) => contactSolids(b)),
      mass: doc.boards.map((b) => partMass(b)),
      faces: faceContacts(doc),
    }).toMatchSnapshot();
  });
});

// AI-curves spec §2.1, §2.2, B8. The fixture: an apron 30 × 5 × ¾ standing on edge (length on X, width on Y, thickness on
// Z) with its lower edge arched (waste: length 3 to 27, width 0 to 1.5; the crown at x = 15, y = 21.5 in the world), resting
// on two legs under its flat feet. Every bound below comes from these numbers, never from the code under test (inv 23).
const ARCH = archCurve({ through: 'thickness', along: 'length', side: 'min', from: 'min', start: 3, span: 24, rise: 1.5 });
const apron = (): Board => createBoard({ name: 'Apron', position: [0, 20, 0], length: 30, width: 5, thickness: 0.75,
  posture: 'on-edge', rotation: 0, curves: [{ id: 'c1', ...ARCH }] });
// A flat box: length on X, thickness on Y, width on Z.
const box = (name: string, at: [number, number, number], size: [number, number, number]): Board =>
  createBoard({ name, position: at, length: size[0], thickness: size[1], width: size[2], posture: 'flat', rotation: 0 });
const legs = () => [box('Leg L', [0, 0, 0], [1.5, 20, 0.75]), box('Leg R', [28.5, 0, 0], [1.5, 20, 0.75])];
const docOf = (...boards: Board[]): FlatDocument => ({ ...createDocument('T'), boards });
const kinds = (doc: FlatDocument) => checkDesign(doc, NO_LIMITS).map((v) => v.kind);
/** The span two world boxes share on every axis (positive: they interpenetrate there). */
const sharedSpans = (p: Board, q: Board) => {
  const ep = boardExtents(p);
  const eq = boardExtents(q);
  return [0, 1, 2].map((k) => Math.min(p.position[k]! + ep[k]!, q.position[k]! + eq[k]!) - Math.max(p.position[k]!, q.position[k]!));
};

describe('a curved part is read on its real bodies (AI-curves spec §2.1, §2.2)', () => {
  it('the fixture: the apron is 30 × 5 × ¾ in the world, its arch is fault-free, and it stands on its legs', () => {
    expect(boardExtents(apron())).toEqual([30, 5, 0.75]);
    expect(curveFaults(apron(), ARCH)).toEqual([]);
    expect(kinds(docOf(apron(), ...legs()))).toEqual([]);
  });

  it('a block inside the arch\'s air overlaps nothing', () => {
    // 2 × 1 × ¾, centred under the crown (x 14 to 16), its top 0.25 below it. The true arc over x 14..16 is no lower than
    // 21.5 − (48.75 − √(48.75² − 1)) ≈ 21.4897 (R = (12² + 1.5²) / 3 = 48.75), so the block is in air.
    const block = box('Block', [14, 20.25, 0], [2, 1, 0.75]);
    expect(sharedSpans(block, apron()).every((s) => s > TOUCH)).toBe(true);   // the boxes DO overlap
    expect(kinds(docOf(apron(), ...legs(), block))).toEqual(['unsupported']); // touching nothing, never `overlap`
  });

  it('the same block pushed into the arched wood still overlaps', () => {
    // Its top at 22: 0.5 above the crown, into wood.
    const block = box('Block', [14, 21, 0], [2, 1, 0.75]);
    const v = checkDesign(docOf(apron(), ...legs(), block), NO_LIMITS);
    expect(v.map((x) => x.kind)).toEqual(['overlap']);
    expect(v[0]!.parts.sort()).toEqual(['Apron', 'Block']);
  });

  it('a block resting on the crown is not held by the apron: it hangs', () => {
    // Z (¾) its thinnest side, so its top is not a broad face (inv 39 (c)). Its top sits where the arched wood really is
    // over its span: the arc falls from the crown (21.5 at x = 15) to its lowest over x 14..16 at the block's ends, and the
    // bodies' inscribed chords sit up to CURVE_TOLERANCE below the arc, so the top is that low and no lower. It then meets
    // the wood at its ends without passing into it, within TOUCH of the crown's plane (the contact box's underside).
    const R = (12 * 12 + 1.5 * 1.5) / (2 * 1.5);
    const atEnds = 21.5 - (R - Math.sqrt(R * R - 1));
    const top = atEnds - CURVE_TOLERANCE;
    expect(21.5 - top).toBeLessThan(TOUCH);
    const block = box('Block', [14, top - 1, 0], [2, 1, 0.75]);
    expect(sharedSpans(block, apron()).every((s) => s > TOUCH)).toBe(true);
    expect(kinds(docOf(apron(), ...legs(), block))).toEqual(['hangs']);
  });

  it('a block resting on the flat foot beside the arch is held', () => {
    // Under the left foot (x 1.5 to 3, inside [0, 3]), its broad top flush with the apron's underside (y = 20).
    const block = box('Block', [1.5, 19.75, 0], [1.5, 0.25, 0.75]);
    expect(kinds(docOf(apron(), ...legs(), block))).toEqual([]);
  });

  it('a block flush with the underside UNDER the arch is not held: the air there is no contact', () => {
    // The foot block's twin moved under the arch (x 12 to 18): its broad top is flush with the apron's BOX underside, where
    // the arch has left 1.5 of air. A post on the floor beside it (x 10 to 12, top at 19.9, clear of the apron) connects it
    // to the floor by its side, so it is grounded and the fault is `hangs`.
    const block = box('Block', [12, 19.75, 0], [6, 0.25, 0.75]);
    const post = box('Post', [10, 0, 0], [2, 19.9, 0.75]);
    expect(kinds(docOf(apron(), ...legs(), post))).toEqual([]);
    expect(kinds(docOf(apron(), ...legs(), post, block))).toEqual(['hangs']);
  });

  it('an arch along v, on u\'s far edge, keeps the wood beside it as a contact', () => {
    // A flat top 20 × ¾ × 12 at y 10 (length on X, width on Z), arched along its WIDTH on its x-max edge: waste x 19 to 20,
    // z 2 to 10. Four posts hold it clear of the arch (x 0..1 and 17..18). A thin block flush under it at x 19..20, z 0..1
    // sits under real wood beside the arch, so the top holds it by its broad face (inv 39 (c)).
    const top = createBoard({ name: 'Top', position: [0, 10, 0], length: 20, thickness: 0.75, width: 12, posture: 'flat', rotation: 0,
      curves: [{ id: 'c1', ...archCurve({ through: 'thickness', along: 'width', side: 'max', from: 'min', start: 2, span: 8, rise: 1 }) }] });
    const posts = [[0, 0], [0, 11], [17, 0], [17, 11]].map(([x, z], k) => box(`Post ${k}`, [x!, 0, z!], [1, 10, 1]));
    const block = box('Block', [19, 9.75, 0], [1, 0.25, 1]);
    expect(curveFaults(top, top.curves[0]!)).toEqual([]);
    expect(kinds(docOf(top, ...posts))).toEqual([]);
    expect(kinds(docOf(top, ...posts, block))).toEqual([]);
    // Its twin under the arch's air (z 5..6) touches nothing.
    expect(kinds(docOf(top, ...posts, box('Block', [19, 9.75, 5], [1, 0.25, 1])))).toEqual(['unsupported']);
  });

  describe('a top\'s rounded corner square is not a contact', () => {
    // A flat top 20 × ¾ × 12 at y 10 (length on X, width on Z), its (max, max) corner rounded r = 2 (stored from the far
    // ends: local x 18 to 20, z 10 to 12, the arc centred at (18, 10)). Its ONLY support is a post under that corner.
    const top = () => createBoard({ name: 'Top', position: [0, 10, 0], length: 20, thickness: 0.75, width: 12, posture: 'flat',
      rotation: 0, curves: [{ id: 'c1', ...cornerCurve({ through: 'thickness', uFrom: 'max', vFrom: 'max', radius: 2 }) }] });
    const heldBy = (post: Board) => {
      // The premise: the post's top is flush with the top's underside, inside the r × r square on X and Z.
      const s = sharedSpans(post, top());
      expect(s[1]).toBe(0);
      expect(s[0]! > TOUCH && s[2]! > TOUCH).toBe(true);
      // Without the curve the post does hold it (a part on a post: the tip check only).
      expect(kinds(docOf({ ...top(), curves: [] }, post)).includes('unsupported')).toBe(false);
      return checkDesign(docOf(top(), post), NO_LIMITS);
    };
    it('a 1 × 1 post inside the square does not hold the top', () => {
      // NB: the post's inner corner (19, 11) is √2 < 2 from the arc centre, so a sliver of it is under real wood: this pins
      // the bounding box's deliberate under-claim (§2.2), not only the air.
      const v = heldBy(box('Post', [19, 0, 11], [1, 10, 1]));
      expect(v.filter((x) => x.kind === 'unsupported').map((x) => x.parts)).toEqual([['Top']]);
    });
    it('a ½ × ½ post wholly in the corner\'s air does not hold the top', () => {
      // Its inner corner (19.5, 11.5) is √4.5 ≈ 2.12 > 2 from the arc centre: all air.
      const v = heldBy(box('Post', [19.5, 0, 11.5], [0.5, 10, 0.5]));
      expect(v.filter((x) => x.kind === 'unsupported').map((x) => x.parts)).toEqual([['Top']]);
    });
  });

  it('partMass of an arched apron weighs the wood the arch leaves', () => {
    const s = 24;
    const h = 1.5;
    const t = 0.75;
    const R = (s * s / 4 + h * h) / (2 * h);
    const segmentArea = R * R * Math.acos((R - h) / R) - (R - h) * Math.sqrt(2 * R * h - h * h);
    const exact = 30 * 5 * t - segmentArea * t;
    // The bodies cut the arc as n inscribed chords (curves spec §3.2), which keep the slivers between chord and arc: the
    // kept wood exceeds the exact by R²/2·(θ − n·sin(θ/n)) per unit thickness, θ the arc's central angle.
    const arc = localSegments(apron(), ARCH).find((x) => x.kind === 'arc')!;
    const n = arcChords(arc as Parameters<typeof arcChords>[0], CURVE_TOLERANCE, CURVE_SEGMENTS_MAX);
    const theta = 2 * Math.asin(s / 2 / R);
    const slack = R * R / 2 * (theta - n * Math.sin(theta / n)) * t;
    const { v } = partMass(apron());
    expect(v - exact).toBeGreaterThanOrEqual(-1e-9);
    expect(v - exact).toBeLessThanOrEqual(slack + 1e-9);
  });
});

describe('the floor test reads a curved part\'s flat wood (AI-curves spec B3)', () => {
  // A rail 30 × 5 × ¾ on edge (length on X, width on Y, thickness on Z), its lower edge on the floor. Nothing else holds it,
  // so whether it is grounded is the floor test alone.
  const rail = (curve: ReturnType<typeof archCurve>): Board => createBoard({ name: 'Rail', position: [0, 0, 0], length: 30,
    width: 5, thickness: 0.75, posture: 'on-edge', rotation: 0, curves: [{ id: 'c1', ...curve }] });
  const unsupported = (doc: FlatDocument) => checkDesign(doc, NO_LIMITS).filter((v) => v.kind === 'unsupported').map((v) => v.parts);

  it('a bowed bottom edge is not on the floor', () => {
    // The bow's waste runs the whole length, 0.5 deep at its ends: no flat wood is left at y 0.
    const r = rail(bowCurve({ through: 'thickness', along: 'length', side: 'min', span: 30, rise: 0.5 }));
    expect(curveFaults(r, r.curves[0]!)).toEqual([]);
    expect(unsupported(docOf(r))).toEqual([['Rail']]);
  });

  it('a plinth with a bracket-foot cut-out stands on its feet, and a part resting on its top is held', () => {
    // Arched from 3 to 27 on its lower edge: two 3in feet of flat wood on the floor.
    const r = rail(archCurve({ through: 'thickness', along: 'length', side: 'min', from: 'min', start: 3, span: 24, rise: 1.5 }));
    expect(curveFaults(r, r.curves[0]!)).toEqual([]);
    // A shelf 30 × ½ × ¾ on its top (y 5): Y its thinnest side, so it rests by its broad underside.
    const shelf = box('Shelf', [0, 5, 0], [30, 0.5, 0.75]);
    expect(kinds(docOf(r))).toEqual([]);
    expect(kinds(docOf(r, shelf))).toEqual([]);
  });

  it('a full-length arch\'s part is not on the floor', () => {
    const r = rail(archCurve({ through: 'thickness', along: 'length', side: 'min', from: 'min', start: 0, span: 30, rise: 1.5 }));
    expect(curveFaults(r, r.curves[0]!)).toEqual([]);
    expect(unsupported(docOf(r))).toEqual([['Rail']]);
  });

  it('a curve-free, tenon-free document builds no stands: the shaker table is both, and its pinned checks (above) match', () => {
    // The pin itself is the snapshot test above, recorded before curves joined the checks; this states its premise.
    const doc = flatDocument(designToDocument(parseDesign(SHAKER_TABLE_JSON)!, { centre: false }).doc);
    expect(doc.boards.every((b) => b.curves.length === 0 && (b.tenons ?? []).length === 0)).toBe(true);
  });
});
