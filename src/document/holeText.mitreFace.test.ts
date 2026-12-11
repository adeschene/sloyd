import { describe, expect, it } from 'vitest';
import { createBoard, createDocument } from './document';
import type { AngleCut, Board, Definition, HoleRow, SloydDocument } from './types';
import { toWorld } from './snapPoints';
import { worldBodies } from './drawing';
import { formatLength, IMPERIAL } from '../units/length';
import { boxParts, frameParts, rail, stile } from './splineFixtures';
import { caseMiterPart, frameMiterPart, identityCases, squareToMiterRow } from './dowelledMiterFixtures';
import { applyDowels, dowelPlan } from './dowelledMiters';
import { worldParts } from './tree';
import { mirrorFeatures } from './frames';
import { holeInstances, mirrorHoleRow, tiltedHole } from './holes';
import { mirrorAngleCut } from './angleCuts';
import { cutEntry } from './holeFaults';
import { slotFace } from './miterSlots';
import { holeLine } from './holeText';

// The user's ruling (2026-11-05, "On the miter face"): a TILTED bore entering through an end miter (a planned dowel) reads
// where it sits ON the miter face, as a doweling jig is set: from the miter's long point along its slope, and from a named
// stock side across the face. Every other hole line is byte for byte as before.

const docOf = (boards: Board[], over: Partial<SloydDocument> = {}): SloydDocument => ({ ...createDocument('Frame'), boards, ...over });
const AUTO = { count: null, diameter: null, depth: null };
const frame = (w: number): Board[] =>
  [stile('L', 'Left', 0, -1, { width: w }), stile('R', 'Right', 12 - w, 1, { width: w }), rail('T', 'Top', true, { width: w }), rail('B', 'Bottom', false, { width: w })];

function dowelled(doc: SloydDocument): SloydDocument {
  const p = dowelPlan(doc, worldParts(doc).map((b) => b.id), AUTO);
  if (typeof p === 'string') throw new Error(p);
  return applyDowels(doc, p);
}
/** Every planned row's line, per world part name, sorted (a part's rows in a stable order). */
function lines(doc: SloydDocument): Map<string, string[]> {
  return new Map(worldParts(doc).map((b) => [b.name, b.holes.map((r) => holeLine(b, r, doc.units)).sort()]));
}
/** The two distances the miter-face clause prints, as numbers (fractional inches). */
function faceNumbers(line: string): [number, number] {
  const m = /(?: on the miter face|end,) (\S+)" from the long point and (\S+)" from the (width|thickness) (min|max) side(?:,|$)/.exec(line);
  if (!m) throw new Error(`no miter-face clause: ${line}`);
  const num = (s: string) => { const [w, f] = s.includes('-') ? s.split('-') : s.includes('/') ? ['0', s] : [s, '0/1']; const [a, b] = f!.split('/'); return Number(w) + Number(a) / Number(b); };
  return [num(m[1]!), num(m[2]!)];
}

describe('an entering dowel\'s bench line reads on the miter face (user ruling 2026-11-05)', () => {
  it('the 1 1/2" frame: every stile and rail prints the same two dowels, each on the face (≤ 1 1/2"·√2 along, ≤ 3/4" across)', () => {
    const doc = dowelled(docOf(frameParts()));
    // Hand-checked (inv 23), the left stile's min end: the stored mouth (length 0, width 1.856) runs along the bit (1, −1, 0)
    // onto the face length = width at t = 0.928, so the mouth is (0.928, 0.928): 0.928·√2 = 1 5/16 from the long point (0, 0);
    // the other at 2.563 / 2·√2 = 1 13/16. The diagonal is 1.5·√2 = 2.121. The thickness centre, 3/8 from the min side.
    // Copy review fu 824 item D: a dowel square to its miter face reads `bored square to the miter face`, no tilt words.
    const want = [
      'Hole 1/4" dia × 1" deep, bored square to the miter face at the length max end, 1-13/16" from the long point and 3/8" from the thickness min side',
      'Hole 1/4" dia × 1" deep, bored square to the miter face at the length max end, 1-5/16" from the long point and 3/8" from the thickness min side',
      'Hole 1/4" dia × 1" deep, bored square to the miter face at the length min end, 1-13/16" from the long point and 3/8" from the thickness min side',
      'Hole 1/4" dia × 1" deep, bored square to the miter face at the length min end, 1-5/16" from the long point and 3/8" from the thickness min side',
    ];
    const got = lines(doc);
    for (const name of ['Left', 'Bottom', 'Right', 'Top']) expect(got.get(name)).toEqual(want);
    for (const l of [...got.values()].flat()) {
      const [along, across] = faceNumbers(l);
      expect(along).toBeLessThanOrEqual(1.5 * Math.SQRT2);
      expect(across).toBeLessThanOrEqual(0.75);
      expect(l).not.toMatch(/ from the width (min|max) side, /); // the stored mouth's 1-7/8" is gone
    }
  });

  it('the 2 1/2" frame: 7/8" and 2 5/8" from the long point on every part (the left and right stiles alike)', () => {
    // Hand-checked: the left stile's stored mouth at width 1.2374 lands at 1.2374 / 2·√2 = 7/8 along the face; the right stile's
    // at width 1.2626 from min, its long point at width max: (2.5 − 1.2626) / 2·√2 = 7/8. The diagonal is 2.5·√2 = 3.536.
    const got = lines(dowelled(docOf(frame(2.5))));
    for (const name of ['Left', 'Right', 'Top', 'Bottom']) {
      const nums = got.get(name)!.map(faceNumbers).map(([a, b]) => `${a},${b}`).sort();
      expect(nums).toEqual(['0.875,0.375', '0.875,0.375', '2.625,0.375', '2.625,0.375']);
      for (const l of got.get(name)!) expect(l).toMatch(/^Hole 1\/4" dia × 9\/16" deep, bored square to the miter face at /);
    }
  });

  it('fu 1021: the square-to-face dowel depth reads to 0.1 mm in metric (9/16" is 14.3 mm, not 14), imperial unchanged', () => {
    const doc = dowelled(docOf(frame(2.5)));
    const MM = { display: 'metric-mm' as const, precision: 16 };
    const b = worldParts(doc).find((p) => p.name === 'Left')!;
    const metric = b.holes.map((r) => holeLine(b, r, MM));
    for (const l of metric) expect(l).toMatch(/dia × 14\.3 mm deep, bored square to the miter face at /);
    for (const r of b.holes) expect(holeLine(b, r, IMPERIAL)).toMatch(/^Hole 1\/4" dia × 9\/16" deep, bored square to the miter face at /);
  });

  it('the 3/4" box (case miters): 3/4" from the long point along the 1.06" diagonal, 1" and 3" from the width min side', () => {
    // Hand-checked, Front's min end: the mouth at thickness −0.3107 (inset 1.0607 from max) runs toward +thickness onto the face
    // length = 0.75 − thickness (long point at thickness max) at t = 0.5303: (0.5303, 0.2197), 0.5303·√2 = 3/4 from (0, 0.75).
    const got = lines(dowelled(docOf(boxParts(0.75))));
    for (const name of ['Front', 'Back', 'Side left', 'Side right']) {
      for (const l of got.get(name)!) {
        const [along, across] = faceNumbers(l);
        expect(along).toBe(0.75);
        expect(along).toBeLessThanOrEqual(0.75 * Math.SQRT2);
        expect([1, 3]).toContain(across);
        expect(l).toMatch(new RegExp(`^Hole 1/4" dia × \\S+ deep, bored square to the miter face at the length (min|max) end, 3/4" from the long point and ${across}" from the width min side$`));
      }
    }
  });

  it('a dowel placed by face coordinates (an oracle apart from the planner): frame and case, both long sides, 45°, 30°, 22.5°', () => {
    for (const ratio of [1, Math.tan(Math.PI / 6), Math.tan(Math.PI / 8)]) {
      for (const longSide of ['min', 'max'] as const) {
        for (const end of ['min', 'max'] as const) {
          for (const make of [frameMiterPart, caseMiterPart]) {
            const b0 = make({ width: 2.5, thickness: 1.5, ratio, end, longSide });
            const f = slotFace(b0, end)!;
            // u is the frame face's diagonal (or the case face's width), v its thickness (or diagonal); o at width 0, thickness 0.
            const at = { u: f.U * 0.3, v: f.V * 0.4 };
            const r = squareToMiterRow(b0, end, at, 0.25, 0.5);
            const b = { ...b0, holes: [r] };
            expect(tiltedHole(holeInstances(b, r)[0]!)).toBe(true);
            expect(cutEntry(b, holeInstances(b, r)[0]!)).not.toBeNull();
            const frameMiter = make === frameMiterPart;
            const slope = frameMiter ? at.u : at.v;
            const slopeLen = frameMiter ? f.U : f.V;
            const fromLong = longSide === 'min' ? slope : slopeLen - slope;
            const acrossDim = frameMiter ? 'thickness' : 'width';
            const acrossFrom = r.along === acrossDim ? r.alongFrom : r.acrossFrom;
            const coord = frameMiter ? at.v : at.u;
            const fromSide = acrossFrom === 'min' ? coord : b[acrossDim] - coord;
            const round = (x: number) => Math.round(x * 16) / 16;
            expect(faceNumbers(holeLine(b, r, IMPERIAL))).toEqual([round(fromLong), round(fromSide)]);
            expect(holeLine(b, r, IMPERIAL)).toMatch(new RegExp(`, bored square to the miter face at the length ${end} end, .* from the ${acrossDim} ${acrossFrom} side$`));
            // The part reflected across its own `acrossDim` (flag flips only, inv 44): the dowel now sits `coord` from the OTHER
            // side, and the line names that side with the same number (at 0.4 of the face, never the centre, so a line that
            // ignored the flag would print the complement).
            const flip = (x: 'min' | 'max') => (x === 'min' ? 'max' : 'min');
            const m = { ...b, angleCuts: b.angleCuts.map((cut) => mirrorAngleCut(cut, acrossDim)), holes: [mirrorHoleRow(r, acrossDim)] };
            const mr = m.holes[0]!;
            expect(faceNumbers(holeLine(m, mr, IMPERIAL))).toEqual([round(fromLong), round(fromSide)]);
            expect(holeLine(m, mr, IMPERIAL)).toMatch(new RegExp(` from the ${acrossDim} ${flip(acrossFrom)} side$`));
          }
        }
      }
    }
  });

  it('a tilted entering bore NOT square to the miter: the mouth is where the AXIS meets the face, never the stored mouth projected', () => {
    // A bit square to the face makes the stored mouth's in-plane projection equal the true mouth; one leaning off the face's
    // normal does not. The oracle: the axis (holeInstances' centre and bit) meets the 45° face length = L − width (long point at
    // width min, the max end) at t = (L − c_w − c_l) / (bit_l + bit_w); the long point's edge is width 0, so the distance along
    // the diagonal is m_w·√2, and across it m_t.
    const b0 = frameMiterPart({ width: 2.5, thickness: 0.75, ratio: 1, end: 'max', longSide: 'min' });
    for (const [station, tiltAlong, tiltAcross] of [[1.25, 0.2, 0], [0.6, -0.3, 0.1], [1.6, 0.25, -0.1]] as const) {
      const r: HoleRow = { id: 'h', face: 'length', from: 'max', diameter: 0.25, depth: 2.5, along: 'width', alongFrom: 'min', station,
        count: 1, pitch: 0, acrossFrom: 'min', inset: 0.375, tiltAlong, ...(tiltAcross ? { tiltAcross } : {}) };
      const b = { ...b0, holes: [r] };
      const h = holeInstances(b, r)[0]!;
      if (!cutEntry(b, h)) throw new Error(`does not enter: ${station}, ${tiltAlong}, ${tiltAcross}`);
      const [c, bit] = [h.centre, h.bit];
      const t = (b.length - c[1]! - c[0]!) / (bit[0]! + bit[1]!);
      const m = [0, 1, 2].map((i) => c[i]! + t * bit[i]!);
      const round = (x: number) => Math.round(x * 16) / 16;
      expect(faceNumbers(holeLine(b, r, IMPERIAL))).toEqual([round(m[1]! * Math.SQRT2), round(m[2]!)]);
      // Copy review fu 824 item D: only a bit square to the face takes the new form; this one keeps the a8015777 line whole
      // (mutated: the square test always true, red).
      expect(holeLine(b, r, IMPERIAL)).toMatch(/^Hole 1\/4" dia × \S+ deep from the end cut in the length max end, on the miter face \S+ from the long point and \S+ from the thickness min side, bored \d+\.\d° off square (toward|on) .*, depth measured along the bit( — check: .*)?$/);
      expect(holeLine(b, r, IMPERIAL)).not.toContain('bored square to the miter face');
      // and the stored mouth's projection would print another number along the face (so the case can tell them apart)
      expect(round(c[1]! / Math.SQRT2)).not.toBe(round(m[1]! * Math.SQRT2));
    }
  });

  it('a mirrored part prints the same numbers: its own mirror (`mirrorFeatures`) and a mirrored instance', () => {
    for (const boards of [frameParts(), frame(2.5), boxParts(0.75)]) {
      const doc = dowelled(docOf(boards));
      for (const b of worldParts(doc)) {
        const m = mirrorFeatures(b);
        const plain = b.holes.map((r) => faceNumbers(holeLine(b, r, doc.units)));
        const mirrored = m.holes.map((r) => faceNumbers(holeLine(m, r, doc.units)));
        expect(mirrored).toEqual(plain);
      }
      const d: Definition = { id: 'd', boards, instances: [], hardware: [] };
      const placed = (mirrored: boolean) => dowelled(docOf([], { definitions: [d],
        instances: [{ id: 'i', name: 'Piece', definition: 'd', position: [3.3, 0, 2.1], rotation: 0, ...(mirrored ? { mirrored: true as const } : {}) }] }));
      const nums = (doc: SloydDocument) => [...lines(doc).entries()].map(([k, ls]) => [k, ls.map(faceNumbers).map(String).sort()]);
      expect(nums(placed(true))).toEqual(nums(placed(false)));
    }
  });

  it('the square identity: every other row of the identity cases reads byte for byte as before', () => {
    const rec: string[] = [];
    for (const c of identityCases()) {
      for (const b of c.parts) {
        for (const [i, r] of b.holes.entries()) {
          const h = holeInstances(b, r)[0]!;
          if (tiltedHole(h) && cutEntry(b, h)) continue; // the ruled change
          // (fu 828's ruled change is IN the snapshot, re-recorded once: `miter and bevel` now enters, its line reading the wood's
          // 1" from the end cut where it read the stored 1-5/16"; every other line unchanged.)
          rec.push(`${c.name} | ${b.name} | row ${i}: ${holeLine(b, r, IMPERIAL)}`);
        }
      }
    }
    expect(rec.length).toBeGreaterThan(20);
    expect(rec.join('\n')).toMatchSnapshot();
  });

  it('a tilted bore that does NOT enter (on a broad face, or short of the miter) keeps the stored-mouth line', () => {
    const b0 = frameMiterPart({ width: 2.5, thickness: 0.75, ratio: 1, end: 'max' });
    const row: HoleRow = { id: 'h', face: 'thickness', from: 'max', diameter: 0.25, depth: 0.5, along: 'length', alongFrom: 'min', station: 2, count: 1, pitch: 0, acrossFrom: 'min', inset: 1, tiltAlong: 0.4 };
    expect(holeLine({ ...b0, holes: [row] }, row, IMPERIAL)).toMatch(/^Hole 1\/4" dia × 1\/2" deep in the thickness face \(max side\), 2" from the length min end, 1" in from the width min side, bored /);
  });
});

describe('fu 829: a tilted bore entering a COMPOUND miter reads where its axis meets the cut, never its stored mouth', () => {
  const T12 = Math.tan((12 * Math.PI) / 180);
  const MITER: AngleCut = { id: 'm', kind: 'miter', face: 'length', from: 'max', along: 'width', alongFrom: 'min', points: [[0, 0], [3, 3 * T12]] };
  const COMPOUND: AngleCut = { ...MITER, across: { rise: 0.2, from: 'min' } };
  const row = (tiltAlong: number, over: Partial<HoleRow> = {}): HoleRow => ({ id: 'h', face: 'length', from: 'max', diameter: 0.375,
    depth: 1.5, along: 'width', alongFrom: 'min', station: 1.5, count: 1, pitch: 0, acrossFrom: 'min', inset: 0.3, tiltAlong, ...over });
  const part = (r: HoleRow, cut = COMPOUND): Board =>
    createBoard({ id: 'p', length: 20, width: 3, thickness: 0.75, posture: 'on-edge', angleCuts: [cut], holes: [r] });
  /** Whether LOCAL point `q` is in the part's wood (its world bodies, through `toWorld`): independent of `cutEntry`. */
  const inWood = (b: Board, q: readonly number[]) => {
    const w = toWorld(b, { length: q[0]!, width: q[1]!, thickness: q[2]! });
    return worldBodies(b).some((body) => (body.box
      ? [0, 1, 2].every((i) => w[i]! >= body.box!.min[i]! - 1e-12 && w[i]! <= body.box!.max[i]! + 1e-12)
      : body.planes.every((pl) => pl.m[0] * w[0] + pl.m[1] * w[1] + pl.m[2] * w[2] + pl.c >= -1e-12)));
  };
  /** Where the bore's axis enters the wood, by bisection from 1" in along the bit back to the stored mouth (in the waste). */
  function mouthByBisection(b: Board, r: HoleRow): number[] {
    const h = holeInstances(b, r)[0]!;
    const n = Math.hypot(...h.bit);
    const at = (s: number) => h.centre.map((c, i) => c + (s / n) * h.bit[i]!);
    let [lo, hi] = [0, 1];
    expect(inWood(b, at(lo))).toBe(false);
    expect(inWood(b, at(hi))).toBe(true);
    for (let k = 0; k < 80; k += 1) { const mid = (lo + hi) / 2; if (inWood(b, at(mid))) hi = mid; else lo = mid; }
    return at(hi);
  }

  it('the width and thickness it prints are the entry point\'s, measured from the sides the row names (both tilts, both sides)', () => {
    for (const tilt of [0.3, -0.3]) for (const sides of [{ alongFrom: 'min', acrossFrom: 'min' }, { alongFrom: 'max', acrossFrom: 'max' }] as const) {
      const stored = row(tilt, { ...sides, station: 1.5, inset: 0.3 });
      const b = part(stored);
      const m = mouthByBisection(b, stored);
      const station = sides.alongFrom === 'min' ? m[1]! : 3 - m[1]!;
      const inset = sides.acrossFrom === 'min' ? m[2]! : 0.75 - m[2]!;
      const line = holeLine(b, stored, IMPERIAL);
      expect(line, line).toContain(`, ${formatLength(station, IMPERIAL)} from the width ${sides.alongFrom} side, ${formatLength(inset, IMPERIAL)} in from the thickness ${sides.acrossFrom} side,`);
    }
  });

  it('the stored mouth would have printed a different number (the case is not vacuous at 1/16)', () => {
    const stored = row(-0.3);
    const line = holeLine(part(stored), stored, IMPERIAL);
    expect(line).toContain('1-7/16" from the width min side');
    expect(line).not.toContain('1-1/2" from the width min side');
  });

  it('a square bore on the compound miter, and a tilted bore on a plain miter, read as before', () => {
    const square = row(0);
    delete (square as Partial<HoleRow>).tiltAlong;
    expect(holeLine(part(square), square, IMPERIAL)).toContain('1-1/2" from the width min side, 5/16" in from the thickness min side');
    const plain = row(0.1);
    expect(holeLine(part(plain, MITER), plain, IMPERIAL)).toContain('on the miter face 1-9/16" from the long point and 5/16" from the thickness min side');
  });
});
