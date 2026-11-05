import { describe, expect, it } from 'vitest';
import { createBoard, createDocument, migrateDocument } from './document';
import type { Board, CutFrom, Definition, HoleRow, SloydDocument } from './types';
import { chamferCut, miterCut } from './angleCuts';
import { endFacing } from './geometry';
import { BOX, boxParts, FRAME, frameParts, rabbetedFrameParts, rail, stile } from './splineFixtures';
import { caseMiterPart, frameMiterPart, squareToMiterRow } from './dowelledMiterFixtures';
import { flatDocument, worldParts } from './tree';
import { entryWoodDepth, holeFaults } from './holeFaults';
import { slotFace } from './miterSlots';
import { dowelJoints } from './dowelJoints';
import { checkDesign } from './designCheck';
import { applyDowels, dowelPlan, dowelRowAt, hasEnteringBore, type DowelFields, type DowelPlan } from './dowelledMiters';
import { applySplines, splinePlan, type SplineFields } from './splines';
import { applyKeys, keyPlan, type KeyFields } from './keyedMiters';
import {
  DOWEL_COUNT, DOWEL_NO_CORNER, DOWEL_SIZE_POSITIVE, dowelAlready, dowelAlreadyKeyed, dowelAlreadySplined, dowelFault, dowelTooThin,
  dowelLinkedDisagree, dowelLinkSplit, dowelOutsideDefinition,
} from './dowelText';
import { splineAlreadyDowelled } from './splineText';
import { keyAlreadyDowelled } from './keyText';
import { useStore } from '../store/store';

// Dowelled miters spec §7.4, §9 (Task 6): the plan, the stored rows, the joint asserted and the cross-refusals.

const docOf = (boards: Board[], over: Partial<SloydDocument> = {}): SloydDocument => ({ ...createDocument('Frame'), boards, ...over });
const AUTO: DowelFields = { count: null, diameter: null, depth: null };
const METRIC = { units: { display: 'metric-mm', precision: 16 } } as const;
const SPLINE: SplineFields = { count: 1, kerf: null, depth: null, stops: [null, null], through: false, material: null };
const KEYS: KeyFields = { count: null, kerf: null, depth: null, material: null };

function planOf(doc: SloydDocument, ids: readonly string[], f: DowelFields = AUTO): DowelPlan {
  const p = dowelPlan(doc, ids, f);
  if (typeof p === 'string') throw new Error(p);
  return p;
}
const allIds = (doc: SloydDocument) => worldParts(doc).map((b) => b.id);
/** A frame of `w`-wide 3/4" stock, 12 × 12 outside (splineFixtures' members, every one `w` wide). */
const frame = (w: number): Board[] =>
  [stile('L', 'Left', 0, -1, { width: w }), stile('R', 'Right', 12 - w, 1, { width: w }), rail('T', 'Top', true, { width: w }), rail('B', 'Bottom', false, { width: w })];
/** Boards moved by (dx, 0, dz), ids and names tagged. */
const moved = (bs: Board[], dx: number, dz: number, tag: string): Board[] =>
  bs.map((b) => ({ ...b, id: b.id + tag, name: b.name + tag, position: [b.position[0] + dx, b.position[1], b.position[2] + dz] as [number, number, number] }));

/** The plan written, its joints: every corner a dowel joint of `perCorner` pairs, every planned row fault-free and in the
 *  stored form spec §7.2 names. */
function joined(doc: SloydDocument, p: DowelPlan, corners: number) {
  const after = applyDowels(doc, p);
  const flat = flatDocument(after);
  const joints = dowelJoints(flat);
  expect(joints).toHaveLength(corners);
  for (const j of joints) expect(j.pairs).toHaveLength(p.perCorner!);
  for (const b of flat.boards) {
    for (const r of b.holes) {
      expect([r.face, r.along, r.count, r.pitch]).toEqual(['length', 'width', 1, 0]);
      expect(r.station).toBeGreaterThanOrEqual(0);
      expect(r.inset).toBeGreaterThanOrEqual(0);
      expect(holeFaults(b, r, { camPairs: false })).toEqual([]);
      expect(Math.abs(entryWoodDepth(b, r)! - p.depth!)).toBeLessThanOrEqual(1e-12);
    }
  }
  return after;
}

describe('dowelRowAt (spec §7.2, ruling R1): against the tests\' own squareToMiterRow', () => {
  it('frame and case miters at 45°, 30° and 22.5°, both ends, both long sides, mouths on, inside and past the end face', () => {
    let n = 0;
    for (const ratio of [1, Math.tan(Math.PI / 6), Math.tan(Math.PI / 8)]) for (const end of ['min', 'max'] as CutFrom[]) {
      for (const longSide of ['min', 'max'] as CutFrom[]) {
        const parts = [frameMiterPart({ width: 2.5, thickness: 0.75, ratio, end, longSide }), caseMiterPart({ width: 4, thickness: 0.75, ratio, end, longSide })];
        for (const b of parts) {
          const f = slotFace(b, end)!;
          for (const u of [0.3, f.U / 2, f.U - 0.3]) for (const v of [0.2, f.V / 2, f.V - 0.2]) {
            const want = squareToMiterRow(b, end, { u, v }, 0.25, 0.5);
            const p = [0, 1, 2].map((i) => f.o[i]! + u * f.u[i]! + v * f.v[i]!);
            const got = dowelRowAt(b, end, p, 0.25, 0.5, null);
            const { id: _i, ...rest } = got;
            const { id: _j, ...oracle } = want;
            for (const k of ['face', 'from', 'along', 'alongFrom', 'acrossFrom', 'count', 'pitch', 'diameter'] as const) expect(rest[k]).toBe(oracle[k]);
            expect('tiltAlong' in rest).toBe('tiltAlong' in oracle);
            expect('tiltAcross' in rest).toBe('tiltAcross' in oracle);
            for (const k of ['station', 'inset', 'depth', 'tiltAlong', 'tiltAcross'] as const) {
              expect(Math.abs(((rest[k] as number) ?? 0) - ((oracle[k] as number) ?? 0)), k).toBeLessThanOrEqual(1e-12);
            }
            expect(Math.abs(entryWoodDepth({ ...b, holes: [got] }, got)! - 0.5)).toBeLessThanOrEqual(1e-12);
            n += 1;
          }
        }
      }
    }
    expect(n).toBe(3 * 2 * 2 * 2 * 9);
  });

  it('a dowel centred on a 45° frame miter: its mouth exactly on the end face\'s edge (spec §3.2), stored as a plain number ≥ 0', () => {
    // Long point at width max, from the min end: the face runs from (0, 2.5) to (2.5, 0) in (length, width), so its centre is
    // (1.25, 1.25); the bit (1, 1)/√2 traced back 1.25 along length lands at width 0, the end face's width min edge: 0 from min.
    // Long point at width min: the centre traces back to width 2.5, the max edge: 2.5 from min (never a −0 from max).
    for (const [longSide, station] of [['max', 0], ['min', 2.5]] as const) {
      const b = frameMiterPart({ width: 2.5, thickness: 0.75, ratio: 1, end: 'min', longSide });
      const f = slotFace(b, 'min')!;
      const r = dowelRowAt(b, 'min', [0, 1, 2].map((i) => f.o[i]! + (f.U / 2) * f.u[i]! + 0.375 * f.v[i]!), 0.25, 0.5, null);
      expect([r.alongFrom, r.station]).toEqual(['min', station]);
      expect(Object.is(r.station, -0)).toBe(false);
    }
  });
});

describe('dowelPlan (spec §7.4): plans and joins', () => {
  it('the 2 1/2" frame (even), the 1 1/2" frame (packed), the 3/4" box and the metric 19 mm box: 4 joints of 2 pairs, the stored form', () => {
    for (const [doc, ids] of [
      [docOf(frame(2.5)), FRAME], [docOf(frameParts()), FRAME], [docOf(boxParts(0.75)), BOX], [docOf(boxParts(19 / 25.4), METRIC), BOX],
    ] as const) {
      const p = planOf(doc, ids);
      expect([p.corners, p.perCorner]).toEqual([4, 2]);
      joined(doc, p, 4);
    }
    const p = planOf(docOf(frame(2.5)), FRAME);
    expect([p.d, p.depth]).toEqual([1 / 4, 9 / 16]);
    expect([planOf(docOf(frameParts()), FRAME).depth, planOf(docOf(boxParts(0.75)), BOX).depth]).toEqual([1, 7 / 16]);
  });

  it('the joint\'s pairs are exactly the planned ones: each row of a corner paired with its partner, none left over', () => {
    const doc = docOf(frame(2.5));
    const flat = flatDocument(applyDowels(doc, planOf(doc, FRAME)));
    const joints = dowelJoints(flat);
    const used = new Set(joints.flatMap((j) => j.pairs.flatMap((pr) => [pr.rowA, pr.rowB])));
    expect(used.size).toBe(flat.boards.reduce((n, b) => n + b.holes.length, 0));
  });

  it('typed values are used as typed: Count 3 at 1/4", 3/8" deep on the 2 1/2" frame', () => {
    const doc = docOf(frame(2.5));
    const p = planOf(doc, FRAME, { count: 3, diameter: 0.25, depth: 0.375 });
    expect([p.perCorner, p.d, p.depth]).toEqual([3, 0.25, 0.375]);
    joined(doc, p, 4);
  });

  it('corners whose Auto values differ give d and depth null (two boxes, 3/4" and 1 1/2" stock); equal ones give the number', () => {
    const doc = docOf([...boxParts(0.75), ...moved(boxParts(1.5), 40, 0, '2')]);
    const p = planOf(doc, allIds(doc));
    expect(p.corners).toBe(8);
    expect([p.d, p.depth]).toEqual([null, null]);
    expect(planOf(docOf(boxParts(0.75)), BOX).d).toBe(1 / 4);
  });

  it('Review Focus 2: a chamfered picture frame (a 1/8" chamfer down each member\'s sight edge at the front) plans and joins', () => {
    // The sight edge is each member's INSIDE edge (the short points' side); the front is world z = 3/4: the stiles' thickness
    // max face, the on-edge rails' thickness min face (splineFixtures' rabbetedFrameParts comment).
    const sight: Record<string, { from: CutFrom; alongFrom: CutFrom }> = {
      L: { from: 'max', alongFrom: 'max' }, R: { from: 'max', alongFrom: 'min' }, T: { from: 'min', alongFrom: 'min' }, B: { from: 'min', alongFrom: 'max' },
    };
    for (const w of [2.5, 1.5]) {
      const boards = frame(w).map((b) => ({ ...b, angleCuts: [...b.angleCuts,
        { id: 'c', ...chamferCut({ face: 'thickness', ...sight[b.id]!, along: 'width', legFace: 0.125, legAlong: 0.125 }, b) }] }));
      const doc = docOf(boards);
      joined(doc, planOf(doc, FRAME), 4);
    }
  });

  it('the four corners of a frame write equal rows: per part end, the same rows up to a mirror of the part (numbers to 1e-12)', () => {
    // A row in min-measured form (station and inset from min, slopes signed toward +width/+thickness), then the smaller of it
    // and its width- and thickness-mirrors: two mirror-image parts (the left and right stiles) store mirror-image rows.
    const norm = (b: Board, r: HoleRow) => {
      const w = r.alongFrom === 'min' ? [r.station, r.tiltAlong ?? 0] : [b.width - r.station, -(r.tiltAlong ?? 0)];
      const t = r.acrossFrom === 'min' ? [r.inset, r.tiltAcross ?? 0] : [b.thickness - r.inset, -(r.tiltAcross ?? 0)];
      const forms = [[w, t], [[b.width - w[0]!, -w[1]!], t], [w, [b.thickness - t[0]!, -t[1]!]], [[b.width - w[0]!, -w[1]!], [b.thickness - t[0]!, -t[1]!]]]
        .map(([x, y]) => [r.diameter, r.depth as number, ...x!, ...y!].map((v) => Math.round(v * 1e12) / 1e12).join(','));
      return forms.sort()[0]!;
    };
    for (const boards of [frame(2.5), frameParts(), boxParts(0.75)]) {
      const doc = docOf(boards);
      const p = planOf(doc, allIds(doc));
      const ends = [...p.parts.values()].flatMap((b) => (['min', 'max'] as const).map((end) =>
        b.holes.filter((r) => r.from === end).map((r) => norm(b, r)).sort().join(' | ')));
      expect(ends).toHaveLength(8);
      expect(new Set(ends).size).toBe(1);
    }
  });

  it('inv 40: two identical frames (and boxes), one moved by a non-dyadic offset, write BITWISE-equal rows (side b from its own face)', () => {
    for (const [boards, units] of [[frame(2.5), {}], [frameParts(), {}], [boxParts(0.75), {}], [boxParts(19 / 25.4), METRIC]] as const) {
      for (const dx of [37 / 25.4, 13.123, 100.7]) {
        const doc = docOf([...boards, ...moved(boards, dx, 0.3 * dx, '2')], units);
        const p = planOf(doc, allIds(doc));
        for (const b of boards) {
          const strip = (rs: HoleRow[]) => rs.map(({ id: _id, ...rest }) => rest);
          expect(strip(p.parts.get(b.id + '2')!.holes)).toEqual(strip(p.parts.get(b.id)!.holes));
        }
      }
    }
  });
});

describe('the stored rows survive a reload (Review Focus 1)', () => {
  const reload = (doc: SloydDocument) => migrateDocument(JSON.parse(JSON.stringify(doc)));
  const rowsOf = (doc: SloydDocument) => worldParts(doc).map((b) => b.holes);

  it('the 3/4" box (its min end\'s rows measured from the thickness max side) and the frames: every row kept, deep-equal', () => {
    for (const [doc, ids] of [[docOf(boxParts(0.75)), BOX], [docOf(frame(2.5)), FRAME], [docOf(frameParts()), FRAME]] as const) {
      const after = applyDowels(doc, planOf(doc, ids));
      const back = reload(after);
      expect(rowsOf(back)).toEqual(rowsOf(after));
      expect(rowsOf(back).flat()).toHaveLength(16);
    }
    // The min end of the box's Front stores its mouth past the end face's thickness min edge: measured from max (spec §3.2).
    const box = applyDowels(docOf(boxParts(0.75)), planOf(docOf(boxParts(0.75)), BOX));
    const front = worldParts(box).find((b) => b.id === 'f')!;
    expect(front.holes.filter((r) => r.from === 'min').every((r) => r.acrossFrom === 'max' && r.inset > 0.75)).toBe(true);
  });

  it('under a MIRRORED instance: reloaded rows deep-equal, and the stored rows equal the unmirrored plan\'s', () => {
    for (const boards of [boxParts(0.75), frame(2.5), frameParts()]) {
      const d: Definition = { id: 'd', boards, instances: [], hardware: [] };
      const placed = (mirrored: boolean) => docOf([], { definitions: [d],
        instances: [{ id: 'i', name: 'Piece', definition: 'd', position: [3.3, 0, 2.1], rotation: 0, ...(mirrored ? { mirrored: true as const } : {}) }] });
      const storedOf = (mirrored: boolean) => {
        const doc = placed(mirrored);
        const p = planOf(doc, allIds(doc));
        const after = joined(doc, p, 4);
        const back = reload(after);
        expect(rowsOf(back)).toEqual(rowsOf(after));
        return (after.definitions[0]!.boards as Board[]).map((b) => b.holes.map(({ id: _id, ...rest }) => rest));
      };
      const plain = storedOf(false);
      const mirrored = storedOf(true);
      expect(mirrored.flat()).toHaveLength(16);
      mirrored.forEach((rs, i) => rs.forEach((r, j) => {
        const t = plain[i]![j]!;
        for (const k of ['from', 'alongFrom', 'acrossFrom'] as const) expect(r[k]).toBe(t[k]);
        expect([r.tiltAlong === undefined, r.tiltAcross === undefined]).toEqual([t.tiltAlong === undefined, t.tiltAcross === undefined]);
        for (const k of ['station', 'inset', 'depth', 'tiltAlong', 'tiltAcross'] as const) {
          expect(Math.abs(((r[k] as number) ?? 0) - ((t[k] as number) ?? 0))).toBeLessThanOrEqual(1e-12);
        }
      }));
    }
  });
});

describe('links and copies (Review Focus 5)', () => {
  const s = () => useStore.getState();
  /** Four 2 1/2" frames 40" apart, their top rails linked (one Shape, four users). */
  function linkedFrames(stileThickness = [0.75, 0.75, 0.75, 0.75]): SloydDocument {
    const boards = [0, 1, 2, 3].flatMap((k) => moved([
      stile('L', 'Left', 0, -1, { width: 2.5, thickness: stileThickness[k] }), stile('R', 'Right', 9.5, 1, { width: 2.5, thickness: stileThickness[k] }),
      rail('T', 'Top', true, { width: 2.5 }), rail('B', 'Bottom', false, { width: 2.5 }),
    ], 40 * k, 0, `${k}`));
    useStore.setState({ doc: docOf(boards), selectedIds: [], past: [], future: [], explode: 0, gesturing: false, gestureSnapshotTaken: false });
    s().linkBoards(['T0', 'T1', 'T2', 'T3']);
    expect(s().doc.shapes).toHaveLength(1);
    return s().doc;
  }

  it('one Shape, four users: one row set on the Shape, every user dowelled and joined, the link not split', () => {
    const doc = linkedFrames();
    const p = planOf(doc, allIds(doc));
    const after = joined(doc, p, 16);
    expect(after.shapes).toHaveLength(1);
    expect(after.shapes[0]!.holes).toHaveLength(4);
    const users = worldParts(after).filter((b) => b.name.startsWith('Top'));
    expect(users).toHaveLength(4);
    expect(users.every((b) => b.shape === after.shapes[0]!.id && b.holes.length === 4)).toBe(true);
  });

  it('a Shape whose corners would plan different rows (one frame\'s stiles 1/2" thick: a thinner corner) is refused before any mutation', () => {
    const doc = linkedFrames([0.75, 0.5, 0.75, 0.75]);
    const before = structuredClone(doc);
    expect(dowelPlan(doc, allIds(doc), AUTO)).toBe(dowelLinkedDisagree(['Top0', 'Top1', 'Top2', 'Top3']));
    expect(doc).toEqual(before);
  });

  it('the link post-condition: three of the four frames selected would split the Shape, refused before any mutation', () => {
    const doc = linkedFrames();
    const before = structuredClone(doc);
    expect(dowelPlan(doc, allIds(doc).filter((id) => !id.endsWith('3')), AUTO)).toBe(dowelLinkSplit(['Top0', 'Top1', 'Top2', 'Top3']));
    expect(doc).toEqual(before);
  });

  it('one definition placed twice, once MIRRORED: one stored row set (the two placements agree to 1e-9 across the mirror), both joined', () => {
    for (const boards of [boxParts(0.75), frameParts()]) {
      const d: Definition = { id: 'd', boards, instances: [], hardware: [] };
      const doc = docOf([], { definitions: [d], instances: [
        { id: 'i', name: 'A', definition: 'd', position: [3.3, 0, 2.1], rotation: 0 },
        { id: 'j', name: 'B', definition: 'd', position: [40.7, 0, 2.1], rotation: 0, mirrored: true }] });
      const after = joined(doc, planOf(doc, allIds(doc)), 8);
      expect((after.definitions[0]!.boards as Board[]).flatMap((b) => b.holes)).toHaveLength(16);
    }
  });

  it('a corner across a definition\'s boundary is refused unless every copy\'s corner is dowelled', () => {
    const d: Definition = { id: 'd', boards: [rail('T', 'Top', true, { width: 2.5 })], instances: [], hardware: [] };
    const inst = (id: string, y: number) => ({ id, name: `Rail ${id}`, definition: 'd', position: [0, y, 0] as [number, number, number], rotation: 0 as const });
    const L = stile('L', 'Left', 0, -1, { width: 2.5 });
    const once = docOf([L], { definitions: [d], instances: [inst('i1', 0)] });
    joined(once, planOf(once, ['L', 'i1/T']), 1);
    const twice = docOf([L], { definitions: [d], instances: [inst('i1', 0), inst('i2', 40)] });
    const before = structuredClone(twice);
    const name = flatDocument(twice).boards.find((b) => b.id === 'i1/T')!.name;
    expect(dowelPlan(twice, ['L', 'i1/T'], AUTO)).toBe(dowelOutsideDefinition(name, 'Rail i1'));
    expect(twice).toEqual(before);
    const L2 = { ...L, id: 'L2', name: 'Left 2', position: [0, 40, 0] as [number, number, number] };
    const both = docOf([L, L2], { definitions: [d], instances: [inst('i1', 0), inst('i2', 40)] });
    joined(both, planOf(both, ['L', 'L2', 'i1/T', 'i2/T']), 2);
  });
});

describe('refusals before any mutation (spec §7.4), the document unchanged', () => {
  /** `dowelPlan` returns `sentence` and leaves `doc` deep-equal to a copy taken before. */
  function refuses(doc: SloydDocument, ids: readonly string[], f: DowelFields, sentence: string) {
    const before = structuredClone(doc);
    expect(dowelPlan(doc, ids, f)).toBe(sentence);
    expect(doc).toEqual(before);
  }

  it('the typed fields, BEFORE the finder: a bad Count on a selection with no corner says the Count', () => {
    refuses(docOf(frame(2.5)), ['L', 'R'], { ...AUTO, count: 1 }, DOWEL_COUNT);
    refuses(docOf(frame(2.5)), ['L', 'R'], { ...AUTO, diameter: 0 }, DOWEL_SIZE_POSITIVE);
    refuses(docOf(frame(2.5)), ['L', 'R'], AUTO, DOWEL_NO_CORNER);
  });

  it('an end already dowelled', () => {
    const doc0 = docOf(frame(2.5));
    const doc = applyDowels(doc0, planOf(doc0, ['L', 'T']));
    expect(hasEnteringBore(worldParts(doc).find((b) => b.id === 'L')!, 'max')).toBe(true);
    expect(hasEnteringBore(worldParts(doc).find((b) => b.id === 'L')!, 'min')).toBe(false);
    refuses(doc, FRAME, AUTO, dowelAlready('Left', 'max'));
    expect(dowelAlready('Left', 'max')).toBe('The miter at Left\'s length max end is already dowelled; remove its dowels first.');
    joined(doc, planOf(doc, ['L', 'B']), 2);
  });

  it('an end already splined', () => {
    const doc0 = docOf(frame(2.5));
    const sp = splinePlan(doc0, ['L', 'T'], SPLINE);
    if (typeof sp === 'string') throw new Error(sp);
    refuses(applySplines(doc0, sp), FRAME, AUTO, dowelAlreadySplined('Left', 'max'));
  });

  it('an end already keyed', () => {
    const doc0 = docOf(frame(2.5));
    const kp = keyPlan(doc0, ['L', 'T'], KEYS);
    if (typeof kp === 'string') throw new Error(kp);
    refuses(applyKeys(doc0, kp), FRAME, AUTO, dowelAlreadyKeyed('Left', 'max'));
  });

  it('a planned fault, named by kind, the first in canonical order (the min end first): the frame rabbeted 3/8" × 3/8" at its inside back edge, where the packed row runs', () => {
    refuses(docOf(rabbetedFrameParts()), FRAME, AUTO, dowelFault('Left', 'min', 'off-flat'));
  });

  it('a typed depth that adds a fault (3" on the 2 1/2" frame: the bore runs out of the stile)', () => {
    refuses(docOf(frame(2.5)), FRAME, { ...AUTO, depth: 3 }, dowelFault('Left', 'min', 'breaks-out'));
  });

  it('the fault and too-thin words (copy review fu 824 items A–C)', () => {
    expect(dowelFault('Left', 'min', 'off-flat')).toBe('The dowel bore in the miter at Left\'s length min end would run into another cut on the part — move or remove the cut first.');
    expect(dowelFault('Left', 'min', 'breaks-out')).toBe('The dowel bore in the miter at Left\'s length min end would break out of the part — try a smaller diameter or a shallower depth.');
    expect(dowelTooThin('Front', 'Side left', '1/2"')).toBe('The miter between Front and Side left is too thin for 1/2" dowels — try a smaller diameter or type a depth.');
  });
});

describe('the cross-refusals (spec §9: the C8 rule both ways)', () => {
  const dowelled = () => { const d = docOf(frame(2.5)); return applyDowels(d, planOf(d, ['L', 'T'])); };

  it('Spline the miters on a dowelled end refuses with its own words; the other corners still spline', () => {
    const doc = dowelled();
    const before = structuredClone(doc);
    expect(splinePlan(doc, FRAME, SPLINE)).toBe(splineAlreadyDowelled('Left', 'max'));
    expect(doc).toEqual(before);
    expect(typeof splinePlan(doc, ['L', 'B'], SPLINE)).not.toBe('string');
  });

  it('Key the miters on a dowelled end refuses with its own words; the other corners still key', () => {
    const doc = dowelled();
    const before = structuredClone(doc);
    expect(keyPlan(doc, FRAME, KEYS)).toBe(keyAlreadyDowelled('Left', 'max'));
    expect(doc).toEqual(before);
    expect(typeof keyPlan(doc, ['L', 'B'], KEYS)).not.toBe('string');
  });

  it('the three planners\' sentence is one sentence', () => {
    expect(splineAlreadyDowelled('Top', 'min')).toBe(dowelAlready('Top', 'min'));
    expect(keyAlreadyDowelled('Top', 'min')).toBe(dowelAlready('Top', 'min'));
  });
});

describe('the design checks (spec §6; taperChecks.test.ts\' upright frame)', () => {
  const lim = { width: null, depth: null, height: null, maxParts: 50 };
  const reports = (doc: SloydDocument) => checkDesign(flatDocument(doc), lim).map((v) => `${v.kind}:${v.parts.join(',')}`);
  // A frame in the X-Y plane, 3/4 thick in Z, 1.5 wide members, 12 x 12 outside, standing on the floor; no bottom rail.
  const stileOf = (name: string, x: number, outer: -1 | 1): Board => {
    const b = createBoard({ id: name[0]!, name, posture: 'upright', position: [x, 0, 0], length: 12, width: 1.5, thickness: 0.75 });
    return { ...b, angleCuts: [{ id: 'm', ...miterCut({ end: endFacing(b, 1, 1), across: 'width', longSide: endFacing(b, 0, outer), ratio: 1 }, b) }] };
  };
  const b = createBoard({ id: 'T', name: 'Top rail', posture: 'on-edge', position: [0, 10.5, 0], length: 12, width: 1.5, thickness: 0.75 });
  const topRail: Board = { ...b, angleCuts: ([-1, 1] as const).map((s, i) =>
    ({ id: `m${i}`, ...miterCut({ end: endFacing(b, 0, s), across: 'width', longSide: endFacing(b, 1, 1), ratio: 1 }, b) })) };

  it('undowelled the top rail is reported unsupported; dowelled (packed, Auto) the frame checks clean', () => {
    const doc = docOf([stileOf('Left', 0, -1), stileOf('Right', 10.5, 1), topRail]);
    expect(reports(doc)).toContain('unsupported:Top rail');
    const p = planOf(doc, allIds(doc));
    expect(p.corners).toBe(2);
    expect(reports(joined(doc, p, 2))).toEqual([]);
  });
});
