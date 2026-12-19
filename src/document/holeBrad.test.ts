import { describe, expect, it } from 'vitest';
import { CURRENT_VERSION, createBoard, createDocument, migrateDocument } from './document';
import { boardHoles, defaultCamLock, holeEnvelope, holeInstances, holePieces, pieceRole, pointCandidate, pointReach } from './holes';
import { holeFaults, honouredHoles } from './holeFaults';
import type { Board, HoleRow } from './types';

// fu 1081, brad-point spec §2–§4, §7.
const part = (t = 0.75) => createBoard({ id: 'p', length: 30, width: 11.25, thickness: t });
const row = (over: Partial<HoleRow> = {}): HoleRow => ({
  id: 'h', face: 'thickness', from: 'max', diameter: 0.25, depth: 0.375, along: 'length', alongFrom: 'min',
  station: 2, count: 1, pitch: 0, acrossFrom: 'min', inset: 1.5, ...over,
});
const load = (point: unknown) => {
  const b = { ...part(), holes: [{ ...row(), point }] };
  return (migrateDocument({ ...createDocument('T'), boards: [b] }).boards[0] as Board).holes;
};

describe('brad-point storage (schema 63)', () => {
  it('the version is 66', () => expect(CURRENT_VERSION).toBe(77));
  it("the loader keeps 'brad' and true, and drops the ROW for any other value", () => {
    expect(load('brad')[0]!.point).toBe('brad');
    expect(load(true)[0]!.point).toBe(true);
    for (const bad of ['brad ', 'twist', false, 2, null]) expect(load(bad), String(bad)).toEqual([]);
  });
});

describe('the spur (D/4 long, D/4 across)', () => {
  it('pointReach: the cone for twist, D/4 for brad', () => {
    expect(pointReach(row({ point: true }))).toBe(pointReach({ point: true, diameter: 0.25 }));
    expect(pointReach(row({ point: 'brad' }))).toBe(0.0625);
  });
  it('pointCandidate takes either bit on a blind row, tilted or not (tilted since fu 1079)', () => {
    expect(pointCandidate(row({ point: 'brad' }))).toBe(true);
    expect(pointCandidate(row({ point: 'brad', depth: 'through' }))).toBe(false);
    expect(pointCandidate(row({ point: 'brad', tiltAlong: 0.2 }))).toBe(true);
  });
  it('a brad hole carries its reach and the spur radius D/8; a twist hole no pointRadius', () => {
    const [b] = holeInstances(part(), row({ point: 'brad' }));
    expect([b!.point, b!.pointRadius]).toEqual([0.0625, 0.03125]);
    expect('pointRadius' in holeInstances(part(), row({ point: true }))[0]!).toBe(false);
  });
  it('pieces: the bore at full radius (no pointRadius on it), then the spur cone D/8 → 0 over D/4 from the floor', () => {
    const [h] = holeInstances(part(), row({ point: 'brad' }));
    const ps = holePieces(h!);
    expect(ps.map(pieceRole)).toEqual(['bore', 'point']);
    const [bore, spur] = ps as [typeof ps[0], typeof ps[0]];
    expect(bore!.radius).toBe(0.125);
    expect('pointRadius' in bore!).toBe(false);
    expect([spur!.radius, spur!.tip, spur!.depth]).toEqual([0.03125, 0, 0.0625]);
    expect(spur!.centre[2]).toBeCloseTo(0.75 - 0.375, 12);
    // The fault envelope judges the spur as a cylinder of ITS radius.
    expect(holeEnvelope(h!).find((p) => pieceRole(p) === 'point')!.radius).toBe(0.03125);
  });
  it('honourPoints drops pointRadius with the point (a cam-paired or unhonoured brad row is flat everywhere)', () => {
    const b = { ...part(), holes: [row({ point: 'brad', depth: 0.5 })] };
    expect(honouredHoles(b)[0]!.pointRadius).toBe(0.03125);
    // A cam pair's rows: holeInstances marks them, honourPoints drops BOTH keys.
    const c = createBoard({ id: 'p', length: 24, width: 12, thickness: 0.75 });
    const cam = { ...c, holes: defaultCamLock(c, 'min')!.map((r, i) => ({ id: `r${i}`, ...r, point: 'brad' as const })) };
    expect(boardHoles(cam).some((h) => 'pointRadius' in h)).toBe(true);
    expect(honouredHoles(cam).some((h) => 'pointRadius' in h || 'point' in h)).toBe(false);
  });
});

describe('too-deep at the spur tip', () => {
  it('3/8" deep in 7/16": the spur (1/16") reaches the back face — faulted, naming the point', () => {
    const b = { ...part(0.4375), holes: [row({ point: 'brad' })] };
    expect(holeFaults(b, b.holes[0]!)).toEqual([{ index: 0, kind: 'too-deep', point: true }]);
  });
  it('the same in 1/2": clear; the same flat in 7/16": clear', () => {
    const b = { ...part(0.5), holes: [row({ point: 'brad' })] };
    expect(holeFaults(b, b.holes[0]!)).toEqual([]);
    const f = { ...part(0.4375), holes: [row()] };
    expect(holeFaults(f, f.holes[0]!)).toEqual([]);
  });
});

describe('holeRowValues tells the bits apart', () => {
  it('a brad row is not the same row as a twist one', async () => {
    const { sameHoleRow } = await import('./holes');
    expect(sameHoleRow(row({ point: 'brad' }), row({ point: true }))).toBe(false);
    expect(sameHoleRow(row({ point: 'brad' }), row({ point: 'brad', id: 'x' }))).toBe(true);
  });
});
