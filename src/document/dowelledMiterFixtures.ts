// TEST-ONLY (never import it from a module). The dowelled miters round's fixtures (fu 680; spec
// 2026-11-04-sloyd-dowelled-miters-design.md §3): a mitered part of either corner kind and a dowel row square to the miter face,
// back-projected to the stock end (spec §3.2), written here independently of the planner's row builder (ruling R1: the tests
// compare the two). Also the cases of the square-bore identity snapshot (`cutEntrySquare.snapshot.json`, G4).
import type { AngleCut, Board, CutFrom, Dimension, HoleRow, SloydDocument } from './types';
import { createBoard } from './document';
import { chamferCut, miterCut } from './angleCuts';
import { slotFace } from './miterSlots';
import { apronPlan, type ApronOptions } from './aprons';
import { socketPlan } from './legSockets';
import { mapWorld } from './treeEdit';
import { worldParts } from './tree';
import { applyApronPlan, linkedTableDocument } from './apronTenonsFixture';
import { squareStoolDocument, stoolDocument } from './stoolFixture';
import { SQUARE_CASES } from './holesSquareCases';
import { holeInstances, tiltedHole } from './holes';
import { cutEntry, cutMouthT, holeInStock } from './holeFaults';

const LENGTH = 12;

/** A FRAME miter (across the width, a picture frame's corner) at `end`, its long point on the width `longSide` (min by default), `ratio`
 *  `miterCut`'s (1 = 45°). `chamferSight`: a 1/8" × 1/8" chamfer down the length on the SIGHT edge (the short points' side,
 *  width max by default) at the front face (thickness max), as a chamfered picture frame has. */
export function frameMiterPart(o: { width: number; thickness: number; ratio: number; end: CutFrom; chamferSight?: boolean; longSide?: CutFrom }): Board {
  const b = createBoard({ id: 'p', name: 'Rail', length: LENGTH, width: o.width, thickness: o.thickness, posture: 'on-edge' });
  const cuts: AngleCut[] = [{ id: 'm', ...miterCut({ end: o.end, across: 'width', longSide: o.longSide ?? 'min', ratio: o.ratio }, b) }];
  if (o.chamferSight) {
    cuts.push({ id: 'c', ...chamferCut({ face: 'thickness', from: 'max', along: 'width', alongFrom: o.longSide === 'max' ? 'min' : 'max', legFace: 0.125, legAlong: 0.125 }, b) });
  }
  return { ...b, angleCuts: cuts };
}

/** A CASE miter (across the thickness, a mitered box's corner) at `end`, its long point on the thickness `longSide` (min by
 *  default). */
export function caseMiterPart(o: { width: number; thickness: number; ratio: number; end: CutFrom; longSide?: CutFrom }): Board {
  const b = createBoard({ id: 'p', name: 'Side', length: LENGTH, width: o.width, thickness: o.thickness, posture: 'on-edge' });
  return { ...b, angleCuts: [{ id: 'm', ...miterCut({ end: o.end, across: 'thickness', longSide: o.longSide ?? 'min', ratio: o.ratio }, b) }] };
}

const IDX: Record<Dimension, number> = { length: 0, width: 1, thickness: 2 };

/**
 * A single dowel bored SQUARE to the miter face at `end`: the face point `p = o + u·at.u + v·at.v` (`slotFace`), the bit along
 * the face's inward normal n. The stored row (spec §3.2) is the axis projected back along −n onto the stock end's plane (through
 * the waste: air); the bit unnormalised, face component ±1 (`bit = n / |n_length|`), so the slopes are its lateral components,
 * signed by the flags. `alongFrom`/`acrossFrom` are `max` only when the projected coordinate is negative (so `station`, `inset`
 * ≥ 0: the loader drops a negative one), and a zero slope is ABSENT (absent = square). `depth` along the bit: the air run to the
 * face plus `woodDepth` into the wood.
 */
export function squareToMiterRow(b: Board, end: CutFrom, at: { u: number; v: number }, diameter: number, woodDepth: number): HoleRow {
  const f = slotFace(b, end);
  if (!f) throw new Error('squareToMiterRow: no usable miter at that end');
  const p = [0, 1, 2].map((i) => f.o[i]! + at.u * f.u[i]! + at.v * f.v[i]!);
  const plane = end === 'min' ? 0 : b.length;
  // n is unit (keptHalfSpace); the distance along n back from p to the end plane.
  const s = (p[0]! - plane) / f.n[0]!;
  const m = [0, 1, 2].map((i) => p[i]! - s * f.n[i]!);
  const bit = f.n.map((x) => x / Math.abs(f.n[0]!));
  const side = (d: 'width' | 'thickness') => {
    const x = m[IDX[d]]!;
    return x >= 0 ? { from: 'min' as const, at: x, sign: 1 } : { from: 'max' as const, at: b[d] - x, sign: -1 };
  };
  const w = side('width');
  const t = side('thickness');
  const tiltAlong = bit[IDX.width]! * w.sign;
  const tiltAcross = bit[IDX.thickness]! * t.sign;
  return {
    id: 'd', face: 'length', from: end, diameter, depth: s + woodDepth, along: 'width', alongFrom: w.from, station: w.at,
    count: 1, pitch: 0, acrossFrom: t.from, inset: t.at,
    ...(tiltAlong !== 0 ? { tiltAlong } : {}), ...(tiltAcross !== 0 ? { tiltAcross } : {}),
  };
}

/* ------------------------------------------------------------------------------------------------------------------------
 * The square-bore identity cases (G4): every holed part of the existing apron, leg-socket and angled-hole fixtures, and the
 * entering-bore boards of `holeCutEntry.test.ts` (copied here, never imported: a test file re-registers its suite). The
 * snapshot was recorded on the code BEFORE the tilted entry (Task 1).
 */

/** The aprons spec's dowel defaults (aprons.test.ts' `D`). */
const DOWELS: ApronOptions = { top: 16, width: 3, thickness: 0.75, dowels: 2, diameter: 3 / 8, legDepth: 5 / 16, apronDepth: 1 };

function withAprons(doc: SloydDocument, pairs: [string, string][]): SloydDocument {
  for (const [a, b] of pairs) {
    const w = worldParts(doc);
    const id = (n: string) => w.find((x) => x.name === n)!.id;
    const p = apronPlan(doc, [id(a), id(b)], DOWELS);
    if (typeof p === 'string') throw new Error(`identity fixture: ${p}`);
    doc = applyApronPlan(doc, p);
  }
  return doc;
}
const STOOL_PAIRS: [string, string][] = [['Front right', 'Front left'], ['Back left', 'Back right'], ['Front right', 'Back right'], ['Front left', 'Back left']];
const TABLE_PAIRS: [string, string][] = [['Front left', 'Front right'], ['Back left', 'Back right'], ['Front left', 'Back left'], ['Front right', 'Back right']];

function withSockets(doc: SloydDocument, tenonLegs: boolean): SloydDocument {
  const seat = worldParts(doc).find((b) => b.name === 'Seat')!;
  const p = socketPlan(doc, seat.id, 1, tenonLegs);
  if (typeof p === 'string') throw new Error(`identity fixture: ${p}`);
  return mapWorld(doc, (w) => w.map((b) => (b.id === seat.id ? { ...b, holes: p.holes } : b)));
}

const T12 = Math.tan((12 * Math.PI) / 180);
const MITER: AngleCut = { id: 'm', kind: 'miter', face: 'length', from: 'max', along: 'width', alongFrom: 'min', points: [[0, 0], [3, 3 * T12]] };
const COMPOUND: AngleCut = { ...MITER, across: { rise: 0.2, from: 'min' } };
const BEVEL: AngleCut = { id: 'v', kind: 'bevel', face: 'thickness', from: 'max', along: 'width', alongFrom: 'min', points: [[1.2, 0], [1.8, 0.5]] };
const endPart = (cuts: AngleCut[]): Board => createBoard({ id: 'p', length: 20, width: 3, thickness: 0.75, posture: 'on-edge', angleCuts: cuts });
const endBore = (over: Partial<HoleRow> = {}): HoleRow => ({
  id: 'h', face: 'length', from: 'max', diameter: 0.375, depth: 1, along: 'width', alongFrom: 'min',
  station: 1.5, count: 1, pitch: 0, acrossFrom: 'min', inset: 0.375, ...over,
});

/** Every case: a name and the parts whose holes it judges (each part's own `holes`). */
export function identityCases(): { name: string; parts: Board[] }[] {
  const RUN = 0.5 * T12 * 3; // the miter's depth at the centre station (1.5 of 3)
  const SPREAD = (0.375 / 2) * T12;
  const ends: [string, AngleCut[], HoleRow][] = [
    ['enters', [MITER], endBore({ depth: RUN + 1 })],
    ['compound enters', [COMPOUND], endBore({ inset: 0.3, depth: RUN + 1 })],
    ['short of the run', [MITER], endBore({ depth: RUN - 0.01 })],
    ['bottom straddles', [MITER], endBore({ depth: RUN + SPREAD / 2 })],
    ['bottom at the bound', [MITER], endBore({ depth: RUN + SPREAD })],
    ['mouth straddles', [MITER], endBore({ station: 0.1, depth: 1 })],
    ['other end', [MITER], endBore({ from: 'min', station: 2.8 })],
    ['other end deep', [MITER], endBore({ from: 'min', station: 2.8, depth: 19.9 })],
    ['tilted through the miter', [MITER], endBore({ depth: RUN + 1, tiltAlong: 0.1 })],
    ['tilted across, through the miter', [MITER], endBore({ depth: RUN + 1, tiltAcross: -0.2 })],
    ['tilted at the other end', [MITER], endBore({ from: 'min', depth: 1, tiltAlong: 0.3 })],
    ['miter and bevel', [MITER, BEVEL], endBore({ depth: RUN + 1 })],
    ['row of two', [MITER], endBore({ station: 1.25, count: 2, pitch: 0.5, depth: 1.5 })],
    ['through', [MITER], endBore({ depth: 'through' })],
    ['headed', [MITER], endBore({ depth: RUN + 1, head: 'counterbore', headDiameter: 0.5, headDepth: 0.1 })],
    ['broad-face tilt (holeTilt ROW)', [MITER], { id: 'h1', face: 'thickness', from: 'max', diameter: 0.25, depth: 0.5, along: 'length', alongFrom: 'min', station: 2, count: 1, pitch: 0, acrossFrom: 'min', inset: 1.5, tiltAlong: 0.4 }],
  ];
  return [
    { name: 'dowelled aprons, square stool', parts: worldParts(withAprons(squareStoolDocument(), STOOL_PAIRS)) },
    { name: 'dowelled aprons, plain table', parts: worldParts(withAprons(linkedTableDocument(), TABLE_PAIRS)) },
    { name: 'leg sockets, stool', parts: worldParts(withSockets(stoolDocument(), false)) },
    { name: 'leg sockets, square stool, tenoned legs', parts: worldParts(withSockets(squareStoolDocument(), true)) },
    ...SQUARE_CASES.map((c) => ({ name: `square: ${c.name}`, parts: [{ ...createBoard(c.board), holes: [c.row] }] })),
    ...ends.map(([name, cuts, row]) => ({ name: `end cut: ${name}`, parts: [{ ...endPart(cuts), holes: [row] }] })),
  ];
}

/** One line per hole of every identity case: `cutEntry`, `cutMouthT` and `holeInStock` (G4: `entryOf` feeds all three), as
 *  JSON that keeps a `-0` (`'-0'`; plain JSON writes it as `0`, so it could not show byte identity). */
export function identityRecord(): { key: string; tilted: boolean; value: string }[] {
  const out: { key: string; tilted: boolean; value: string }[] = [];
  const keep = (_k: string, v: unknown) => (typeof v === 'number' && Object.is(v, -0) ? '-0' : v);
  for (const c of identityCases()) {
    for (const b of c.parts) {
      for (const [i, r] of b.holes.entries()) {
        for (const h of holeInstances(b, r)) {
          const e = cutEntry(b, h);
          // the cut by its position on the part (its id is minted fresh per run); every other field as returned
          const entry = e ? { ...e, cut: `angleCuts[${b.angleCuts.findIndex((c) => c.id === e.cut)}]` } : null;
          const value = JSON.stringify({ entry, mouthT: cutMouthT(b, h), inStock: holeInStock(b, h) }, keep);
          out.push({ key: `${c.name} | ${b.name} | row ${i}#${h.index}`, tilted: tiltedHole(h), value });
        }
      }
    }
  }
  return out;
}
