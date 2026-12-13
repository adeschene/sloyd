import { describe, expect, it } from 'vitest';
import { CURRENT_VERSION, chamferCut, createBoard, createDocument, defaultChamfer, migrateDocument, partGeometry } from './document';
import { bodyVolume } from './bodies';
import { curveLines, profileFaultNote } from './curveText';
import { defaultArch, defaultBow, defaultCorner, defaultNotch, curveAs, type CurveKindChoice } from './curves';
import { DEFAULT_PROFILE_EDGE, PROFILE_KINDS, defaultProfile, geometryBoard, mirrorProfile, profileAsymmetric, profileCurve, profileFaults, profileFields, profileFromFields, runsStraight, viewProfileFaults, type ProfileFields } from './profiles';
import { isSwept } from './profilePath';
import { apronArch, topCorners } from './sweepFixtures';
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
  it('loader drops a chamfer carrying a fillet (as a thumbnail with a fillet); a depth is its edge leg since fu 892', () => {
    expect(load([stopped('chamfer', { fillet: 0 })]).profiles).toHaveLength(0);
    expect(load([stopped('chamfer', { depth: 0 })]).profiles).toHaveLength(0);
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

// ── Task 2: chamfer-full (spec C4): an AUTHORING fault only, never a change to what builds ──
describe('chamfer-full (fu 275, task 2; spec C4)', () => {
  const TOP_LONG = { across: 'width', from: 'max' } as const;
  const FRONT = { across: 'width', from: 'min' } as const;
  const full = (side: { across: 'length' | 'width'; from: 'min' | 'max' } = TOP_LONG, size = 0.25): ProfileCut =>
    ({ id: 'p1', face: 'max', kind: 'chamfer', size, facing: 'face', run: { start: { side, through: 'min' }, end: { side: { ...side }, through: 'max' } } });
  const plain = (p: ProfileCut): Board => createBoard({ length: 30, width: 3, thickness: 0.75, profiles: [p] });
  const kinds = (b: Board) => profileFaults(b, b.profiles[0]!).map((f) => f.kind);
  const volume = (b: Board) => partGeometry(b).bodies.reduce((v, x) => v + bodyVolume(x), 0);

  it('fires End to end on a straight side', () => {
    const b = plain(full());
    expect(isSwept(b, b.profiles[0]!)).toBe(false);
    expect(kinds(b)).toEqual(['chamfer-full']);
    // whatever opts.straight is
    expect(profileFaults(b, b.profiles[0]!, { straight: true }).map((f) => f.kind)).toEqual(['chamfer-full']);
  });
  it('not when stopped (either end a station)', () => {
    const p = full();
    const run = p.run as { start: object; end: object };
    const atStart: ProfileCut = { ...p, run: { ...run, start: { side: TOP_LONG, from: 'min', at: 3 } } as ProfileCut['run'] };
    const atEnd: ProfileCut = { ...p, run: { ...run, end: { side: TOP_LONG, from: 'max', at: 3 } } as ProfileCut['run'] };
    expect(kinds(plain(atStart))).toEqual([]);
    expect(kinds(plain(atEnd))).toEqual([]);
  });
  it('not All round', () => {
    expect(kinds(plain({ ...full(), run: { loop: true } }))).toEqual([]);
  });
  it('another kind End to end on a straight side does not fire', () => {
    expect(kinds(plain({ ...full(), kind: 'roundover', fillet: 0 }))).toEqual([]);
  });
  it('not when it follows: End to end round an Arch, and round corners', () => {
    const arch: Board = { ...apronArch, profiles: [full(FRONT)] };
    expect(isSwept(arch, arch.profiles[0]!)).toBe(true);
    expect(kinds(arch)).toEqual([]);
    // the same run round 1/4" corners at 1/2": its sweep faults too-tight, and only that
    const tight = topCorners(0.25, full(FRONT, 0.5));
    expect(isSwept(tight, tight.profiles[0]!)).toBe(true);
    expect(kinds(tight)).toEqual(['too-tight']);
  });
  it('a too-tight swept chamfer still falls back to straight, its straight form fault-free (chamfer-full never blocks a fallback)', () => {
    const tight = topCorners(0.25, full(FRONT, 0.5));
    const view = geometryBoard(tight);
    const curve = view.curves.find((c) => c.id === 'p1')!;
    expect(curve).toBeDefined();
    expect(runsStraight(curve)).toBe(true);
    expect(viewProfileFaults(curve)).toEqual([]);
  });
  it('builds its wood: the same wood as the Angles chamfer on that edge', () => {
    const base = createBoard({ length: 30, width: 3, thickness: 0.75 });
    const leg = defaultChamfer(base).points[0]![1];   // 1/8" on this part
    // The Angles default is on the width-max / thickness-max edge: the profile's face max, side width max.
    const angles = { ...base, angleCuts: [{ id: 'a1', ...defaultChamfer(base) }] };
    expect(defaultChamfer(base)).toEqual(chamferCut({ face: 'width', from: 'max', along: 'thickness', alongFrom: 'max', legFace: leg, legAlong: leg }, base));
    const prof = { ...base, profiles: [full(TOP_LONG, leg)] };
    expect(kinds(prof)).toEqual(['chamfer-full']);
    const plainV = 30 * 3 * 0.75;
    expect(Math.abs(volume(angles) - (plainV - 0.5 * leg * leg * 30))).toBeLessThan(1e-9);
    expect(Math.abs(volume(prof) - volume(angles))).toBeLessThan(1e-9);
  });
  it('noted, not refused, on load: kept, and the note reads the C4 words', () => {
    const b = load([{ ...full(), run: { start: { side: { across: 'width', from: 'max' }, through: 'min' }, end: { side: { across: 'width', from: 'max' }, through: 'max' } } }]);
    expect(b.profiles).toHaveLength(1);
    const curve = geometryBoard(b).curves.find((c) => c.id === 'p1')!;
    expect(viewProfileFaults(curve)).toEqual([{ kind: 'chamfer-full' }]);
    expect(viewProfileFaults(curve).map(profileFaultNote)).toEqual(['Runs the whole length of a straight edge, the same cut as an Angles chamfer.']);
    expect(curveLines(b, IMPERIAL)[0]).toMatch(/ — check: runs the whole length of a straight edge, the same cut as an Angles chamfer$/);
  });
});
