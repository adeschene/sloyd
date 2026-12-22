import { describe, expect, it } from 'vitest';
import { addLooseApron } from './apronLooseFixture';
import { linkedTableDocument } from './apronTenonsFixture';
import type { V3 } from './angleCuts';
import { biscuitFrame } from './biscuitFixtures';
import { buttBiscuitPlan } from './biscuits';
import { createBoard, createDocument, worldParts, type Board, type SloydDocument } from './document';
import { insertCaps, insertDrawings, jointInserts } from './insertCaps';
import { applyKeys, keyPlan } from './keyedMiters';
import { hatchPatterns } from './sectionView';
import { sectionCaps, type Section, type SectionAxis } from './section';
import { slotPrism } from './miterSlots';
import { applySplines, splinePlan } from './splines';
import { BOX, boxParts, FRAME, frameParts } from './splineFixtures';
import { toWorld } from './snapPoints';
import { chooseFace } from './lean';
import { drawView } from './drawing';
import { sectionViewOf } from './sectionView';
import { partsBounds } from './worldBounds';

/*
 * fu 796, 805, 838: what fills a joint's slot on a section. The judge is AREA, against a source the module does not read: a part's
 * own cap (with its slots' voids) plus its inserts' cuts must be the cap of the same part with no slots at all.
 */
const docOf = (boards: Board[]): SloydDocument => ({ ...createDocument('Doc'), boards });
const ok = <T,>(p: T | string): T => { if (typeof p === 'string') throw new Error(p); return p; };
const area = (poly: readonly V3[]) => {
  const n: V3 = [0, 0, 0];
  poly.forEach((a, i) => { const b = poly[(i + 1) % poly.length]!; for (let k = 0; k < 3; k += 1) n[k] += a[(k + 1) % 3]! * b[(k + 2) % 3]! - b[(k + 1) % 3]! * a[(k + 2) % 3]!; });
  return Math.hypot(...n) / 2;
};
const total = (ps: readonly (readonly V3[])[]) => ps.reduce((s, p) => s + area(p), 0);
const bare = (b: Board): Board => { const { miterSlots: _s, miterKeys: _k, biscuitSlots: _b, mortises: _m, ...rest } = b; return rest as Board; };
const capArea = (b: Board, s: Section, o?: V3) => total(sectionCaps(b, s, o)?.pieces ?? []);

const spline = (boards: Board[], ids: string[], through: boolean, material: string | null = null) => {
  const doc = docOf(boards);
  return applySplines(doc, ok(splinePlan(doc, ids, { count: 1, kerf: null, depth: null, stops: [null, null], through, material })));
};
const keyed = (boards: Board[], ids: string[]) => {
  const doc = docOf(boards);
  return applyKeys(doc, ok(keyPlan(doc, ids, { count: 1, kerf: null, depth: null, material: 'walnut' })));
};
const butt = (): SloydDocument => {
  const doc = docOf([
    createBoard({ id: 'B', name: 'Bottom', length: 36, width: 11.25, thickness: 0.75, position: [0, 0, 0] }),
    createBoard({ id: 'L', name: 'Left', length: 30, width: 11.25, thickness: 0.75, posture: 'upright', rotation: 90, position: [0, 0.75, 0] }),
  ]);
  const p = ok(buttBiscuitPlan(doc, ['B', 'L'], { size: null, count: null }));
  return { ...doc, boards: doc.boards.map((b) => p.parts.get(b.id) ?? b) };
};
const DOCS: Record<string, () => SloydDocument> = {
  'through splines, frame': () => spline(frameParts(), FRAME, true),
  'through splines, box': () => spline(boxParts(0.75), BOX, true),
  'stopped splines, frame': () => spline(frameParts(), FRAME, false),
  'stopped splines, box': () => spline(boxParts(0.75), BOX, false),
  'keys, frame': () => keyed(frameParts(), FRAME),
  'keys, box': () => keyed(boxParts(0.75), BOX),
  'miter biscuits': () => docOf(biscuitFrame()),
  'butt biscuits': butt,
};
const AXES: SectionAxis[] = ['front', 'side', 'top'];
/** Nine planes through the part on each axis, both ways round, off every flush place. */
const planes = (b: Board): Section[] => {
  const { min, max } = partsBounds([b])!;
  return AXES.flatMap((axis) => {
    const k = { side: 0, top: 1, front: 2 }[axis];
    return Array.from({ length: 41 }, (_, n) => min[k]! + (max[k]! - min[k]!) * (n + 0.5137) / 41.03)
      .flatMap((at) => [{ axis, at, flip: false }, { axis, at, flip: true }]);
  });
};
/** Every plane on which an insert was cut, checked. */
const fillsThePart = (b: Board, doc: SloydDocument, o?: V3): number => {
  const halves = jointInserts(doc).get(b.id) ?? [];
  let cuts = 0;
  for (const s of planes(b)) {
    const at: Section = o ? { ...s, at: s.at + o[{ side: 0, top: 1, front: 2 }[s.axis]]! } : s;
    const fills = insertCaps(b, halves, at, o);
    if (fills.length > 0) cuts += 1;
    expect(capArea(b, at, o) + fills.reduce((t, f) => t + total(f.pieces), 0), `${b.name} ${s.axis} ${s.at}`).toBeCloseTo(capArea(bare(b), at, o), 5);
  }
  return cuts;
};

describe('the inserts fill the slots of a section cap (fu 796, 805, 838)', () => {
  for (const [name, make] of Object.entries(DOCS)) {
    it(`${name}: cap + inserts = the cap of the part with no slots`, () => {
      const doc = make();
      const inserts = jointInserts(doc);
      expect(inserts.size, 'every part has an insert').toBe(worldParts(doc).length);
      for (const b of worldParts(doc)) expect(fillsThePart(b, doc), b.name).toBeGreaterThan(3);
    });
    it(`${name}: turned, leaning, swung and exploded alike`, () => {
      const doc = make();
      const b = worldParts(doc)[0]!;
      expect(fillsThePart({ ...b, rotation: 90 }, doc)).toBeGreaterThan(3);
      expect(fillsThePart({ ...b, posture: b.posture === 'flat' ? 'upright' : 'flat', position: [3, 4, 5] }, doc)).toBeGreaterThan(3);
      expect(fillsThePart({ ...b, swing: 20 } as Board, doc)).toBeGreaterThan(3);
      expect(fillsThePart(b, doc, [2.5, -1.25, 7])).toBeGreaterThan(3);
    });
  }

  it('a leaning part, by its lean', () => {
    const doc = DOCS['butt biscuits']!();
    const leg: Board = { ...worldParts(doc)[1]!, lean: { x: 0.15, z: 0.1, face: chooseFace(createBoard({ posture: 'upright' }), 0.15, 0.1) } };
    expect(fillsThePart(leg, doc)).toBeGreaterThan(3);
  });

  it('a plane flush with a slot\'s wall cuts the insert from its own side only', () => {
    const doc = DOCS['stopped splines, box']!();
    const b = worldParts(doc).find((p) => p.id === 'f')!;
    const halves = jointInserts(doc).get('f')!;
    // The slot runs up the box: its lower end wall is a level plane.
    const ys = halves[0]!.pieces[0]!.map((p) => toWorld(b, { length: p[0], width: p[1], thickness: p[2] })[1]);
    const [lo, hi] = [Math.min(...ys), Math.max(...ys)];
    const cut = (at: number, flip: boolean) => insertCaps(b, [halves[0]!], { axis: 'top', at, flip }).length;
    expect([cut(lo, true), cut(lo, false), cut(hi, true), cut(hi, false)]).toEqual([1, 0, 0, 1]);
  });

  it('a loose tenon and a Domino fill their mortises but for the clearance', () => {
    for (const domino of [null, '5x30'] as const) {
      const before = linkedTableDocument(false);
      const doc = addLooseApron(before, 'Front left', 'Front right', { domino });
      const inserts = jointInserts(doc);
      expect(inserts.size).toBe(3);
      const ap = worldParts(doc).find((p) => !worldParts(before).some((q) => q.id === p.id))!;
      const h = inserts.get(ap.id)!;
      const s: Section = { axis: 'front', at: ap.position[2] + ap.thickness / 2, flip: false };
      const filled = insertCaps(ap, h, s).reduce((t, f) => t + total(f.pieces), 0);
      const gone = capArea(bare(ap), s) - capArea(ap, s);
      expect(filled).toBeGreaterThan(gone * 0.8);
      expect(filled).toBeLessThan(gone);
    }
  });

  it('the material: a spline\'s own pick, a key\'s, and none for a biscuit', () => {
    const mats = (doc: SloydDocument) => [...new Set([...jointInserts(doc).values()].flat().map((h) => h.material))];
    expect(mats(spline(boxParts(0.75), BOX, false, 'walnut'))).toEqual(['walnut']);
    expect(mats(spline(boxParts(0.75), BOX, true, 'walnut'))).toEqual(['walnut']);
    expect(mats(keyed(boxParts(0.75), BOX))).toEqual(['walnut']);
    expect(mats(docOf(biscuitFrame()))).toEqual([null]);
  });

  it('a slot with no partner stays a void, and a document with no slot is one shared empty map', () => {
    const doc = spline(boxParts(0.75), BOX, false);
    const alone = jointInserts({ ...doc, boards: [doc.boards[0]!] });
    const f = worldParts(doc)[0]!;
    expect(slotPrism(f, f.miterSlots![0]!)).not.toBeNull();
    expect(alone.size).toBe(0);
    expect(jointInserts(docOf(boxParts(0.75)))).toBe(jointInserts(docOf(frameParts())));
    expect(jointInserts(doc)).toBe(jointInserts(doc));
  });
});

describe('the inserts on the Plans section', () => {
  for (const [name, make] of Object.entries(DOCS)) {
    it(`${name}: two halves are one piece, hatched unlike both its parts`, () => {
      const doc = make();
      const parts = worldParts(doc);
      const inserts = jointInserts(doc);
      let seen = 0;
      for (const s of partsBounds(parts) ? planesOf(parts) : []) {
        const drawn = insertDrawings(parts, inserts, s);
        const caps = drawView(parts, sectionViewOf(s), undefined, { hiddenLines: false, section: s }).caps ?? [];
        const hatch = hatchPatterns([...caps, ...drawn]);
        // The parts keep the hatches they had.
        const before = hatchPatterns(caps);
        for (const c of caps) expect(hatch.get(c.part)).toBe(before.get(c.part));
        for (const d of drawn) {
          const hosts = parts.filter((p) => (inserts.get(p.id) ?? []).some((h) => `insert:${h.key}` === d.part));
          expect(hosts).toHaveLength(2);
          for (const p of hosts) if (hatch.has(p.id) && insertCaps(p, inserts.get(p.id)!.filter((h) => `insert:${h.key}` === d.part), s).length > 0) expect(hatch.get(d.part), `${d.part} ${s.axis} ${s.at}`).not.toBe(hatch.get(p.id));
          if (d.polys.length === 2) {
            seen += 1;
            // No line where the halves meet: the outline is shorter than the two rings by the shared edge, twice.
            const rings = d.polys.reduce((t, q) => t + q.reduce((u, a, i) => { const e = q[(i + 1) % q.length]!; return u + Math.hypot(a[0] - e[0], a[1] - e[1]); }, 0), 0);
            const line = d.outline.reduce((t, e) => t + Math.hypot(e.a[0] - e.b[0], e.a[1] - e.b[1]), 0);
            expect(line).toBeLessThan(rings - 0.05);
          }
        }
      }
      expect(seen).toBeGreaterThan(0);
    });
  }
});
const planesOf = (parts: Board[]): Section[] => {
  const { min, max } = partsBounds(parts)!;
  return AXES.flatMap((axis) => {
    const k = { side: 0, top: 1, front: 2 }[axis];
    return Array.from({ length: 23 }, (_, n) => ({ axis, at: min[k]! + (max[k]! - min[k]!) * (n + 0.517) / 23.1, flip: n % 2 === 0 }));
  });
};
