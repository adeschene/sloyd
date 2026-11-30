import { describe, expect, it } from 'vitest';
import { CURRENT_VERSION, createBoard, createDocument, migrateDocument } from './document';
import { curveLines } from './curveText';
import { defaultArch, defaultBow, defaultCorner, defaultNotch, curveAs, type CurveKindChoice } from './curves';
import { DEFAULT_PROFILE_EDGE, PROFILE_KINDS, defaultProfile, mirrorProfile, profileAsymmetric, profileCurve, profileFields, profileFromFields, type ProfileFields } from './profiles';
import { sameShared } from './links';
import { IMPERIAL } from '../units/length';
import type { Board, ProfileCut } from './types';

const stopped = (kind: ProfileCut['kind'], extra: Partial<ProfileCut> = {}): ProfileCut => ({
  id: 'p1', face: 'max', kind, size: 0.25, ...(kind === 'chamfer' ? {} : { fillet: 0 }), facing: 'face',
  run: { start: { side: { across: 'width', from: 'max' }, from: 'min', at: 3 }, end: { side: { across: 'width', from: 'max' }, from: 'max', at: 3 } }, ...extra,
});
const load = (profiles: object[]): Board => {
  const b = { ...createBoard({ id: 'b1', name: 'Top', length: 36, width: 20, thickness: 0.75 }), profiles };
  return migrateDocument(JSON.parse(JSON.stringify({ ...createDocument('T'), version: CURRENT_VERSION, boards: [b] }))).boards[0] as Board;
};

describe('chamfer profile kind (fu 275, task 1)', () => {
  it('canonical chamfer outline', () => {
    const c = profileCurve({ ...DEFAULT_PROFILE_EDGE, kind: 'chamfer', facing: 'v', size: 0.25 });
    expect(c.segments).toEqual([{ type: 'line', to: [0.25, 0] }, { type: 'line', to: [0, 0.25] }, { type: 'line', to: [0, 0] }]);
  });
  it('is the last kind, symmetric, with preset size 1/4', () => {
    expect(PROFILE_KINDS).toEqual(['roundover', 'cove', 'ogee', 'bead', 'thumbnail', 'chamfer']);
    expect(profileAsymmetric({ kind: 'chamfer', fillet: 0.5 })).toBe(false);
    const f = profileFields(defaultProfile({ length: 36, width: 20, thickness: 0.75 }, 'chamfer'))!;
    expect(f.size).toBe(0.25);
  });
  it('recognised back, for both through values, with no fillet or depth key', () => {
    for (const through of ['length', 'width'] as const) {
      const f: ProfileFields = { through, uFrom: 'max', vFrom: 'max', kind: 'chamfer', facing: 'v', size: 0.25 };
      const back = profileFields(profileCurve(f))!;
      expect(back).toEqual(f);
      expect(Object.keys(back).sort()).toEqual(Object.keys(f).sort());
    }
  });
  it('no curve writer reads as a chamfer', () => {
    const boards = [{ length: 36, width: 20, thickness: 0.75 }, { length: 30, width: 5, thickness: 0.75 }, { length: 12, width: 3, thickness: 1.5 }];
    const kinds: CurveKindChoice[] = ['arch', 'notch', 'bow', 'corner'];
    for (const b of boards) {
      const cs = [defaultArch(b), defaultNotch(b), defaultBow(b), defaultCorner(b)];
      for (const k of kinds) for (const c of [...cs]) if (c) { const r = curveAs(k, c, b); if (r) cs.push(r); }
      for (const kind of PROFILE_KINDS) if (kind !== 'chamfer') cs.push(defaultProfile(b, kind));
      for (const c of cs) if (c) expect(profileFields(c)?.kind).not.toBe('chamfer');
    }
  });
  it('loader keeps a chamfer with exactly the six keys', () => {
    const [p] = load([stopped('chamfer')]).profiles;
    expect(Object.keys(p!)).toEqual(['id', 'face', 'kind', 'size', 'facing', 'run']);
  });
  it('loader drops a chamfer carrying a fillet or a depth (as a thumbnail with a fillet)', () => {
    expect(load([stopped('chamfer', { fillet: 0 })]).profiles).toHaveLength(0);
    expect(load([stopped('chamfer', { depth: 0.1 })]).profiles).toHaveLength(0);
    expect(load([stopped('chamfer', { size: 0 })]).profiles).toHaveLength(0);
    expect(load([stopped('thumbnail', { depth: 0.1, fillet: 0 })]).profiles).toHaveLength(0);
  });
  it('asymmetric false: a stored facing edge loads as face', () => {
    expect(load([stopped('chamfer', { facing: 'edge' })]).profiles[0]!.facing).toBe('face');
  });
  it('words: Chamfer 1/4" plus the roundover\'s stop words', () => {
    const lines = (kind: ProfileCut['kind']) => curveLines(load([stopped(kind)]), IMPERIAL);
    expect(lines('chamfer')[0]).toMatch(/^Chamfer 1\/4"/);
    expect(lines('chamfer')).toEqual(lines('roundover').map((l) => l.replace('Roundover', 'Chamfer')));
    expect(lines('chamfer')[0]).toMatch(/\(stopped\)$/);
  });
  it('mirror twice is the original; equal stopped chamfers are sameShared', () => {
    const p = load([stopped('chamfer')]).profiles[0]!;
    for (const d of ['length', 'width'] as const) expect(mirrorProfile(mirrorProfile(p, d), d)).toEqual(p);
    const a = load([stopped('chamfer')]);
    const b = load([stopped('chamfer')]);
    expect(sameShared(a, b)).toBe(true);
    expect(sameShared(a, load([stopped('chamfer', { size: 0.5 })]))).toBe(false);
  });
  it('profileFromFields writes no fillet or depth for a chamfer', () => {
    const p = profileFromFields({ through: 'length', uFrom: 'max', vFrom: 'max', kind: 'chamfer', facing: 'v', size: 0.25 });
    expect(Object.keys(p).sort()).toEqual(['face', 'facing', 'kind', 'run', 'size']);
  });
});
