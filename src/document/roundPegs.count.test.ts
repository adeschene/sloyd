import { describe, expect, it } from 'vitest';
import { buildCutList, createBoard, createDocument, flatDocument, migrateDocument } from './document';
import { SHARED_KEYS } from './links';
import { pegsOf } from './pegs';
import { roundPinPlan, type RoundPinSpec } from './roundPinPlan';
import { drawborePlan, type DrawboreSpec } from './drawborePlan';
import { mortiseJoints } from './mortiseJoints';
import { applyApronPlan, linkedTableDocument, pairNamed } from './apronTenonsFixture';
import { apronPlan, defaultTenon, defaultTenonLength, defaultTenonOffset, defaultTop } from './aprons';
import type { HoleRow, RoundTenon, Shape, SloydDocument, StoredBoard } from './types';

// fu 1108, round pegs spec D1: a PINNED or DRAWBORED round joint's one peg, in the Pegs block, of the socket row's picked wood else the
// socketed part's. The pair: a post with a 1" socket in its length max end, a rung's 1" × 1-1/4" tenon at its min end, seated.
const ROW: HoleRow = {
  id: 's', face: 'length', from: 'max', diameter: 1, depth: 1.5, along: 'width', alongFrom: 'min', station: 1,
  count: 1, pitch: 0, acrossFrom: 'min', inset: 1,
};
const T: RoundTenon = { id: 't', end: 'min', diameter: 1, length: 1.25 };
const pair = (thickness = 2, postMaterial = 'oak', z = 0): StoredBoard[] => [
  createBoard({ id: `post${z}`, name: `Post ${z}`, material: postMaterial, length: 20, width: 2, thickness, position: [0, 0, z], holes: [{ ...ROW, inset: thickness / 2 }] }),
  createBoard({ id: `rung${z}`, name: `Rung ${z}`, material: 'pine', length: 10, width: 2, thickness, position: [18.75, 0, z], tenons: [T] }),
];
const docOf = (boards: StoredBoard[]): SloydDocument => migrateDocument({ ...createDocument('Pegs'), boards });
const SPEC: RoundPinSpec = { diameter: 0.25, at: 0.5, draw: 0, across: 'width', from: 'min' };
const pin = (d: SloydDocument, spec: RoundPinSpec = SPEC, id = 'rung0'): SloydDocument => {
  const out = roundPinPlan(d, id, 't', spec);
  if (out === null || typeof out === 'string') throw new Error(String(out));
  return out;
};
const pegs = (d: SloydDocument) => pegsOf(flatDocument(d));

describe('a round joint\'s peg (spec D1)', () => {
  it('pinned: one peg, the socket\'s pin bore (the post\'s 2" width) + 1", section d + 1/16", the socketed part\'s wood', () => {
    expect(pegs(pin(docOf(pair())))).toEqual([{ length: 3, section: 0.3125, diameter: 0.25, material: 'oak' }]);
  });
  it('drawbored: one peg too', () => {
    expect(pegs(pin(docOf(pair()), { ...SPEC, draw: 1 / 16 }))).toHaveLength(1);
  });
  it('a half or a misaligned joint: none', () => {
    const d = pin(docOf(pair()));
    const half = { ...d, boards: d.boards.map((b) => (b.id === 'rung0' ? { ...b, tenons: [T] } : b)) } as SloydDocument;
    expect(pegs(half)).toEqual([]);
    const mis = { ...d, boards: d.boards.map((b) => (b.id === 'rung0' ? { ...b, tenons: [{ ...T, pinDiameter: 0.375, pinAt: 0.5, pinAcross: 'width' }] } : b)) } as SloydDocument;
    expect(pegs(mis)).toEqual([]);
  });
  it('the socket row\'s picked wood wins', () => {
    const d = pin(docOf(pair()));
    const picked = { ...d, boards: d.boards.map((b) => (b.id === 'post0' ? { ...b, holes: (b as { holes: HoleRow[] }).holes.map((r) => ({ ...r, pegMaterial: 'walnut' })) } : b)) } as SloydDocument;
    expect(pegs(picked)[0]!.material).toBe('walnut');
  });
  it('an unpinned document has no Pegs block', () => {
    expect(buildCutList(flatDocument(docOf(pair()))).pegs).toBeUndefined();
  });
});

describe('Definition copies and collapse (Review Focus 1, 5)', () => {
  it('a leg Shape placed four times, pinned by one action: four pegs (each pad\'s 4" bore + 1")', () => {
    const CENTRES: [number, number][] = [[3, 3], [13, 6], [10, 13], [6, 10]];
    const pads = [0, 1, 2, 3].map((i) => createBoard({ id: `pad${i}`, name: `Pad ${i}`, material: 'maple', length: 4, width: 4, thickness: 1,
      position: [CENTRES[i]![0] - 2, 16, CENTRES[i]![1] - 2], holes: [{ id: `s${i}`, face: 'thickness', from: 'min', diameter: 1, depth: 0.875, along: 'length', alongFrom: 'min', station: 2, count: 1, pitch: 0, acrossFrom: 'min', inset: 2 }] }));
    const leg = createBoard({ id: 'leg0', name: 'Leg', length: 16.75, width: 2, thickness: 2, posture: 'upright', position: [2, 0, 2], tenons: [{ id: 'lt', end: 'max', diameter: 1, length: 0.75 }] });
    const shape = { id: 'L', ...Object.fromEntries([...SHARED_KEYS].filter((k) => k in leg).map((k) => [k, (leg as unknown as Record<string, unknown>)[k]])) };
    const users = ([0, 90, 180, 270] as const).map((rotation, i) => ({ id: `leg${i}`, name: `Leg ${i}`, position: [CENTRES[i]![0] - 1, 0, CENTRES[i]![1] - 1], rotation, posture: 'upright', shape: 'L' }) as unknown as StoredBoard);
    const d0 = migrateDocument({ ...createDocument('Stool'), shapes: [shape as unknown as Shape], boards: [...pads, ...users] });
    const d = roundPinPlan(d0, 'leg0', 'lt', { diameter: 0.25, at: 0.375, draw: 0, across: 'width', from: 'min' });
    if (d === null || typeof d === 'string') throw new Error(String(d));
    expect(pegs(d)).toEqual(Array(4).fill({ length: 5, section: 0.3125, diameter: 0.25, material: 'maple' }));
    expect(buildCutList(flatDocument(d)).pegs!.rows).toHaveLength(1);
  });

  it('a rect drawbore peg and a round peg of the same blank and wood: one row of 2, the rect peg first', () => {
    const t0 = linkedTableDocument(false), ids = pairNamed(t0, 'Front left', 'Front right');
    const base = { joint: 'tenons' as const, top: defaultTop(t0, ids), width: 3, thickness: 0.75, tenon: defaultTenon(0.75, t0.units) };
    const offset = defaultTenonOffset(t0, ids, base);
    const p = apronPlan(t0, ids, { ...base, offset, tenonLength: defaultTenonLength(t0, ids, { ...base, offset }) });
    if (typeof p === 'string') throw new Error(p);
    const table = applyApronPlan(t0, p);
    const j = mortiseJoints(flatDocument(table))[0]!;
    const rspec: DrawboreSpec = { diameter: 1 / 4, at: 5 / 16, draw: 1 / 16, from: 'min', offset: 0 };
    const rect = drawborePlan(table, flatDocument(table).boards[j.tenonPart]!.id, j.tenon, rspec);
    if (rect === null || typeof rect === 'string') throw new Error(String(rect));
    const rp = pegsOf(flatDocument(rect))[0]!;
    // A round pair whose socket pin bore (the post's thickness, pinned across it) gives the same blank, in the mortised part's wood, far from the table.
    const both = pin(migrateDocument({ ...rect, boards: [...rect.boards, ...pair(rp.length - 1, rp.material, 200)] }), { ...SPEC, across: 'thickness' }, 'rung200');
    const all = pegsOf(flatDocument(both));
    expect(all.length).toBe(pegsOf(flatDocument(rect)).length + 1);
    expect(all.at(-1)).toEqual(rp);
    const row = buildCutList(flatDocument(both)).pegs!.rows.find((r) => r.material === rp.material && r.length === rp.length)!;
    expect(row.qty).toBe(pegsOf(flatDocument(rect)).filter((x) => x.length === rp.length && x.material === rp.material).length + 1);
  });
});
