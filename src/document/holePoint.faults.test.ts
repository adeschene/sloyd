import { describe, expect, it } from 'vitest';
import { createBoard } from './document';
import { holeFaults } from './holeFaults';
import { defaultCamLock, defaultCountersunkScrew, holeEnvelope, holeInstances, holePieces, holeRegion, holeRims, insideHole, pieceRole, pointReach } from './holes';
import type { V3 } from './angleCuts';
import type { Board, Cut, HoleRow } from './types';

// fu 334, pointed bottoms spec §4, §7; plan Task 2 (RF1, RF2).
const part = (thickness = 0.75, over: Partial<Board> = {}) => createBoard({ id: 'p', length: 30, width: 11.25, thickness, ...over });
const row = (over: Partial<HoleRow> = {}): HoleRow => ({
  id: 'h', face: 'thickness', from: 'max', diameter: 0.25, depth: 0.375, along: 'length', alongFrom: 'min',
  station: 2, count: 1, pitch: 0, acrossFrom: 'min', inset: 1.5, ...over,
});
const pointed = row({ point: true });
const faultsOf = (b: Board, r: HoleRow, others: HoleRow[] = []) => holeFaults({ ...b, holes: [...others, r] }, r);
const kinds = (b: Board, r: HoleRow, others: HoleRow[] = []) => faultsOf(b, r, others).map((f) => f.kind);

describe('pointed bottoms: too-deep (spec §4)', () => {
  it('a 1/4 × 3/8 pointed hole passes in 1/2" stock', () => expect(faultsOf(part(0.5), pointed)).toEqual([]));
  it('and is too-deep in 7/16" stock (the tip at 0.4501)', () => expect(kinds(part(7 / 16), pointed)).toContain('too-deep'));
  it('the flat twin passes in 7/16"', () => expect(faultsOf(part(7 / 16), row())).toEqual([]));
  it('the tip exactly on the back face faults (closed)', () => {
    expect(kinds(part(0.375 + pointReach({ point: true, diameter: 0.25 })), pointed)).toContain('too-deep');
    expect(kinds(part(0.375 + pointReach({ point: true, diameter: 0.25 }) + 1e-6), pointed)).not.toContain('too-deep');
  });
  it('a cam-paired pointed row is judged flat', () => {
    const b = createBoard({ id: 'p', length: 24, width: 12, thickness: 0.7 });
    const rows = defaultCamLock(b, 'min')!.map((r, i) => ({ id: `r${i}`, ...r, point: true as const }));
    const cam = rows.find((r) => r.face === 'thickness')!;
    // 0.5709 + pointReach({ point: true, diameter: 15 mm }) = 0.748 > 0.7: only the cone would be too deep.
    expect(holeFaults({ ...b, holes: rows }, cam).map((f) => f.kind)).not.toContain('too-deep');
  });
});

describe('pointed bottoms: the envelope (spec §4, RF2)', () => {
  it('a pointed hole whose cone reaches a dado floor is off-flat; the flat twin is not', () => {
    const dado: Cut = { id: 'c', face: 'thickness', from: 'min', across: 'width', offset: 1.5, width: 1, depth: 0.33 } as Cut;
    const b = part(0.75, { cuts: [dado] });
    expect(kinds(b, pointed)).toContain('off-flat');
    expect(kinds(b, row())).not.toContain('off-flat');
  });
  it('two pointed holes face to face whose cones overlap meet; flat ones do not', () => {
    const a = row({ id: 'a', depth: 0.33 });
    const c = row({ id: 'c', from: 'min', depth: 0.33 });
    expect(kinds(part(), a, [c])).not.toContain('meets-hole');
    expect(kinds(part(), { ...a, point: true }, [{ ...c, point: true }])).toContain('meets-hole');
  });
});

describe('pointed bottoms: pieces, rims, boxes (spec §7, RF1)', () => {
  const b = part();
  it('a headless pointed hole is a bore and a point; a flat one is itself', () => {
    const [h] = holeInstances(b, pointed);
    expect(holePieces(h!).map(pieceRole)).toEqual(['bore', 'point']);
    const [f] = holeInstances(b, row());
    expect(holePieces(f!)).toEqual([f]);
    expect(holePieces(f!)[0]).toBe(f);
  });
  it('the point piece: from the bore\'s bottom, radius r to tip 0, depth coneReach', () => {
    const [h] = holeInstances(b, pointed);
    const p = holePieces(h!)[1]!;
    expect(p.radius).toBe(0.125);
    expect(p.tip).toBe(0);
    expect(p.depth).toBe(pointReach({ point: true, diameter: 0.25 }));
    expect(p.centre[2]).toBeCloseTo(0.75 - 0.375, 12);   // thickness is z
    expect('point' in p).toBe(false);
  });
  it('the envelope gives the point as cylinders to the tip (four slices since fu 1080, holeEnvelope.point.test.ts)', () => {
    const [h] = holeInstances(b, pointed);
    const env = holeEnvelope(h!);
    expect(env.map(pieceRole)).toEqual(['bore', 'point', 'point', 'point', 'point']);
    expect(env.every((p) => p.tip === undefined)).toBe(true);
  });
  it('a countersunk pointed hole is head, bore, point, and its rims are not doubled', () => {
    const cs = { id: 's', ...defaultCountersunkScrew(b, false), depth: 0.5, point: true as const };
    const [h] = holeInstances(b, cs);
    expect(holePieces(h!).map(pieceRole)).toEqual(['head', 'bore', 'point']);
    const rims = holeRims(h!);
    const key = ([p, q]: [V3, V3]) => [...p, ...q].map((x) => x.toFixed(9)).join();
    expect(new Set(rims.map(key)).size).toBe(rims.length);
    expect(rims.every(([p, q]) => Math.hypot(p[0] - q[0], p[1] - q[1], p[2] - q[2]) > 1e-9)).toBe(true);
  });
  it('a pointed hole draws the mouth and the crease, no ring at the tip', () => {
    const [h] = holeInstances(b, pointed);
    const [f] = holeInstances(b, row());
    expect(holeRims(h!)).toEqual(holeRims(f!));
  });
  it('holeRegion and insideHole reach the tip', () => {
    const [h] = holeInstances(b, pointed);
    const tipZ = 0.75 - 0.375 - pointReach({ point: true, diameter: 0.25 });
    expect(holeRegion(h!).thickness[0]).toBeCloseTo(tipZ, 12);
    const axis: V3 = [2, 1.5, 0.75 - 0.375 - pointReach({ point: true, diameter: 0.25 }) / 2];
    expect(insideHole(h!, axis)).toBe(true);
    const [f] = holeInstances(b, row());
    expect(insideHole(f!, axis)).toBe(false);
  });
});
