import { describe, expect, it } from 'vitest';
import workbenchRaw from '../../document/fixtures/simple-workbench.sloyd?raw';
import { designToDocument } from '../../document/generated';
import { flatDocument, migrateDocument } from '../../document/document';
import type { AngleCut, FlatDocument, Cut } from '../../document/document';
import { SNAP_INCHES } from '../../document/geometry';
import { GATE_REFUSAL, cutBox, GATE_TOLERANCE, gateUnjoin, readJoints, rejoin, sameCurves, sameHoles, sameJoined, sameProfiles, unjoin } from './unjoin';
import { applyJoints } from './recipes';
import type { JointChoice } from './recipes';
import { findSites, jointKey, rangesOf } from './sites';
import type { JointKind, Site } from './sites';
import { defaultChoice } from './choose';
import { boxOf } from './pocket';
import { plainForRefine } from '../refine';
import { worldSolids } from '../../document/designCheck';
import { sameAngleCut, taperCut } from '../../document/angleCuts';
import { SHAKER_TABLE_JSON } from '../../document/shakerTableFixture';
import type { CurveCut, HoleRow, ProfileCut } from '../../document/document';
import { archCurve } from '../../document/curves';

// The harness and fixtures of the measured spike (126/126 exact round trips), made permanent.

type P = { name: string; at: [number, number, number]; size: [number, number, number]; material?: string };
const design = (...parts: P[]) => flatDocument(designToDocument({
  name: 'T',
  parts: parts.map((p) => ({ name: p.name, role: '', material: p.material ?? 'oak', at: { x: p.at[0], y: p.at[1], z: p.at[2] }, size: { x: p.size[0], y: p.size[1], z: p.size[2] } })),
  assemblies: [],
}).doc);

const snap = (v: number) => Math.round(v / SNAP_INCHES) * SNAP_INCHES;
const clamp = (v: number, [lo, hi]: [number, number]) => Math.min(hi, Math.max(lo, v));
type Mode = 'defaults' | JointKind | 'mt+rabbet' | 'sdado+rabbet' | 'dado+rabbet';
function forced(s: Site, doc: FlatDocument, sites: Site[], kind: JointKind): JointChoice | null {
  if (!s.allowed.includes(kind)) return null;
  const def = defaultChoice(s, doc, sites);
  if (def.joint === kind) return def;
  const rg = rangesOf(s, doc);
  const rDepth = (() => { const r = boxOf(doc.boards[s.receive]); return r.max[s.axis] - r.min[s.axis]; })();
  switch (kind) {
    case 'mortise-tenon': return { site: s.id, joint: kind, tenonLength: rg.tenonLength[0] };
    case 'dado': return { site: s.id, joint: kind, depth: clamp(Math.max(0.125, snap(rDepth / 3)), rg.dadoDepth) };
    case 'stopped-dado': { const at = s.stopEnds[0]; return { site: s.id, joint: kind, depth: clamp(Math.max(0.125, snap(rDepth / 3)), rg.dadoDepth), stopAt: at, inset: clamp(0.75, rg.inset(at)) }; }
    case 'rabbet': return { site: s.id, joint: kind, depth: clamp(snap(doc.boards[s.receive].thickness / 2), rg.rabbetDepth) };
    case 'half-lap': return { site: s.id, joint: kind };
    default: return null;
  }
}
function choicesFor(mode: Mode, doc: FlatDocument, sites: Site[]): JointChoice[] {
  return sites.map((s) => {
    const butt = { site: s.id, joint: 'butt' as const };
    if (mode === 'defaults') return defaultChoice(s, doc, sites);
    if (mode === 'mt+rabbet' || mode === 'sdado+rabbet' || mode === 'dado+rabbet') {
      if (s.kind === 'face-against-edge') return forced(s, doc, sites, 'rabbet') ?? butt;
      if (s.kind === 'end-into-face') {
        const k: JointKind = mode === 'mt+rabbet' ? 'mortise-tenon' : mode === 'dado+rabbet' ? 'dado' : 'stopped-dado';
        return forced(s, doc, sites, k) ?? forced(s, doc, sites, 'dado') ?? butt;
      }
      return butt;
    }
    return forced(s, doc, sites, mode) ?? butt;
  });
}

// ---- fixtures ----
const orders = <T,>(xs: T[]): T[][] => xs.length <= 1 ? [xs] : xs.flatMap((x, i) => orders([...xs.slice(0, i), ...xs.slice(i + 1)]).map((r) => [x, ...r]));
const CASE201: P[] = [
  { name: 'Left side', at: [0, 0, 0], size: [0.75, 30, 11.25] },
  { name: 'Right side', at: [23.25, 0, 0], size: [0.75, 30, 11.25] },
  { name: 'Top', at: [0.75, 29.25, 0], size: [22.5, 0.75, 11.25] },
  { name: 'Bottom', at: [0.75, 0, 0], size: [22.5, 0.75, 11.25] },
  { name: 'Back', at: [0, 0, -0.25], size: [24, 30, 0.25], material: 'plywood' },
];
const CASE183: P[] = [
  { name: 'LeftSide', at: [0, 0, 0], size: [0.75, 30, 12] },
  { name: 'RightSide', at: [20.75, 0, 0], size: [0.75, 30, 12] },
  { name: 'Back', at: [0, 0, -0.25], size: [21.5, 30, 0.25] },
];
const lapStack: Record<string, P> = {
  A: { name: 'A', at: [0, 0, 9], size: [20, 0.75, 3] },
  B: { name: 'B', at: [9, 0.75, -10], size: [3, 0.75, 30] },
  C: { name: 'C', at: [0, 1.5, 16], size: [20, 0.75, 3] },
};
const legs: P[] = [
  { name: 'Leg XL', at: [0, 0, 13.5], size: [3, 30, 3] }, { name: 'Leg XR', at: [33, 0, 13.5], size: [3, 30, 3] },
  { name: 'Leg ZF', at: [16.5, 0, -3], size: [3, 30, 3] }, { name: 'Leg ZB', at: [16.5, 0, 30], size: [3, 30, 3] },
];
const rails: P[] = [{ name: 'Rail A', at: [3, 20, 13.5], size: [30, 1, 3] }, { name: 'Rail B', at: [16.5, 21, 0], size: [3, 1, 30] }];

const FIXTURES: [string, () => FlatDocument][] = [
  ['leg+rail', () => design({ name: 'Leg', at: [0, 0, 0], size: [1.75, 28, 1.75] }, { name: 'Rail', at: [1.75, 23.5, 0.5], size: [18, 3.5, 0.75] })],
  ['side+shelf', () => design({ name: 'Side', at: [0, 0, 0], size: [0.75, 30, 11.25] }, { name: 'Shelf', at: [0.75, 12, 0], size: [20, 0.75, 11.25] })],
  ['rail between legs (2 ends)', () => design({ name: 'Leg A', at: [0, 0, 0], size: [1.75, 28, 1.75] }, { name: 'Leg B', at: [19.75, 0, 0], size: [1.75, 28, 1.75] }, { name: 'Rail', at: [1.75, 23.5, 0.5], size: [18, 3, 0.75] })],
  ['corner leg, 2 rails', () => design({ name: 'Leg', at: [0, 0, 0], size: [1.75, 28, 1.75] }, { name: 'Rail X', at: [1.75, 23.5, 0.5], size: [18, 3, 0.75] }, { name: 'Rail Z', at: [0.5, 23.5, 1.75], size: [0.75, 3, 18] })],
  ['workbench (turned rails)', () => flatDocument(migrateDocument(JSON.parse(workbenchRaw)))],
  ['half-lap pair', () => design({ name: 'Lower', at: [0, 5, 9], size: [20, 0.75, 2] }, { name: 'Upper', at: [9, 5.75, 0], size: [2, 0.75, 20] })],
  ['stretcher grid', () => design(
    { name: 'LowA', at: [0, 5, 0], size: [20, 0.75, 2] }, { name: 'LowB', at: [0, 5, 10], size: [20, 0.75, 2] },
    { name: 'UpA', at: [2, 5.75, -4], size: [2, 0.75, 20] }, { name: 'UpB', at: [12, 5.75, -4], size: [2, 0.75, 20] })],
  ...orders(['A', 'B', 'C']).map((o) => [`3-stack ${o.join('')}`, () => design(...o.map((n) => lapStack[n]))] as [string, () => FlatDocument]),
  ['5-part lap grid', () => design(
    { name: 'A1', at: [0, 0, 2], size: [20, 0.75, 3] }, { name: 'A2', at: [0, 0, 15], size: [20, 0.75, 3] },
    { name: 'B1', at: [3, 0.75, 0], size: [3, 0.75, 20] }, { name: 'B2', at: [14, 0.75, 0], size: [3, 0.75, 20] },
    { name: 'C', at: [0, 1.5, 8.5], size: [20, 0.75, 3] })],
  ['tenons+lap (legs first)', () => design(...legs, ...rails)],
  ['tenons+lap (rails first)', () => design(...rails, ...legs)],
  ['rabbet: back on +Z, shelf', () => design(
    { name: 'Left', at: [0, 0, 0], size: [0.75, 30, 11.25] }, { name: 'Right', at: [20.75, 0, 0], size: [0.75, 30, 11.25] },
    { name: 'Shelf', at: [0.75, 12, 0], size: [20, 0.75, 11.25] }, { name: 'Back', at: [0, 0, 11.25], size: [21.5, 30, 0.25] })],
  ['drawer (lowered)', () => design(
    { name: 'SideL', at: [0, 0.25, 0], size: [0.5, 4, 12] }, { name: 'SideR', at: [9.5, 0.25, 0], size: [0.5, 4, 12] },
    { name: 'Front', at: [0.5, 0.25, 0], size: [9, 4, 0.5] }, { name: 'BackP', at: [0.5, 0.25, 11.5], size: [9, 4, 0.5] },
    { name: 'Bottom', at: [0, 0, 0], size: [10, 0.25, 12] })],
  ['case + cleat (fu 183)', () => design(...CASE183, { name: 'Cleat', at: [0.75, 26, -1], size: [20, 3, 0.75] })],
  ['case + shelf butting back (fu 201)', () => design(...CASE201, { name: 'Shelf', at: [0.75, 15, 0], size: [22.5, 0.75, 11.25] })],
  ['case + shelf 1/8 short (fu 201)', () => design(...CASE201, { name: 'Shelf', at: [0.75, 15, 0.125], size: [22.5, 0.75, 11.125] })],
  ['tenoned shelf behind rabbet', () => design(
    { name: 'Shelf', at: [0.75, 12, 0], size: [20, 0.75, 11.25] }, { name: 'Left', at: [0, 0, 0], size: [0.75, 30, 11.25] },
    { name: 'Right', at: [20.75, 0, 0], size: [0.75, 30, 11.25] }, { name: 'Back', at: [0, 0, -0.25], size: [21.5, 30, 0.25] })],
  ['bookcase (cutlines)', () => design(
    { name: 'Back', at: [0, 0, -0.25], size: [31.5, 72, 0.25] }, { name: 'Left side', at: [0, 0, 0], size: [0.75, 72, 11.25] },
    { name: 'Right side', at: [30.75, 0, 0], size: [0.75, 72, 11.25] }, { name: 'Bottom', at: [0.75, 0, 0], size: [30, 0.75, 11.25] },
    { name: 'Top', at: [0.75, 71.25, 0], size: [30, 0.75, 11.25] }, { name: 'Shelf 1', at: [0.75, 24, 0], size: [30, 0.75, 11.25] },
    { name: 'Shelf 2', at: [0.75, 48, 0], size: [30, 0.75, 11.25] })],
  ['bookcase raised bottom (BOOK)', () => design(
    { name: 'Left side', at: [0, 0, 0], size: [0.75, 36, 11.25] }, { name: 'Right side', at: [23.25, 0, 0], size: [0.75, 36, 11.25] },
    { name: 'Top', at: [0.75, 35.25, 0], size: [22.5, 0.75, 11.25] }, { name: 'Bottom', at: [0.75, 2, 0], size: [22.5, 0.75, 11.25] },
    { name: 'Shelf', at: [0.75, 18, 0], size: [22.5, 0.75, 11.25] }, { name: 'Back', at: [0, 0, -0.25], size: [24, 36, 0.25], material: 'plywood' })],
];
const MODES: Mode[] = ['defaults', 'mortise-tenon', 'dado', 'stopped-dado', 'rabbet', 'half-lap', 'mt+rabbet', 'dado+rabbet', 'sdado+rabbet'];

function roundTrip(P: FlatDocument, mode: Mode) {
  const sites = findSites(P);
  const choices = choicesFor(mode, P, sites);
  if (mode !== 'defaults' && choices.every((c) => c.joint === 'butt')) return null;
  const J = applyJoints(P, sites, choices).doc;
  const g = gateUnjoin(J);
  return { J, g, P };
}

/** Every fixture x mode that joins something and survives the gate (so unjoin succeeds on it). */
function allJoinedCases(): FlatDocument[] {
  return FIXTURES.flatMap(([, f]) => MODES.map((m) => roundTrip(f(), m))).filter((r): r is NonNullable<typeof r> => !!r && !('refused' in r.g)).map((r) => r.J);
}
const bookcaseFixture = () => FIXTURES.find(([n]) => n === 'bookcase (cutlines)')![1]();
const joinAllDefaults = (P: FlatDocument, pick: (s: Site) => boolean = () => true) => {
  const s = findSites(P);
  return applyJoints(P, s, s.map((x) => (pick(x) ? defaultChoice(x, P, s) : { site: x.id, joint: 'butt' as const }))).doc;
};
/** The bookcase joined with defaults plus one hand-added cut on Shelf 1; says where the cut went. */
function withHandCut() {
  const flat = structuredClone(joinAllDefaults(bookcaseFixture()));
  const part = flat.boards.findIndex((b) => b.name === 'Shelf 1');
  flat.boards[part]!.cuts.push({ id: 'hand', face: 'thickness', from: 'min', across: 'width', offset: 8, width: 0.5, depth: 0.25, stopMin: 0, stopMax: 0 });
  return { flat, part, cut: flat.boards[part]!.cuts.length - 1 };
}

describe('unjoin — every fixture × mode re-joins exactly (the spike, made permanent)', () => {
  const cases = FIXTURES.flatMap(([name, f]) => MODES.map((m) => [name, m, f] as const));
  it.each(cases)('%s / %s', (_name, mode, f) => {
    const r = roundTrip(f(), mode);
    if (!r) return;
    expect('refused' in r.g ? r.g.refused : null).toBeNull();
  });

  it('every fixture input is uncut, and 126 fixture × mode cases join something (the spike\'s count)', () => {
    for (const [name, f] of FIXTURES) expect(f().boards.every((b) => b.cuts.length === 0), name).toBe(true);
    const joined = FIXTURES.flatMap(([, f]) => MODES.map((m) => roundTrip(f(), m))).filter(Boolean);
    expect(joined.length).toBe(126);
  });

  it('recovers the original plain design, except the documented ambiguities', () => {
    const ambiguous = new Set(['case + shelf 1/8 short (fu 201)']);
    for (const [name, f] of FIXTURES) for (const m of MODES) {
      const r = roundTrip(f(), m);
      if (!r || 'refused' in r.g) continue;
      const plain = { ...r.J, boards: r.g.plain };
      expect(sameJoined(plain, r.P) || ambiguous.has(name), `${name}/${m}`).toBe(true);
    }
  });

  it('assumes a shelf short of the back was butting it (spec §3.1)', () => {
    const short = FIXTURES.find(([n]) => n === 'case + shelf 1/8 short (fu 201)')![1]();
    const r = roundTrip(short, 'rabbet')!;
    if ('refused' in r.g) throw new Error(r.g.refused);
    const shelf = r.g.plain.find((b) => b.name === 'Shelf')!;
    expect(shelf.width).toBe(11.25); // butting: the full depth, not 11.125
  });
});

// Follow-up 215, review focus 4. Schema 12 mirrors an on-edge part's stored cuts along thickness. A file saved
// under v11 stores them the OLD way; it must come through migrateDocument and still pass the exact gate.
// Built by joining under the current code, then hand-converting the on-edge parts' cuts back to v11 storage
// (this `v11Mirror` is its own statement of the mirror along T, not mirrorCutAlong):
//   face 'thickness'                  -> from min <-> max
//   across 'thickness'                -> stopMin <-> stopMax
//   position axis is thickness (face, across = length/width) -> offset' = T - offset - width
describe('a v11 file with a joined on-edge rail migrates and passes the gate (fu 215, review focus 4)', () => {
  const v11Mirror = (T: number) => (c: Cut): Cut => {
    if (c.face === 'thickness') return { ...c, from: c.from === 'min' ? 'max' : 'min' };
    if (c.across === 'thickness') return { ...c, stopMin: c.stopMax, stopMax: c.stopMin };
    return { ...c, offset: T - c.offset - c.width };
  };
  const joinedLegRail = () => joinAllDefaults(design(
    { name: 'Leg', at: [0, 0, 0], size: [1.75, 28, 1.75] },
    { name: 'Rail', at: [1.75, 23.5, 0.5], size: [18, 3.5, 0.75] }));

  it('the rail is on-edge and cut; the v11 storage differs from today\'s; migrating restores it and the gate passes', () => {
    const J = joinedLegRail();
    const rail = J.boards.find((b) => b.name === 'Rail')!;
    expect(rail.posture).toBe('on-edge');
    expect(rail.cuts.length).toBe(4);
    const v11Boards = J.boards.map((b) => (b.posture === 'on-edge' ? { ...b, cuts: b.cuts.map(v11Mirror(b.thickness)) } : b));
    // The v11 file really stores something different (not a vacuous round trip).
    expect(v11Boards.find((b) => b.name === 'Rail')!.cuts).not.toEqual(rail.cuts);
    const migrated = migrateDocument({ ...J, version: 11, boards: v11Boards, instances: [], definitions: [], shapes: [] });
    const flat = flatDocument(migrated);
    expect(flat.boards.find((b) => b.name === 'Rail')!.cuts).toEqual(rail.cuts);
    expect('refused' in gateUnjoin(flat)).toBe(false);
  });
});

// The symmetric tenons above cannot see a mirrored joint. This one is ONE-SIDED: a pocket in one broad face of an
// on-edge rail, stored in v11 form (from 'max' there, because v11's on-edge thickness ran the other way).
//
// Hand derivation. Rail 24 x 3.5 x 0.75, on-edge turn 0: X = length, Y = width, Z = thickness REVERSED (v12), so
// part thickness t sits at world z = pos.z + T - t, T = 0.75. Brace (a 10-long part along Z) stands on the rail's
// +Z face with its end, so the pocket must open on the +Z face: part thickness [0, 0.25] (from 'min') ->
// world z in [pos.z + 0.5, pos.z + 0.75]. Length stops 10 and 12.5 -> length 10 .. 24 - 12.5 = 11.5 -> world x in
// [pos.x + 10, pos.x + 11.5]; offset 1, width 1.5 across width -> world y in [pos.y + 1, pos.y + 2.5].
// A v11 build stored that cut as from 'max' (its thickness ran the other way): unmigrated, the pocket would be
// at pos.z + [0, 0.25], the face away from the brace.
describe('a one-sided joint on an on-edge rail survives the v11 -> v12 load (fu 215, review focus 4)', () => {
  const rail = () => design(
    { name: 'Rail', at: [0, 20, 0], size: [24, 3.5, 0.75] },
    { name: 'Brace', at: [10, 21, 0.75], size: [1.5, 1.5, 10] });
  const joined = () => {
    const P = rail();
    const sites = findSites(P);
    return applyJoints(P, sites, sites.map((x) => ({ site: x.id, joint: 'dado' as const, depth: 0.25 }))).doc;
  };
  const asV11 = () => {
    const J = joined();
    const boards = J.boards.map((b) => (b.posture === 'on-edge'
      ? { ...b, cuts: b.cuts.map((c) => ({ ...c, from: c.from === 'min' ? 'max' as const : 'min' as const })) } : b));
    return { J, doc: { ...J, version: 11, boards, instances: [], definitions: [], shapes: [] } };
  };
  const inSolid = (b: FlatDocument['boards'][number], p: [number, number, number]) =>
    worldSolids(b).some((s) => [0, 1, 2].every((i) => p[i]! > s.min[i]! + 1e-9 && p[i]! < s.max[i]! - 1e-9));

  it('the rail is on-edge with one one-sided cut, stored differently in v11', () => {
    const { J, doc } = asV11();
    const r = J.boards.find((b) => b.name === 'Rail')!;
    expect(r.posture).toBe('on-edge');
    expect(r.cuts).toHaveLength(1);
    expect(r.cuts[0]).toMatchObject({ face: 'thickness', from: 'min', depth: 0.25, stopMin: 10, stopMax: 12.5 });
    expect(doc.boards.find((b) => b.name === 'Rail')!.cuts[0]!.from).toBe('max');
  });

  it('migrated, the pocket is on the +Z face (hand-derived world box), the gate passes, Refine accepts', () => {
    const { doc } = asV11();
    const migrated = migrateDocument(doc);
    const flat = flatDocument(migrated);
    const r = flat.boards.find((b) => b.name === 'Rail')!;
    const [px, py, pz] = r.position;
    const x = px! + 10.75; const y = py! + 1.75;
    expect(inSolid(r, [x, y, pz! + 0.625])).toBe(false);   // inside the pocket: z in [pz+.5, pz+.75]
    expect(inSolid(r, [x, y, pz! + 0.25])).toBe(true);     // below the pocket floor, still wood
    expect(inSolid(r, [px! + 5, y, pz! + 0.625])).toBe(true); // outside the pocket's length stops
    expect(inSolid(r, [x, py! + 0.5, pz! + 0.625])).toBe(true); // outside its width run
    // Every bound, 0.05in either side (fu 246): x [10, 11.5], y [1, 2.5], floor z = pz + 0.5.
    for (const [at, wood] of [
      [[px! + 9.95, y, pz! + 0.625], true], [[px! + 10.05, y, pz! + 0.625], false],
      [[px! + 11.45, y, pz! + 0.625], false], [[px! + 11.55, y, pz! + 0.625], true],
      [[x, py! + 0.95, pz! + 0.625], true], [[x, py! + 1.05, pz! + 0.625], false],
      [[x, py! + 2.45, pz! + 0.625], false], [[x, py! + 2.55, pz! + 0.625], true],
      [[x, y, pz! + 0.45], true], [[x, y, pz! + 0.55], false],
    ] as Array<[[number, number, number], boolean]>) expect(inSolid(r, at), at.join(',')).toBe(wood);
    expect('refused' in gateUnjoin(flat)).toBe(false);
    expect(plainForRefine(migrated)).toHaveProperty('plain');
  });
});

describe('gateUnjoin refusals (review focus 2)', () => {
  const bookcase = () => FIXTURES.find(([n]) => n === 'bookcase (cutlines)')![1]();
  const joinAll = (P: FlatDocument, pick: (s: Site) => boolean = () => true) => {
    const s = findSites(P);
    return applyJoints(P, s, s.map((x) => (pick(x) ? defaultChoice(x, P, s) : { site: x.id, joint: 'butt' as const }))).doc;
  };

  it('refuses a hand-added cut', () => {
    const J = joinAll(bookcase());
    const extra = structuredClone(J);
    const t = extra.boards.find((b) => b.name === 'Top')!;
    t.cuts.push({ id: 'hand', face: 'thickness', from: 'min', across: 'width', offset: 3, width: 0.5, depth: 0.25, stopMin: 0, stopMax: 0 });
    expect(gateUnjoin(extra)).toEqual({ refused: GATE_REFUSAL });
    // unjoin's own reason is internal and names the cut; the gate replaces it.
    const u = unjoin(extra);
    expect('refused' in u && u.refused.startsWith('unexplained cuts on Top')).toBe(true);
    // The whole reason after the readJoints split (fu 244): "part[min->max]" entries, the hand cut's
    // box among them. (It crosses the back rabbet, so the rabbet reads as unexplained too.)
    if (!('refused' in u)) throw new Error('expected a refusal');
    const box = String.raw`[-\d.e]+,[-\d.e]+,[-\d.e]+->[-\d.e]+,[-\d.e]+,[-\d.e]+`;
    expect(u.refused).toMatch(new RegExp(String.raw`^unexplained cuts on Top\[${box}\](, Top\[${box}\])*$`));
    const hb = cutBox(t, t.cuts.at(-1)!);
    expect(u.refused).toContain(`Top[${hb.min.join(',')}->${hb.max.join(',')}]`);
  });

  it('refuses a project joined twice, dados before rabbets', () => {
    const P = bookcase();
    const J1 = joinAll(P, (s) => s.kind === 'end-into-face');
    const J = joinAll(J1, (s) => s.kind === 'face-against-edge');
    expect(gateUnjoin(J)).toEqual({ refused: GATE_REFUSAL });
  });

  it('refuses a joined part resized by hand', () => {
    const J = structuredClone(joinAll(bookcase()));
    J.boards.find((b) => b.name === 'Shelf 1')!.length += 0.5;
    expect('refused' in gateUnjoin(J)).toBe(true);
  });

  it('accepts an unjoined design (nothing to explain)', () => {
    const r = gateUnjoin(bookcase());
    expect('refused' in r ? r.refused : null).toBeNull();
    if (!('refused' in r)) expect(r.joints).toEqual([]);
  });
});

describe('records', () => {
  it('key each joint by names, axis and side (review focus 5)', () => {
    const corner = FIXTURES.find(([n]) => n === 'corner leg, 2 rails')![1]();
    const r = roundTrip(corner, 'mortise-tenon')!;
    if ('refused' in r.g) throw new Error(r.g.refused);
    const keys = r.g.joints.map((j) => jointKey(j.enter, j.receive, j.axis, j.side));
    expect(new Set(keys).size).toBe(keys.length);
    expect(r.g.joints.every((j) => j.choice.joint === 'mortise-tenon' && typeof j.choice.tenonLength === 'number')).toBe(true);
  });

  it('carry only the sizes their kind uses, with no undefined keys', () => {
    for (const [name, f] of FIXTURES) for (const m of MODES) {
      const r = roundTrip(f(), m);
      if (!r || 'refused' in r.g) continue;
      for (const j of r.g.joints) expect(Object.values(j.choice).some((v) => v === undefined), `${name}/${m}`).toBe(false);
    }
  });

  it('keep two meetings of one pair apart by axis and by side (review focus 5)', () => {
    // Boxes touch on at most one face plane per pair, so no plain fixture has two
    // sites for one pair; the separation is pinned on the key itself.
    expect(jointKey('Rail', 'Leg', 0, 1)).toBe('Rail→Leg|0|1');
    expect(jointKey('Rail', 'Leg', 0, 1)).not.toBe(jointKey('Rail', 'Leg', 2, 1));
    expect(jointKey('Rail', 'Leg', 0, 1)).not.toBe(jointKey('Rail', 'Leg', 0, -1));
  });
});

describe('sameJoined', () => {
  it('can fail on a 1/16 nudge and on a cut depth', () => {
    const J = (() => { const P = FIXTURES[0][1](); const s = findSites(P); return applyJoints(P, s, s.map((x) => defaultChoice(x, P, s))).doc; })();
    expect(sameJoined(J, structuredClone(J))).toBe(true);
    const a = structuredClone(J); a.boards[1].position[0] += 1 / 16;
    expect(sameJoined(a, J)).toBe(false);
    const b = structuredClone(J); b.boards[0].cuts[0].depth += 1 / 16;
    expect(sameJoined(b, J)).toBe(false);
  });
});

describe('the gate compares numbers within GATE_TOLERANCE (refine-joined spec §3.2, final-review ruling)', () => {
  // Metric stock: none of these numbers is a binary fraction, so cut fields recomputed from world
  // coordinates come back off in the last bit. `exact` keeps designToDocument from snapping them.
  const mm = (v: number) => v / 25.4;
  const exactDesign = (...parts: P[]) => {
    const nums = new Set(parts.flatMap((p) => [...p.at, ...p.size]));
    return flatDocument(designToDocument({
      name: 'M', assemblies: [],
      parts: parts.map((p) => ({ name: p.name, role: '', material: p.material ?? 'oak', at: { x: p.at[0], y: p.at[1], z: p.at[2] }, size: { x: p.size[0], y: p.size[1], z: p.size[2] } })),
    }, { exact: nums }).doc);
  };
  const t = mm(18), H = mm(720), D = mm(300), W = mm(600), b = mm(6);
  const metric = () => exactDesign(
    { name: 'Left side', at: [0, 0, 0], size: [t, H, D] },
    { name: 'Right side', at: [W - t, 0, 0], size: [t, H, D] },
    { name: 'Top', at: [t, H - t, 0], size: [W - 2 * t, t, D] },
    { name: 'Bottom', at: [t, 0, 0], size: [W - 2 * t, t, D] },
    { name: 'Shelf', at: [t, 3.3 + mm(250), 0], size: [W - 2 * t, t, D] },
    { name: 'Back', at: [0, 0, -b], size: [W, H, b], material: 'plywood' },
  );
  const joinDefaults = (P: FlatDocument) => { const s = findSites(P); return applyJoints(P, s, s.map((x) => defaultChoice(x, P, s))).doc; };

  it('GATE_TOLERANCE is 1e-9in', () => {
    expect(GATE_TOLERANCE).toBe(1e-9);
  });

  it('the metric fixture really is metric, and joins something', () => {
    const P = metric();
    expect(P.boards.find((x) => x.name === 'Left side')!.thickness).toBe(18 / 25.4);
    expect(P.boards.find((x) => x.name === 'Back')!.thickness).toBe(6 / 25.4);
    expect(joinDefaults(P).boards.some((x) => x.cuts.length > 0)).toBe(true);
  });

  it('accepts a metric cabinet joined with the defaults', () => {
    const g = gateUnjoin(joinDefaults(metric()));
    expect('refused' in g ? g.refused : null).toBeNull();
    if (!('refused' in g)) expect(g.joints.length).toBeGreaterThan(0);
  });

  it('accepts a defaults-joined design moved +3.3in in y after joining', () => {
    for (const [name, f] of FIXTURES.filter(([n]) => n === 'bookcase (cutlines)' || n === 'corner leg, 2 rails' || n === 'rabbet: back on +Z, shelf')) {
      const J = structuredClone(joinDefaults(f()));
      for (const x of J.boards) x.position[1] += 3.3;
      const g = gateUnjoin(J);
      expect('refused' in g ? g.refused : null, name).toBeNull();
    }
  });

  it('accepts the metric cabinet moved +3.3in in y after joining', () => {
    const J = structuredClone(joinDefaults(metric()));
    for (const x of J.boards) x.position[1] += 3.3;
    const g = gateUnjoin(J);
    expect('refused' in g ? g.refused : null).toBeNull();
  });

  it('sameJoined passes a 1e-12 difference in a position, a size and a cut depth, and fails 1e-6 and 1/16', () => {
    const J = joinDefaults(FIXTURES[0][1]());
    const tweak = (f: (d: FlatDocument) => void) => { const d = structuredClone(J); f(d); return d; };
    const cutPart = J.boards.findIndex((x) => x.cuts.length > 0);
    // The expectations are written out, not derived from GATE_TOLERANCE, so a changed tolerance goes red.
    for (const [e, ok] of [[1e-12, true], [1e-6, false], [1 / 16, false]] as const) {
      expect(sameJoined(tweak((d) => { d.boards[1].position[0] += e; }), J), `position ${e}`).toBe(ok);
      expect(sameJoined(tweak((d) => { d.boards[1].length += e; }), J), `length ${e}`).toBe(ok);
      expect(sameJoined(tweak((d) => { d.boards[cutPart].cuts[0].depth += e; }), J), `cut depth ${e}`).toBe(ok);
      expect(sameJoined(tweak((d) => { d.boards[cutPart].cuts[0].offset += e; }), J), `cut offset ${e}`).toBe(ok);
    }
  });

  it('sameJoined stays exact on names and non-numeric cut fields', () => {
    const J = joinDefaults(FIXTURES[0][1]());
    const cutPart = J.boards.findIndex((x) => x.cuts.length > 0);
    const a = structuredClone(J); a.boards[0].name += ' ';
    expect(sameJoined(a, J)).toBe(false);
    const c = structuredClone(J); c.boards[cutPart].cuts[0].from = c.boards[cutPart].cuts[0].from === 'min' ? 'max' : 'min';
    expect(sameJoined(c, J)).toBe(false);
  });
});

describe('readJoints (repair-joints spec §2 step 3)', () => {
  it('agrees with unjoin wherever unjoin succeeds, with nothing unexplained', () => {
    const cases = allJoinedCases();
    expect(cases.length).toBeGreaterThan(0);
    for (const joined of cases) {
      const u = unjoin(joined); const r = readJoints(joined);
      if ('refused' in u || 'refused' in r) throw new Error('expected success');
      expect(r.unexplained).toEqual([]);
      expect(r.plain).toEqual(u.plain);
      expect(r.joints).toEqual(u.joints);
    }
  });
  it('names the hand-added cut by part and cut index instead of refusing', () => {
    const { flat, part, cut } = withHandCut();
    const r = readJoints(flat);
    if ('refused' in r) throw new Error('expected a read');
    expect(r.unexplained).toEqual([{ part, cut }]);
    expect(unjoin(flat)).toHaveProperty('refused');
  });
});

describe('readJoints — a grow joint needs exactly ONE pocket (R15, M3 U1/U2)', () => {
  it('a receiver with its pocket cut twice reads no joint there, and both copies are unexplained', () => {
    const joined = joinAllDefaults(bookcaseFixture());
    const clean = readJoints(joined); if ('refused' in clean) throw new Error('read');
    const j = clean.joints.find((x) => x.choice.joint === 'dado')!;
    expect(j).toBeDefined();
    const flat = structuredClone(joined);
    const r = flat.boards.findIndex((b) => b.name === j.receive);
    const before = flat.boards[r]!.cuts.length;
    // A second copy of every pocket in the receiver: each overlap now holds two.
    flat.boards[r]!.cuts.push(...flat.boards[r]!.cuts.map((c, i) => ({ ...c, id: `dup${i}` })));
    const read = readJoints(flat); if ('refused' in read) throw new Error('read');
    expect(read.joints.some((x) => x.enter === j.enter && x.receive === j.receive)).toBe(false);
    const mine = read.unexplained.filter((u) => u.part === r).map((u) => u.cut);
    expect(mine.length).toBe(2 * before);
  });
});

describe('rejoin', () => {
  const joinedWithJoints = () => joinAllDefaults(bookcaseFixture());
  it('reproduces a joined design from its read-back', () => {
    const joined = joinedWithJoints();
    const r = readJoints(joined); if ('refused' in r) throw new Error('read');
    expect(r.joints.length).toBeGreaterThan(0);
    expect(sameJoined(rejoin({ ...joined, boards: r.plain }, r.joints)!, joined)).toBe(true);
  });
  it('is null when a recorded joint has no site', () => {
    const joined = joinedWithJoints();
    const r = readJoints(joined); if ('refused' in r) throw new Error('read');
    expect(rejoin({ ...joined, boards: r.plain }, [{ ...r.joints[0]!, enter: 'Nobody' }])).toBeNull();
  });
});

describe('sameJoined — angle cuts', () => {
  it('sameJoined compares angle cuts (AI-tapers spec §5.4a; within GATE_TOLERANCE since fu 413)', () => {
    const flat = design({ name: 'Leg', at: [0, 0, 0], size: [1.75, 28, 1.75] });
    const t = { id: 'a', ...taperCut({ face: 'width', from: 'min', end: 'min', start: 20, amount: 0.5 }) };
    const a = { ...flat, boards: flat.boards.map((b, i) => (i === 0 ? { ...b, angleCuts: [t] } : b)) };
    const b = { ...flat, boards: flat.boards.map((x, i) => (i === 0 ? { ...x, angleCuts: [{ ...t, points: [[0, 0.5], [20.0625, 0]] as typeof t.points }] } : x)) };
    expect(sameJoined(a, a)).toBe(true);
    expect(sameJoined(a, b)).toBe(false);
    expect(sameJoined(a, flat)).toBe(false);
  });
});

describe('sameJoined — cut order is not geometry (fu 301)', () => {
  const flat = flatDocument(designToDocument({ name: 'T', assemblies: [], parts: [
    { name: 'P', role: '', material: 'oak', at: { x: 0, y: 0, z: 0 }, size: { x: 2, y: 20, z: 2 }, miters: [], bevels: [], chamfers: [], tapers: [] },
  ] }).doc);
  const base = { face: 'width' as const, from: 'max' as const, across: 'length' as const, offset: 0.5, width: 0.25, depth: 0.75, stopMin: 3, stopMax: 0.5 };
  const c1 = { id: 'c1', ...base };
  const c2 = { id: 'c2', ...base, face: 'thickness' as const };
  const withCuts = (cuts: Cut[]): FlatDocument => ({ ...flat, boards: flat.boards.map((b) => ({ ...b, cuts })) });
  it('is true for the same cuts in a different order', () => {
    expect(sameJoined(withCuts([c1, c2]), withCuts([{ ...c2, id: 'x' }, { ...c1, id: 'y' }]))).toBe(true);
  });
  it('is false for a different cut, a missing cut, or a repeated cut standing in for another', () => {
    expect(sameJoined(withCuts([c1, c2]), withCuts([c1, { ...c2, depth: 0.5 }]))).toBe(false);
    expect(sameJoined(withCuts([c1, c2]), withCuts([c1]))).toBe(false);
    expect(sameJoined(withCuts([c1, c2]), withCuts([c1, { ...c1, id: 'z' }]))).toBe(false);
  });
});

// Joinery-holes spec §4.5: hole rows are part of what the gate proves. Shelf-pin-like rows on the legs (clear of the
// aprons, which fill the top 5in) and a row on an apron measured from the end a dado grows.
describe('the gate compares holes (joinery-holes spec §4.5)', () => {
  const pin = (id: string, o: Partial<HoleRow> = {}): HoleRow => ({ id, face: 'thickness', from: 'min', diameter: 0.25, depth: 0.25,
    along: 'length', alongFrom: 'min', station: 10, count: 3, pitch: 1.5, acrossFrom: 'min', inset: 0.5, ...o });
  const holedTable = () => {
    const flat = flatDocument(designToDocument(SHAKER_TABLE_JSON as never, { centre: false }).doc);
    return { ...flat, boards: flat.boards.map((b) => (b.name.startsWith('Leg') ? { ...b, holes: [pin('p')] }
      : b.name === 'Apron F' ? { ...b, holes: [pin('a', { station: 3, count: 1, pitch: 0, inset: 1 })] } : b)) };
  };
  const joinedTable = () => {
    const P = holedTable();
    const sites = findSites(P);
    return { P, J: applyJoints(P, sites, sites.map((s) => defaultChoice(s, P, sites))).doc };
  };

  it('gateUnjoin passes a joined project with holes', () => {
    const { P, J } = joinedTable();
    expect(J.boards.some((b) => b.cuts.length > 0)).toBe(true);
    expect('refused' in gateUnjoin(J)).toBe(false);
    const u = gateUnjoin(J);
    if ('refused' in u) throw new Error(u.refused);
    // The plain parts carry the rows as the input had them (the read-back is the exact inverse of the re-anchoring).
    u.plain.forEach((b, i) => expect(sameHoles(b.holes, P.boards[i]!.holes), b.name).toBe(true));
  });

  it('sameJoined refuses when a hole moved after joining', () => {
    const { J } = joinedTable();
    const moved = (f: (r: HoleRow) => HoleRow): FlatDocument => ({ ...J, boards: J.boards.map((b) => (b.name === 'Leg FL' ? { ...b, holes: b.holes.map(f) } : b)) });
    expect(sameJoined(J, J)).toBe(true);
    expect(sameJoined(J, moved((r) => ({ ...r, station: r.station + 1e-3 })))).toBe(false);
    expect(sameJoined(J, moved((r) => ({ ...r, id: 'other' })))).toBe(true);
  });
});

describe('sameHoles', () => {
  const r: HoleRow = { id: 'a', face: 'width', from: 'max', diameter: 0.25, depth: 'through', along: 'length', alongFrom: 'min', station: 2, count: 2, pitch: 1, acrossFrom: 'min', inset: 1 };
  it('ignores ids, takes numbers within tolerance, and compares every other field exactly', () => {
    expect(sameHoles([r], [{ ...r, id: 'b' }])).toBe(true);
    expect(sameHoles([r], [{ ...r, station: r.station + GATE_TOLERANCE / 2 }])).toBe(true);
    expect(sameHoles([r], [{ ...r, station: r.station + 1e-6 }])).toBe(false);
    expect(sameHoles([r], [{ ...r, face: 'thickness' }])).toBe(false);
    expect(sameHoles([r], [{ ...r, alongFrom: 'max' }])).toBe(false);
    expect(sameHoles([r], [{ ...r, count: 3 }])).toBe(false);
  });
  it("'through' is only equal to 'through'", () => {
    expect(sameHoles([r], [{ ...r, depth: 5 }])).toBe(false);
    expect(sameHoles([{ ...r, depth: 5 }], [r])).toBe(false);
    expect(sameHoles([r], [{ ...r }])).toBe(true);
  });
  it('compares in stored order and by length', () => {
    const s = { ...r, id: 's', station: 4 };
    expect(sameHoles([r, s], [s, r])).toBe(false);
    expect(sameHoles([r], [r, s])).toBe(false);
    expect(sameHoles([], [])).toBe(true);
  });
});

// Joinery-curves spec §5: curves and profiles are part of what the gate proves (inv 40: walked off CURVE_KEYS / PROFILE_KEYS).
describe('the gate compares curves and profiles (joinery-curves spec §5)', () => {
  const roundover = (id: string, at?: number): ProfileCut => ({ id, face: 'max', kind: 'roundover', size: 0.25, fillet: 0, facing: 'face',
    run: at === undefined ? { start: { side: { across: 'width', from: 'min' }, through: 'min' }, end: { side: { across: 'width', from: 'min' }, through: 'max' } }
      : { start: { side: { across: 'width', from: 'min' }, from: 'min', at }, end: { side: { across: 'width', from: 'min' }, through: 'max' } } });
  const archOf = (id: string): CurveCut => ({ id, ...archCurve({ through: 'thickness', along: 'length', side: 'min', from: 'min', start: 3, span: 6, rise: 0.5 }) });
  const curvedTable = () => {
    const flat = flatDocument(designToDocument(SHAKER_TABLE_JSON as never, { centre: false }).doc);
    return { ...flat, boards: flat.boards.map((b) => (b.name.startsWith('Leg') ? { ...b, profiles: [roundover('r')] }
      : b.name.startsWith('Apron') ? { ...b, curves: [archOf('a')] } : b)) };
  };
  const joinedTable = () => {
    const P = curvedTable();
    const sites = findSites(P);
    return { P, J: applyJoints(P, sites, sites.map((s) => defaultChoice(s, P, sites))).doc };
  };

  it('gateUnjoin passes a joined project with curves and profiles', () => {
    const { P, J } = joinedTable();
    expect(J.boards.some((b) => b.cuts.length > 0)).toBe(true);
    const u = gateUnjoin(J);
    if ('refused' in u) throw new Error(u.refused);
    u.plain.forEach((b, i) => {
      expect(sameCurves(b.curves, P.boards[i]!.curves), b.name).toBe(true);
      expect(sameProfiles(b.profiles, P.boards[i]!.profiles), b.name).toBe(true);
    });
    expect(u.plain.some((b) => b.curves.length > 0) && u.plain.some((b) => b.profiles.length > 0)).toBe(true);
  });

  it('sameJoined fails when a curve or profile moved after joining', () => {
    const { J } = joinedTable();
    const withCurve = (f: (c: CurveCut) => CurveCut): FlatDocument => ({ ...J, boards: J.boards.map((b) => (b.name === 'Apron F' ? { ...b, curves: b.curves.map(f) } : b)) });
    const shifted = (d: number) => (c: CurveCut): CurveCut => ({ ...c, start: [c.start[0] + d, c.start[1]] });
    expect(sameJoined(J, J)).toBe(true);
    expect(sameJoined(J, withCurve(shifted(1e-3)))).toBe(false);
    expect(sameJoined(J, withCurve(shifted(1e-10)))).toBe(true);
    const segMoved = (c: CurveCut): CurveCut => ({ ...c, segments: c.segments.map((g, i) => (i === 0 ? { ...g, to: [g.to[0] + 1e-3, g.to[1]] as [number, number] } : g)) });
    expect(sameJoined(J, withCurve(segMoved))).toBe(false);
    expect(sameJoined(J, withCurve((c) => ({ ...c, id: 'other' })))).toBe(true);
    // A station run: Leg FL gets a stopped profile, then its `at` moves.
    const staged = (at: number): FlatDocument => ({ ...J, boards: J.boards.map((b) => (b.name === 'Leg FL' ? { ...b, profiles: [roundover('s', at)] } : b)) });
    expect(sameJoined(staged(2), staged(2 + 1e-10))).toBe(true);
    expect(sameJoined(staged(2), staged(2 + 1e-3))).toBe(false);
    expect(sameJoined(J, staged(2))).toBe(false);
  });

  it('a metric curve coordinate stored from max round-trips through the gate', () => {
    const base = flatDocument(designToDocument(SHAKER_TABLE_JSON as never, { centre: false }).doc);
    const mm = 127 / 25.4;
    const P = { ...base, boards: base.boards.map((b) => (b.name === 'Apron F'
      ? { ...b, curves: (['min', 'max'] as const).map((from) => ({ id: from, ...archCurve({ through: 'thickness', along: 'length', side: 'min', from, start: mm, span: 6, rise: 0.5 }) })) } : b)) };
    const sites = findSites(P);
    const J = applyJoints(P, sites, sites.map((s) => (s.enter === P.boards.findIndex((b) => b.name === 'Apron F') && s.receive !== s.enter
      ? { site: s.id, joint: 'mortise-tenon' as const, tenonLength: 1.25 } : defaultChoice(s, P, sites)))).doc;
    expect('refused' in gateUnjoin(J)).toBe(false);
  });
});

describe('sameCurves / sameProfiles', () => {
  const arch: CurveCut = { id: 'a', through: 'thickness', uFrom: 'min', vFrom: 'min', start: [3, 0], segments: [{ type: 'arc', to: [9, 0], side: 'left', rise: 1 }, { type: 'line', to: [3, 0] }] };
  it('curves: ids ignored, numbers within tolerance, structure exact', () => {
    expect(sameCurves([arch], [{ ...arch, id: 'b' }])).toBe(true);
    expect(sameCurves([arch], [{ ...arch, segments: [{ type: 'arc', to: [9 + 1e-10, 0], side: 'left', rise: 1 }, arch.segments[1]!] }])).toBe(true);
    expect(sameCurves([arch], [{ ...arch, segments: [{ type: 'arc', to: [9.001, 0], side: 'left', rise: 1 }, arch.segments[1]!] }])).toBe(false);
    expect(sameCurves([arch], [{ ...arch, segments: [{ type: 'arc', to: [9, 0], side: 'left', radius: 1 } as never, arch.segments[1]!] }])).toBe(false);
    expect(sameCurves([arch], [{ ...arch, segments: [arch.segments[0]!] }])).toBe(false);
    expect(sameCurves([arch], [])).toBe(false);
  });
  it('profiles: a through end differs from a station end', () => {
    const p: ProfileCut = { id: 'p', face: 'max', kind: 'roundover', size: 0.25, fillet: 0, facing: 'face', run: { loop: true } };
    const e = { side: { across: 'width', from: 'min' } } as const;
    const a = { ...p, run: { start: { ...e, through: 'min' }, end: { ...e, through: 'max' } } } as ProfileCut;
    const b = { ...p, run: { start: { ...e, from: 'min', at: 1 }, end: { ...e, through: 'max' } } } as ProfileCut;
    expect(sameProfiles([a], [{ ...a, id: 'z' }])).toBe(true);
    expect(sameProfiles([a], [b])).toBe(false);
    expect(sameProfiles([p], [a])).toBe(false);
  });
});

// Joinery-features chunk 3 (§4.5): bands are part of what the gate proves. They store no number, so they compare exactly.
describe('the gate compares bands (joinery-features chunk 3)', () => {
  const edge = { across: 'width', from: 'min' } as const;
  const bandedRail = () => {
    const d = flatDocument(designToDocument({ name: 'T', parts: [
      { name: 'Leg', material: 'oak', at: { x: 0, y: 0, z: 0 }, size: { x: 1.75, y: 28, z: 1.75 } },
      { name: 'Rail', material: 'oak', at: { x: 1.75, y: 23.5, z: 0.5 }, size: { x: 18, y: 3.5, z: 0.75 } },
    ] }, { centre: false }).doc);
    return { ...d, boards: d.boards.map((b) => (b.name === 'Rail' ? { ...b, bands: [{ side: edge, type: 'band-iron-on' }], cornerRule: 'ends' as const } : b)) };
  };
  const joinedRail = () => {
    const P = bandedRail();
    const sites = findSites(P);
    return { P, J: applyJoints(P, sites, sites.map((s) => defaultChoice(s, P, sites))).doc };
  };
  const onRail = (d: FlatDocument, f: (b: FlatDocument['boards'][number]) => Partial<FlatDocument['boards'][number]>): FlatDocument =>
    ({ ...d, boards: d.boards.map((b) => (b.name === 'Rail' ? { ...b, ...f(b) } : b)) });

  it('a joined banded project (the tenoned taped rail) passes the gate, its plain parts\' bands equal the input\'s', () => {
    const { P, J } = joinedRail();
    expect(J.boards.find((b) => b.name === 'Rail')!.cuts.length + J.boards.find((b) => b.name === 'Leg')!.cuts.length).toBeGreaterThan(0);
    const u = gateUnjoin(J);
    if ('refused' in u) throw new Error(u.refused);
    u.plain.forEach((b, i) => {
      expect(b.bands, b.name).toEqual(P.boards[i]!.bands);
      expect(b.cornerRule, b.name).toBe(P.boards[i]!.cornerRule);
    });
    expect(u.plain.some((b) => b.bands.length > 0)).toBe(true);
  });
  it('sameJoined is false when a band\'s side flipped', () => {
    const { J } = joinedRail();
    expect(sameJoined(J, J)).toBe(true);
    expect(sameJoined(J, onRail(J, (b) => ({ bands: b.bands.map((x) => ({ ...x, side: { ...x.side, from: 'max' as const } })) })))).toBe(false);
  });
  it('sameJoined is false when a band\'s type changed', () => {
    const { J } = joinedRail();
    expect(sameJoined(J, onRail(J, (b) => ({ bands: b.bands.map((x) => ({ ...x, type: 'other' })) })))).toBe(false);
  });
  it('sameJoined is false when cornerRule changed', () => {
    const { J } = joinedRail();
    expect(sameJoined(J, onRail(J, () => ({ cornerRule: 'mitre' as const })))).toBe(false);
  });
  it('sameJoined is false when a band was dropped', () => {
    const { J } = joinedRail();
    expect(sameJoined(J, onRail(J, () => ({ bands: [] })))).toBe(false);
  });
});

describe('fu 413: the gate compares angle cuts within GATE_TOLERANCE', () => {
  // A rail tapered from its leg end, joined with a METRIC tenon length (a model's choice): `rebaseAngleCuts` adds the length
  // and `readJoints` takes off the length it READS from the geometry, a few ulps from it, so the round trip is identity only
  // to the last bit. The exact clause refused 231 of 2,886 such rails (measured 2026-12-09); three of them, in mm:
  const cases = [
    { start: 442, leg: 51, rail: 431, tl: 28 },
    { start: 507, leg: 43, rail: 361, tl: 17 },
    { start: 550, leg: 32, rail: 446, tl: 18 },
  ].map((c) => ({ leg: c.leg / 25.4, rail: c.rail / 25.4, start: Math.min(c.start / 25.4, c.rail / 25.4 - 0.1), tl: c.tl / 25.4 }));
  const joinedOf = ({ leg, rail, start, tl }: (typeof cases)[number]) => {
    const base = design({ name: 'Leg', at: [0, 0, 0], size: [leg, 28, leg] }, { name: 'Rail', at: [leg, 23.5, 0.5], size: [rail, 3, 0.75] });
    const flat: FlatDocument = { ...base, boards: base.boards.map((b) => (b.name !== 'Rail' ? b
      : { ...b, angleCuts: [{ id: 't1', ...taperCut({ face: 'width', from: 'min', end: 'min', start, amount: 0.5 }) }] })) };
    const s = findSites(flat);
    return applyJoints(flat, s, s.map((x) => ({ ...defaultChoice(x, flat, s), tenonLength: tl }))).doc;
  };
  it.each(cases)('a rail whose taper rounds through the read-back still proves (%#)', (c) => {
    const joined = joinedOf(c);
    expect(joined.boards.find((b) => b.name === 'Rail')!.cuts.length).toBeGreaterThan(0);
    const r = readJoints(joined); if ('refused' in r) throw new Error('read');
    const again = rejoin({ ...joined, boards: r.plain }, r.joints)!;
    const [p, q] = [joined, again].map((d) => d.boards.find((b) => b.name === 'Rail')!.angleCuts[0]!);
    // The fixture really rounds: the exact clause would refuse it.
    expect(sameAngleCut(p!, q!)).toBe(false);
    expect('refused' in gateUnjoin(joined)).toBe(false);
  });
  it('sameJoined: an ulp off still matches; a genuinely moved angle cut (1/16in), another kind or count does not', () => {
    const flat = design({ name: 'Leg', at: [0, 0, 0], size: [1.75, 28, 1.75] });
    const t = { id: 'a', ...taperCut({ face: 'width', from: 'min', end: 'min', start: 20, amount: 0.5 }) };
    const withCuts = (angleCuts: AngleCut[]): FlatDocument => ({ ...flat, boards: flat.boards.map((b) => ({ ...b, angleCuts })) });
    expect(sameJoined(withCuts([t]), withCuts([{ ...t, id: 'b', points: [[0, 0.5], [20 + 1e-12, 0]] }]))).toBe(true);
    expect(sameJoined(withCuts([t]), withCuts([{ ...t, points: [[0, 0.5], [20.0625, 0]] }]))).toBe(false);
    expect(sameJoined(withCuts([t]), withCuts([{ ...t, kind: 'chamfer' }]))).toBe(false);
    expect(sameJoined(withCuts([t]), withCuts([]))).toBe(false);
  });
});
