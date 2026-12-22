import { describe, expect, it } from 'vitest';
import { CURRENT_VERSION, chamferCut, createBoard, createDocument, migrateDocument, partGeometry } from './document';
import { bodyVolume } from './bodies';
import { curveLines } from './curveText';
import { defaultArch, defaultBow, defaultCorner, defaultNotch, curveAs, type CurveKindChoice } from './curves';
import { DEFAULT_PROFILE_EDGE, PROFILE_KINDS, defaultProfile, mirrorProfile, profileAsymmetric, profileCurve, profileFields, profileFromFields, profileToFields, reachDepth, type ProfileFields } from './profiles';
import { sameShared } from './links';
import { IMPERIAL } from '../units/length';
import type { Board, ProfileCut } from './types';

/** fu 892 (schema 56 spec C1–C5, C7, C9): a profile chamfer's second leg, `depth`, the leg DOWN THE EDGE; `size` the leg on the broad face. */
const TOP_LONG = { across: 'width', from: 'max' } as const;
const stopped = (extra: Partial<ProfileCut> = {}): ProfileCut => ({
  id: 'p1', face: 'max', kind: 'chamfer', size: 0.25, facing: 'face',
  run: { start: { side: TOP_LONG, from: 'min', at: 3 }, end: { side: TOP_LONG, from: 'max', at: 3 } }, ...extra,
});
const full = (extra: Partial<ProfileCut> = {}): ProfileCut => ({
  id: 'p1', face: 'max', kind: 'chamfer', size: 0.25, facing: 'face',
  run: { start: { side: TOP_LONG, through: 'min' }, end: { side: { ...TOP_LONG }, through: 'max' } }, ...extra,
});
const load = (profiles: object[]): Board => {
  const b = { ...createBoard({ id: 'b1', name: 'Top', length: 36, width: 20, thickness: 0.75 }), profiles };
  return migrateDocument(JSON.parse(JSON.stringify({ ...createDocument('T'), version: CURRENT_VERSION, boards: [b] }))).boards[0] as Board;
};
const f = (extra: Partial<ProfileFields> = {}): ProfileFields =>
  ({ through: 'length', uFrom: 'max', vFrom: 'max', kind: 'chamfer', facing: 'v', size: 0.25, ...extra });

describe('unequal chamfer legs (fu 892)', () => {
  it('C3: the outline runs size along the broad face and depth down the edge', () => {
    const c = profileCurve({ ...DEFAULT_PROFILE_EDGE, kind: 'chamfer', facing: 'v', size: 0.25, depth: 0.5 });
    expect(c.segments).toEqual([{ type: 'line', to: [0.25, 0] }, { type: 'line', to: [0, 0.5] }, { type: 'line', to: [0, 0] }]);
  });
  it('C3: reach and depth are the two legs, as stored', () => {
    expect(reachDepth({ ...stopped(), depth: 0.5 })).toEqual([0.25, 0.5]);
    expect(reachDepth(stopped())).toEqual([0.25, 0.25]);
  });
  it('C1: still symmetric (facing never orients a chamfer)', () => {
    expect(profileAsymmetric({ kind: 'chamfer' })).toBe(false);
  });
  it('C3: recognised back exactly, the face leg larger and smaller, both through values', () => {
    for (const through of ['length', 'width'] as const) {
      for (const depth of [0.125, 0.5]) {
        const x = f({ through, depth });
        expect(profileFields(profileCurve(x))).toEqual(x);
      }
    }
  });
  it('C1: equal legs recognise with no depth key', () => {
    const back = profileFields(profileCurve(f({ depth: 0.25 })))!;
    expect(back).toEqual(f());
    expect('depth' in back).toBe(false);
  });
  it('C1: profileToFields and profileFromFields carry the leg, and only when unequal', () => {
    const p = profileFromFields(f({ depth: 0.5 }));
    expect(p.depth).toBe(0.5);
    expect(profileToFields(p)).toEqual(f({ depth: 0.5 }));
    expect('depth' in profileFromFields(f({ depth: 0.25 }))).toBe(false);
  });
  it('C5: no curve writer reads as a chamfer, unequal legs included', () => {
    const boards = [{ length: 36, width: 20, thickness: 0.75 }, { length: 30, width: 5, thickness: 0.75 }, { length: 12, width: 3, thickness: 1.5 }];
    const kinds: CurveKindChoice[] = ['arch', 'notch', 'bow', 'corner'];
    for (const b of boards) {
      const cs = [defaultArch(b), defaultNotch(b), defaultBow(b), defaultCorner(b)];
      for (const k of kinds) for (const c of [...cs]) if (c) { const r = curveAs(k, c, b); if (r) cs.push(r); }
      for (const kind of PROFILE_KINDS) if (kind !== 'chamfer') { cs.push(defaultProfile(b, kind)); cs.push(defaultProfile(b, kind, DEFAULT_PROFILE_EDGE, 'u')); }
      for (const c of cs) if (c) expect(profileFields(c)?.kind).not.toBe('chamfer');
    }
  });
  it('C2: the loader keeps an unequal leg, strips an equal one, and drops a malformed one', () => {
    expect(load([stopped({ depth: 0.5 })]).profiles[0]!.depth).toBe(0.5);
    expect(load([stopped({ depth: 0.1 })]).profiles[0]!.depth).toBe(0.1);
    const eq = load([stopped({ depth: 0.25 })]).profiles;
    expect(eq).toHaveLength(1);
    expect(Object.keys(eq[0]!)).toEqual(['id', 'face', 'kind', 'size', 'facing', 'run']);
    for (const depth of [0, -0.1, Number.NaN, '0.5' as unknown as number, null as unknown as number]) expect(load([stopped({ depth })]).profiles).toHaveLength(0);
    // the key order of a kept leg: depth beside size, as a thumbnail's
    expect(Object.keys(load([stopped({ depth: 0.5 })]).profiles[0]!)).toEqual(['id', 'face', 'kind', 'size', 'depth', 'facing', 'run']);
  });
  it('C9: a 55 build refuses a 56 file (the version gate)', () => {
    expect(CURRENT_VERSION).toBe(92);
  });
  it('C7: words print each leg by the row\'s own label when the legs differ (copy review fu 1061: `<reach> reach, <depth> deep`)', () => {
    expect(curveLines(load([stopped({ depth: 0.5 })]), IMPERIAL)[0]).toMatch(/^Chamfer 1\/4" reach, 1\/2" deep /);
    expect(curveLines(load([stopped()]), IMPERIAL)[0]).toMatch(/^Chamfer 1\/4" /);
  });
  it('links and mirrors: the leg is part of the same-shared test, and a mirror keeps it', () => {
    const a = load([stopped({ depth: 0.5 })]);
    expect(sameShared(a, load([stopped({ depth: 0.5 })]))).toBe(true);
    expect(sameShared(a, load([stopped()]))).toBe(false);
    for (const d of ['length', 'width'] as const) expect(mirrorProfile(a.profiles[0]!, d).depth).toBe(0.5);
  });
  it('builds the Angles chamfer\'s wood with the legs where they belong: size across the face, depth down the edge', () => {
    const base = createBoard({ length: 30, width: 3, thickness: 0.75 });
    const a = 0.25, d = 0.125;
    const prof: Board = { ...base, profiles: [full({ size: a, depth: d })] };
    const angles: Board = { ...base, angleCuts: [{ id: 'a1', ...chamferCut({ face: 'width', from: 'max', along: 'thickness', alongFrom: 'max', legFace: a, legAlong: d }, base) }] };
    const volume = (b: Board) => partGeometry(b).bodies.reduce((v, x) => v + bodyVolume(x), 0);
    expect(Math.abs(volume(prof) - (30 * 3 * 0.75 - 0.5 * a * d * 30))).toBeLessThan(1e-9);
    // Orientation, not just volume: on the top face (t = 0.75) the wood stops a in from the width-max side; on that side
    // (w = 3) it stops d down from the top.
    const verts = (b: Board) => partGeometry(b).bodies.flatMap((x) => x.faces.flatMap((fc) => fc.verts));
    for (const b of [prof, angles]) {
      const top = verts(b).filter((v) => Math.abs(v[2] - 0.75) < 1e-9).map((v) => v[1]);
      const side = verts(b).filter((v) => Math.abs(v[1] - 3) < 1e-9).map((v) => v[2]);
      expect(Math.max(...top)).toBeCloseTo(3 - a, 9);
      expect(Math.max(...side)).toBeCloseTo(0.75 - d, 9);
    }
  });
});
