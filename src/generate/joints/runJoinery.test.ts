import { worldParts } from '../../document/tree';
import { describe, expect, it, vi } from 'vitest';
import { designToDocument } from '../../document/generated';
import type { Board, FlatDocument, SloydDocument } from '../../document/document';
import { flatDocument, groupItems, migrateDocument, sharedOf } from '../../document/document';
import { LlmError } from '../../llm/types';
import type { LlmClient, LlmResult } from '../../llm/types';
import { MAX_REPAIRS, joineryEstimateUsd, problemKey, runJoinery } from '../run';
import { JOINERY_PROMPT, JOINT_SCHEMA } from './choose';
import { createHash } from 'node:crypto';
import type { HoleRow } from '../../document/types';
import { applyJoints } from './recipes';
import { findSites, jointKey } from './sites';
import { defaultChoice, validChoice } from './choose';
import { checkDesign } from '../../document/designCheck';
import { taperCut } from '../../document/angleCuts';
import { axisDimensions, axisFrame, endFacing, fromWorldOffset } from '../../document/geometry';
import type { AngleCut, CurveCut, ProfileCut, ProfileSide } from '../../document/types';
import { applyLooseTenons, looseTenonPlan } from '../../document/looseTenonPlan';
import { looseTenonJoints } from '../../document/looseTenons';
import { LOOSE_AUTO } from './alreadyJoined';

// Pass-through (fu 905 r2 D4): a test reads which document the checks were run on.
vi.mock('../../document/designCheck', async (orig) => {
  const a = await orig<typeof import('../../document/designCheck')>();
  return { ...a, checkDesign: vi.fn(a.checkDesign) };
});
vi.mock('./recipes', async (orig) => {
  const a = await orig<typeof import('./recipes')>();
  return { ...a, applyJoints: vi.fn(a.applyJoints) };
});

type P = { name: string; at: [number, number, number]; size: [number, number, number] };
const design = (...parts: P[]) => flatDocument(designToDocument({
  name: 'T',
  parts: parts.map((p) => ({ name: p.name, material: 'oak', at: { x: p.at[0], y: p.at[1], z: p.at[2] }, size: { x: p.size[0], y: p.size[1], z: p.size[2] } })),
}).doc);
const usage = { inputTokens: 10, outputTokens: 5, cacheReadTokens: 0, cacheWriteTokens: 0 };
const client = (...answers: (unknown | Error)[]): LlmClient => {
  let i = 0;
  return {
    complete: vi.fn(async (): Promise<LlmResult> => {
      const a = answers[Math.min(i++, answers.length - 1)];
      if (a instanceof Error) throw a;
      return { json: a, assistantTurn: { n: i }, usage };
    }),
    userTurn: (t) => t,
    estimateCostUsd: () => 0.01,
  };
};
const CORNER = design(
  { name: 'Leg', at: [0, 0, 0], size: [1.75, 28, 1.75] },
  { name: 'Rail X', at: [1.75, 23.5, 0.5], size: [18, 3, 0.75] },
  { name: 'Rail Z', at: [0.5, 23.5, 1.75], size: [0.75, 3, 18] },
);
const RAILED = design(
  { name: 'Leg A', at: [0, 0, 0], size: [1.75, 28, 1.75] },
  { name: 'Leg B', at: [19.75, 0, 0], size: [1.75, 28, 1.75] },
  { name: 'Rail', at: [1.75, 23.5, 0.5], size: [18, 3, 0.75] },
  { name: 'Spare', at: [1.75, 23.5, 10], size: [18, 3, 0.75] },
  { name: 'Spare 2', at: [1.75, 23.5, 20], size: [18, 3, 0.75] },
);
const run = (c: LlmClient, d: SloydDocument = CORNER) => runJoinery(c, d, new AbortController().signal, () => {});
const ids = findSites(CORNER).map((s) => s.id);
const long = { joints: ids.map((site) => ({ site, joint: 'mortise-tenon', tenonLength: 1.25 })) };
const short = { joints: ids.map((site) => ({ site, joint: 'mortise-tenon', tenonLength: 0.5 })) };

describe('runJoinery', () => {
  it('the joined result keeps the project\'s custom materials (custom materials spec §6)', async () => {
    const ash = { id: 'm-s-ash1', label: 'Ash', color: '#d8c8a8', kind: 'solid' as const };
    const doc = migrateDocument({ ...CORNER, materials: [ash], boards: CORNER.boards.map((b) => ({ ...b, material: 'm-s-ash1' })) });
    expect(doc.materials).toEqual([ash]);
    const out = await run(client(short), doc);
    if ('refused' in out || 'noSites' in out) throw new Error('expected a join');
    expect(flatDocument(out.result.doc).boards.some((b) => b.cuts.length > 0)).toBe(true);
    expect(out.result.doc.boards.map((b) => (b as Board).material)).toEqual(['m-s-ash1', 'm-s-ash1', 'm-s-ash1']);
    expect(out.result.doc.materials).toEqual([ash]);
  });

  it('the joined result keeps a metric project\'s units (metric-display spec)', async () => {
    const doc = migrateDocument({ ...CORNER, units: { display: 'metric-mm', precision: 16 } });
    expect(doc.units.display).toBe('metric-mm');
    const out = await run(client(short), doc);
    if ('refused' in out || 'noSites' in out) throw new Error('expected a join');
    expect(flatDocument(out.result.doc).boards.some((b) => b.cuts.length > 0)).toBe(true);
    expect(out.result.doc.units).toEqual({ display: 'metric-mm', precision: 16 });
  });

  it('repairs a tenon collision: the second answer clears it', async () => {
    const c = client(long, short);
    const out = await run(c);
    if ('noSites' in out || 'refused' in out) throw new Error('expected sites');
    expect(c.complete).toHaveBeenCalledTimes(2);
    expect(out.violations).toEqual([]);
    expect(out.fallback).toBeUndefined();
  });

  it('makes no call when there are no sites', async () => {
    const c = client(long);
    const out = await run(c, design({ name: 'Lone', at: [0, 0, 0], size: [10, 1, 10] }));
    expect(out).toEqual({ noSites: true });
    expect(c.complete).not.toHaveBeenCalled();
  });

  it('builds the defaults when the FIRST call fails, and says why', async () => {
    const out = await run(client(new LlmError('overloaded', 'Overloaded.')));
    if ('noSites' in out || 'refused' in out) throw new Error('expected sites');
    expect(out.fallback).toBe('Overloaded.');
    expect(out.result.applied.map((a) => a.joint)).toEqual(['mortise-tenon', 'mortise-tenon']);
  });

  it('a rejected key throws and builds nothing', async () => {
    await expect(run(client(new LlmError('auth', 'API key was rejected')))).rejects.toMatchObject({ kind: 'auth' });
  });

  it('counts only problems the joinery introduced', async () => {
    const d = design(
      { name: 'Leg', at: [0, 0, 0], size: [1.75, 28, 1.75] },
      { name: 'Rail', at: [1.75, 23.5, 0.5], size: [18, 3, 0.75] },
      { name: 'Float', at: [50, 40, 0], size: [5, 1, 5] },
    );
    const site = findSites(d)[0].id;
    const c = client({ joints: [{ site, joint: 'mortise-tenon', tenonLength: 1 }] });
    const out = await run(c, d);
    if ('noSites' in out || 'refused' in out) throw new Error('expected sites');
    expect(c.complete).toHaveBeenCalledTimes(1);
    expect(out.violations).toEqual([]);
    expect(out.preexisting.map((v) => v.parts)).toContainEqual(['Float']);
  });

  it('a metric project\'s preexisting fault carries its mm copy (fu 355)', async () => {
    const d = { ...design(
      { name: 'Leg', at: [0, 0, 0], size: [1.75, 28, 1.75] },
      { name: 'Rail', at: [1.75, 23.5, 0.5], size: [18, 3, 0.75] },
      { name: 'Float', at: [50, 40, 0], size: [5, 1, 5] },
    ), units: { display: 'metric-mm' as const, precision: 16 } };
    const site = findSites(d)[0].id;
    const out = await run(client({ joints: [{ site, joint: 'mortise-tenon', tenonLength: 1 }] }), d);
    if ('noSites' in out || 'refused' in out) throw new Error('expected sites');
    const float = out.preexisting.find((v) => v.parts[0] === 'Float')!;
    expect(float.message).toMatch(/\d(\.\d+)?in away\.$/);
    expect(float.shown).toMatch(/\d mm away\.$/);
  });

  it.each(['cancelled', 'auth'] as const)('%s after a usable attempt still rejects', async (kind) => {
    await expect(run(client(long, new LlmError(kind, 'x')))).rejects.toMatchObject({ kind });
  });

  it('our own bug is not reported as a model failure', async () => {
    vi.mocked(applyJoints).mockImplementationOnce(() => { throw new Error('boom'); });
    await expect(run(client(long))).rejects.toThrow('boom');
  });

  it('keeps the usage spent before the failure when it falls back', async () => {
    const out = await run(client(null, new LlmError('overloaded', 'busy')));
    if ('noSites' in out || 'refused' in out) throw new Error('expected sites');
    expect(out.fallback).toBe('busy');
    expect(out.usage.inputTokens).toBe(10);
  });

  describe('links (linking spec 3.5)', () => {
    // Links are shapes (components spec §3.2): the named parts become users of one shape 'L'.
    const linked = (names: string[], d = RAILED): SloydDocument => {
      const first = worldParts(d).find((b) => names.includes(b.name))!;
      return {
        ...d,
        shapes: [{ id: 'L', ...sharedOf(first) }],
        boards: worldParts(d).map((b) => (names.includes(b.name)
          ? { id: b.id, name: b.name, position: b.position, rotation: b.rotation, shape: 'L' } : b)),
      };
    };
    const railedIds = findSites(RAILED).map((s) => s.id);
    const railed = { joints: railedIds.map((site) => ({ site, joint: 'mortise-tenon', tenonLength: 0.5 })) };

    // Follow-up 223 CLOSED (components spec §5): linked legs whose mortises come
    // out identical stay ONE shape. Each leg here has its rail on the same side,
    // at the same height, so the two mortises are the same cut in each leg's frame.
    const TWIN = design(
      { name: 'Leg A', at: [0, 0, 0], size: [1.75, 28, 1.75] },
      { name: 'Rail A', at: [1.75, 23.5, 0.5], size: [18, 3, 0.75] },
      { name: 'Leg B', at: [30, 0, 0], size: [1.75, 28, 1.75] },
      { name: 'Rail B', at: [31.75, 23.5, 0.5], size: [18, 3, 0.75] },
    );
    it('two linked legs joinery cuts identically stay ONE shape, sharing cut ids (follow-up 223)', async () => {
      const twinned = { joints: findSites(TWIN).map((site) => ({ site: site.id, joint: 'mortise-tenon', tenonLength: 0.5 })) };
      const out = await run(client(twinned), linked(['Leg A', 'Leg B'], TWIN));
      if ('noSites' in out || 'refused' in out) throw new Error('expected sites');
      const legs = worldParts(out.result.doc).filter((b) => b.name.startsWith('Leg'));
      expect(legs.length).toBe(2);
      expect(legs[0]!.cuts.length).toBeGreaterThan(0);
      expect(legs[0]!.shape).toBeDefined();
      expect(legs[1]!.shape).toBe(legs[0]!.shape);
      expect(legs[1]!.cuts.map((c) => c.id)).toEqual(legs[0]!.cuts.map((c) => c.id));
      expect(out.result.doc.shapes).toHaveLength(1);
    });

    it('two linked legs joinery cuts on different faces come out unlinked', async () => {
      const out = await run(client(railed), linked(['Leg A', 'Leg B']));
      if ('noSites' in out || 'refused' in out) throw new Error('expected sites');
      const legs = worldParts(out.result.doc).filter((b) => b.name.startsWith('Leg'));
      expect(legs.length).toBe(2);
      for (const l of legs) expect('shape' in l).toBe(false);
    });

    // Joinery-holes spec §4.5: the Shape carries the hole row (holes are a SHARED field, inv 45), so a join that cuts only
    // ONE user must split it. The real run path, as the angle-cut sibling goes: a scripted answer tenons Leg A only.
    const onlyLegA = async (shared: Partial<Board>): Promise<{ doc: SloydDocument; out: SloydDocument }> => {
      const d = linked(['Leg A', 'Leg B']);
      const withShared: SloydDocument = { ...d, shapes: d.shapes.map((sh) => ({ ...sh, ...shared })) };
      const flat = flatDocument(withShared);
      const sites = findSites(flat);
      const legA = flat.boards.findIndex((b) => b.name === 'Leg A');
      const answer = { joints: sites.map((s) => (s.receive === legA ? { site: s.id, joint: 'mortise-tenon', tenonLength: 0.5 } : { site: s.id, joint: 'butt' })) };
      const res = await run(client(answer), withShared);
      if ('noSites' in res || 'refused' in res) throw new Error('expected sites');
      return { doc: withShared, out: res.result.doc };
    };
    const HOLES = [{ id: 'h1', face: 'width' as const, from: 'max' as const, diameter: 0.25, depth: 0.5, along: 'length' as const, alongFrom: 'min' as const, station: 10, count: 1, pitch: 0, acrossFrom: 'min' as const, inset: 0.875 }];

    it('two parts on one shape with an angle cut: only one tenoned unlinks the pair (the fixture the hole case follows)', async () => {
      const { out } = await onlyLegA({ angleCuts: [{ id: 'a1', kind: 'taper', face: 'width', from: 'min', along: 'length', alongFrom: 'min', points: [[0, 0.5], [3, 0]] }] });
      const legs = worldParts(out).filter((b) => b.name.startsWith('Leg'));
      expect(legs.map((l) => l.angleCuts.length)).toEqual([1, 1]);
      expect(out.shapes).toHaveLength(0); // the cut differs, so neither user keeps the shape (a one-user shape dissolves, inv 45)
    });

    it('two parts on one shape with a hole row: only one tenoned', async () => {
      const { doc, out } = await onlyLegA({ holes: HOLES });
      const legs = (d: SloydDocument) => worldParts(d).filter((b) => b.name.startsWith('Leg'));
      expect(legs(out).filter((l) => l.cuts.length > 0).map((l) => l.name)).toEqual(['Leg A']);
      // Every hole row is where it was: joinery grew only Leg A across its width, and the row is measured from the min end.
      expect(legs(out).map((l) => l.holes)).toEqual(legs(doc).map((l) => l.holes));
      expect(legs(out).map((l) => l.holes.length)).toEqual([1, 1]);
      expect(legs(out).map((l) => l.position)).toEqual(legs(doc).map((l) => l.position));
      expect(out.shapes).toHaveLength(0); // the cut differs, so neither user keeps the shape (a one-user shape dissolves, inv 45)
    });

    // Joinery-curves chunk 2 (Task 2's case, moved here): the Shape carries the arch (curves are a SHARED field, inv 45),
    // so tenoning ONE entering rail must split it. The arch is measured from the min end, the end Rail A's tenon grows.
    it('two rails on one shape with an arch: only Rail A tenoned', async () => {
      const arch: CurveCut = { id: 'c1', through: 'thickness', uFrom: 'min', vFrom: 'min', start: [3, 0], segments: [{ type: 'arc', to: [15, 0], side: 'left', rise: 1.25 }, { type: 'line', to: [3, 0] }] };
      const d = linked(['Rail A', 'Rail B'], TWIN);
      const withArch: SloydDocument = { ...d, shapes: d.shapes.map((sh) => ({ ...sh, curves: [arch] })) };
      const flat = flatDocument(withArch);
      const railA = flat.boards.findIndex((b) => b.name === 'Rail A');
      const answer = { joints: findSites(flat).map((s) => (s.enter === railA ? { site: s.id, joint: 'mortise-tenon', tenonLength: 0.5 } : { site: s.id, joint: 'butt' })) };
      const res = await run(client(answer), withArch);
      if ('noSites' in res || 'refused' in res) throw new Error('expected sites');
      const rails = (x: SloydDocument) => worldParts(x).filter((b) => b.name.startsWith('Rail'));
      const out = res.result.doc;
      const [a0, b0] = rails(withArch) as [Board, Board];
      const [a1, b1] = rails(out) as [Board, Board];
      expect(a1.length).toBeCloseTo(18.5, 9); // only Rail A grew (its tenon), at its min end
      expect(b1.length).toBe(18);
      // Rail A's arch is where it was in world space: the min end moved by the growth, the stored station by the same.
      const start = (b: Board) => b.position[0] + b.curves[0]!.start[0];
      const arcTo = (b: Board) => b.position[0] + (b.curves[0]!.segments[0] as { to: [number, number] }).to[0];
      expect(start(a1)).toBeCloseTo(start(a0), 9);
      expect(arcTo(a1)).toBeCloseTo(arcTo(a0), 9);
      expect(a1.curves[0]).toEqual({ ...arch, start: [3.5, 0], segments: [{ type: 'arc', to: [15.5, 0], side: 'left', rise: 1.25 }, { type: 'line', to: [3.5, 0] }] });
      expect(b1.curves).toEqual(b0.curves);
      expect(b1.position).toEqual(b0.position);
      expect(out.shapes).toHaveLength(0); // the arch differs, so neither user keeps the shape (a one-user shape dissolves, inv 45)
    });

    // Joinery-features chunk 3 (§4.5): the Shape carries the band (bands are a SHARED field, inv 45), so tenoning ONE rail
    // splits it, and both stored results keep the band.
    it('two rails on one shape with a band: only Rail A tenoned, both keep the band', async () => {
      const band = { side: { across: 'width' as const, from: 'min' as const }, type: 'band-iron-on' };
      const d = linked(['Rail A', 'Rail B'], TWIN);
      const withBand: SloydDocument = { ...d, shapes: d.shapes.map((sh) => ({ ...sh, bands: [band], cornerRule: 'ends' as const })) };
      const flat = flatDocument(withBand);
      expect(flat.boards.filter((b) => b.name.startsWith('Rail')).map((b) => b.bands)).toEqual([[band], [band]]);
      const railA = flat.boards.findIndex((b) => b.name === 'Rail A');
      const answer = { joints: findSites(flat).map((s) => (s.enter === railA ? { site: s.id, joint: 'mortise-tenon', tenonLength: 0.5 } : { site: s.id, joint: 'butt' })) };
      const c = client(answer);
      const res = await run(c, withBand);
      if ('noSites' in res || 'refused' in res) throw new Error('expected sites');
      expect(c.complete).toHaveBeenCalledTimes(1);
      const rails = (x: SloydDocument) => worldParts(x).filter((b) => b.name.startsWith('Rail'));
      const out = res.result.doc;
      const [a1, b1] = rails(out) as [Board, Board];
      expect(a1.length).toBeCloseTo(18.5, 9);
      expect(b1.length).toBe(18);
      expect(a1.bands).toEqual([band]);
      expect(b1.bands).toEqual([band]);
      expect(a1.cornerRule).toBe('ends');
      expect(b1.cornerRule).toBe('ends');
      expect(out.shapes).toHaveLength(0);
    });

    it('a linked pair joinery does not cut keeps its link', async () => {
      const d = linked(['Spare', 'Spare 2']);
      const out = await run(client(railed), d);
      if ('noSites' in out || 'refused' in out) throw new Error('expected sites');
      const kept = worldParts(out.result.doc).filter((b) => b.shape !== undefined && b.shape === worldParts(out.result.doc).find((x) => x.name === 'Spare')!.shape).map((b) => b.name);
      expect(kept.sort()).toEqual(['Spare', 'Spare 2']);
    });
  });

  // Follow-up 222: the same three link outcomes on the FALLBACK path (the model failed, so the
  // defaults are built), which goes through the same applyJoints and migrateDocument.
  describe('links on the fallback path (fu 222)', () => {
    const linkedOn = (names: string[], d: SloydDocument): SloydDocument => {
      const first = worldParts(d).find((b) => names.includes(b.name))!;
      return {
        ...d,
        shapes: [{ id: 'L', ...sharedOf(first) }],
        boards: worldParts(d).map((b) => (names.includes(b.name)
          ? { id: b.id, name: b.name, position: b.position, rotation: b.rotation, shape: 'L' } : b)),
      };
    };
    const busy = () => client(new LlmError('overloaded', 'busy'));
    const TWIN = design(
      { name: 'Leg A', at: [0, 0, 0], size: [1.75, 28, 1.75] },
      { name: 'Rail A', at: [1.75, 23.5, 0.5], size: [18, 3, 0.75] },
      { name: 'Leg B', at: [30, 0, 0], size: [1.75, 28, 1.75] },
      { name: 'Rail B', at: [31.75, 23.5, 0.5], size: [18, 3, 0.75] },
    );

    it('linked legs the defaults cut identically stay ONE shape', async () => {
      const out = await run(busy(), linkedOn(['Leg A', 'Leg B'], TWIN));
      if ('noSites' in out || 'refused' in out) throw new Error('expected sites');
      expect(out.fallback).toBe('busy');
      const legs = worldParts(out.result.doc).filter((b) => b.name.startsWith('Leg'));
      expect(legs[0]!.cuts.length).toBeGreaterThan(0);
      expect(legs[0]!.shape).toBeDefined();
      expect(legs[1]!.shape).toBe(legs[0]!.shape);
      expect(out.result.doc.shapes).toHaveLength(1);
    });

    it('linked legs the defaults cut on different faces come out unlinked', async () => {
      const out = await run(busy(), linkedOn(['Leg A', 'Leg B'], RAILED));
      if ('noSites' in out || 'refused' in out) throw new Error('expected sites');
      expect(out.fallback).toBe('busy');
      const legs = worldParts(out.result.doc).filter((b) => b.name.startsWith('Leg'));
      expect(legs.some((l) => l.cuts.length > 0)).toBe(true);
      for (const l of legs) expect('shape' in l).toBe(false);
    });

    it('a linked pair the defaults do not cut keeps its link', async () => {
      const out = await run(busy(), linkedOn(['Spare', 'Spare 2'], RAILED));
      if ('noSites' in out || 'refused' in out) throw new Error('expected sites');
      expect(out.fallback).toBe('busy');
      const parts = worldParts(out.result.doc);
      const shape = parts.find((b) => b.name === 'Spare')!.shape;
      expect(shape).toBeDefined();
      expect(parts.filter((b) => b.shape === shape).map((b) => b.name).sort()).toEqual(['Spare', 'Spare 2']);
    });
  });

  it('returns the TREE: a grouped design comes back with its instance (assemblies spec §6.1)', async () => {
    const grouped = groupItems(CORNER, null, worldParts(CORNER).map((b) => b.id))!.doc;
    const out = await run(client(long), grouped);
    if ('noSites' in out || 'refused' in out) throw new Error('expected sites');
    expect(out.result.doc.instances).toHaveLength(1);
  });
});

describe('runJoinery on a generated assembly', () => {
  it('keeps the definition shared when every copy gets identical joints', async () => {
    const tree = designToDocument({ name: 'Frames', parts: [], assemblies: [{
      name: 'Frame',
      parts: [
        { name: 'Leg', role: '', material: 'oak', at: { x: 0, y: 0, z: 0 }, size: { x: 1.75, y: 28, z: 1.75 } },
        { name: 'Rail', role: '', material: 'oak', at: { x: 1.75, y: 23.5, z: 0.5 }, size: { x: 18, y: 3, z: 0.75 } },
      ],
      placements: [{ name: 'Front', at: { x: 0, y: 0, z: 0 } }, { name: 'Back', at: { x: 0, y: 0, z: 30 } }],
    }] }).doc;
    const out = await run(client(new LlmError('overloaded', 'Overloaded.')), tree);
    if ('noSites' in out || 'refused' in out) throw new Error('expected sites');
    const doc = out.result.doc;
    expect(doc.definitions).toHaveLength(1);
    expect(doc.instances.map((i) => i.definition)).toEqual([doc.definitions[0].id, doc.definitions[0].id]);
    expect(worldParts(doc).some((b) => b.cuts.length > 0)).toBe(true);
    // Each copy's mortise is cut once: the flat twins share one `cuts` array, and a
    // whole-array clone in applyJoints kept that aliasing, so the stored Leg got both.
    const leg = doc.definitions[0].boards.find((b) => b.name === 'Leg') as Board;
    expect(leg.cuts).toHaveLength(1);
    expect(worldParts(doc).map((b) => b.cuts.length)).toEqual([1, 4, 1, 4]);
  });
});

describe('runJoinery — twins that get DIFFERENT joints', () => {
  it('split the definition: each copy keeps only its own mortises (a899b51)', async () => {
    const tree = designToDocument({ name: 'Frames', parts: [
      // A loose stretcher entering the FRONT leg only, from -X.
      { name: 'Stretcher', role: '', material: 'oak', at: { x: -10, y: 10, z: 0.5 }, size: { x: 10, y: 3, z: 0.75 } },
    ], assemblies: [{
      name: 'Frame',
      parts: [
        { name: 'Leg', role: '', material: 'oak', at: { x: 0, y: 0, z: 0 }, size: { x: 1.75, y: 28, z: 1.75 } },
        { name: 'Rail', role: '', material: 'oak', at: { x: 1.75, y: 23.5, z: 0.5 }, size: { x: 18, y: 3, z: 0.75 } },
      ],
      placements: [{ name: 'Front', at: { x: 0, y: 0, z: 0 } }, { name: 'Back', at: { x: 0, y: 0, z: 30 } }],
    }] }).doc;
    const out = await run(client(new LlmError('overloaded', 'Overloaded.')), tree);
    if ('noSites' in out || 'refused' in out) throw new Error('expected sites');
    expect(out.result.applied.map((a) => a.joint)).toEqual(['mortise-tenon', 'mortise-tenon', 'mortise-tenon']);
    const doc = out.result.doc;
    const legCuts = (name: string) => flatDocument(doc).boards.find((b) => b.name === name)!.cuts.length;
    expect([legCuts('Front › Leg'), legCuts('Back › Leg')]).toEqual([2, 1]);
    expect(doc.definitions).toHaveLength(2);
    expect(new Set(doc.instances.map((i) => i.definition)).size).toBe(2);
  });
});

describe('runJoinery — alsoPresent', () => {
  it('a problem in alsoPresent is preexisting: not new, no repair call', async () => {
    const collide = problemKey({ kind: 'overlap', message: '', parts: ['Rail X', 'Rail Z'] });
    const c = client(long, short);
    const out = await runJoinery(c, CORNER, new AbortController().signal, () => {}, { alsoPresent: new Set([collide]) });
    if ('noSites' in out || 'refused' in out) throw new Error('sites');
    expect(c.complete).toHaveBeenCalledTimes(1);
    expect(out.violations).toEqual([]);
    expect(out.preexisting.filter((v) => v.kind === 'overlap').map((v) => [...v.parts].sort())).toEqual([['Rail X', 'Rail Z']]);
  });
});

describe('runJoinery — fixed choices', () => {
  const sites = findSites(CORNER);
  const keyOf = (s: (typeof sites)[number]) => jointKey(CORNER.boards[s.enter].name, CORNER.boards[s.receive].name, s.axis, s.side);
  const fixedAll = new Map(sites.map((s) => { const { site: _s, ...c } = defaultChoice(s, CORNER, sites); return [keyOf(s), c] as const; }));
  const go = (c: LlmClient, fixed: Map<string, unknown>) =>
    runJoinery(c, CORNER, new AbortController().signal, () => {}, { fixed: fixed as never });

  it('makes NO call when every site is fixed and valid, and reports them kept', async () => {
    const c = client(long);
    const out = await go(c, fixedAll);
    if ('noSites' in out || 'refused' in out) throw new Error('sites');
    expect(c.complete).not.toHaveBeenCalled();
    expect(out.kept).toBe(sites.length);
    expect(out.usage.inputTokens).toBe(0);
  });

  it('sends only the open sites to the model', async () => {
    const one = new Map([...fixedAll].slice(0, 1));
    const c = client(long);
    await go(c, one);
    const msg = String((c.complete as ReturnType<typeof vi.fn>).mock.calls[0][0].messages[0]);
    const listed = msg.split('Sites:\n')[1]!.split('\n').filter((l) => /^\d+\. /.test(l));
    expect(listed).toHaveLength(sites.length - 1);
  });

  it('re-chooses a fixed choice that is no longer valid (review focus 3)', async () => {
    const bad = new Map([...fixedAll].map(([k, c]) => [k, c.joint === 'mortise-tenon' ? { ...c, tenonLength: 99 } : c]));
    const c = client(long);
    const out = await go(c, bad);
    if ('noSites' in out || 'refused' in out) throw new Error('sites');
    expect(c.complete).toHaveBeenCalled();
    expect(out.kept).toBeLessThan(sites.length);
  });

  it('chosen counts the OPEN sites sent to the chooser: all without fixed, the rest with some fixed, 0 with none open', async () => {
    const none = await run(client(long));
    const one = await go(client(long), new Map([...fixedAll].slice(0, 1)));
    const all = await go(client(long), fixedAll);
    if ('noSites' in none || 'noSites' in one || 'noSites' in all || 'refused' in none || 'refused' in one || 'refused' in all) throw new Error('sites');
    expect([none.chosen, one.chosen, all.chosen]).toEqual([sites.length, sites.length - 1, 0]);
  });

  it('a chosen butt still counts as chosen', async () => {
    const butts = { joints: ids.map((site) => ({ site, joint: 'butt' })) };
    const out = await run(client(butts));
    if ('noSites' in out || 'refused' in out) throw new Error('sites');
    expect(out.result.applied.every((a) => a.joint === 'butt')).toBe(true);
    expect(out.chosen).toBe(sites.length);
  });

  it('fixed butts are applied without a call but are not counted as kept', async () => {
    const butts = new Map([...fixedAll].map(([k]) => [k, { joint: 'butt' }]));
    const c = client(long);
    const out = await go(c, butts);
    if ('noSites' in out || 'refused' in out) throw new Error('sites');
    expect(c.complete).not.toHaveBeenCalled();
    expect(out.kept).toBe(0);
    expect(out.chosen).toBe(0);
  });

  it('a fixed choice applyJoints skips is not kept', async () => {
    // recipes.test's half-lap fixture: lapping Upper into Lower would drive it into Block, so it is skipped.
    const LAP = design(
      { name: 'Lower', at: [0, 5, 9], size: [20, 0.75, 2] },
      { name: 'Upper', at: [9, 5.75, 0], size: [2, 0.75, 20] },
      { name: 'Block', at: [9, 5, 0], size: [2, 0.75, 2] },
    );
    const ls = findSites(LAP);
    const key = (s: (typeof ls)[number]) => jointKey(LAP.boards[s.enter].name, LAP.boards[s.receive].name, s.axis, s.side);
    const fixed = new Map(ls.map((s) => {
      const { site: _s, ...c } = s.kind === 'crossing' ? { site: s.id, joint: 'half-lap' as const } : defaultChoice(s, LAP, ls);
      return [key(s), c] as const;
    }));
    const c = client(long);
    const out = await runJoinery(c, LAP, new AbortController().signal, () => {}, { fixed: fixed as never });
    if ('noSites' in out || 'refused' in out) throw new Error('sites');
    expect(c.complete).not.toHaveBeenCalled();
    expect(out.result.skipped.map((s) => s.reason)).toEqual(['moving Upper would drive it into Block']);
    const nonButt = [...fixed.values()].filter((f) => f.joint !== 'butt').length;
    expect(nonButt).toBeGreaterThan(0);
    expect(out.kept).toBe(nonButt - 1);
  });

  it('without fixed, kept is 0 and behaviour is unchanged', async () => {
    const out = await run(client(long, short));
    if ('noSites' in out || 'refused' in out) throw new Error('sites');
    expect(out.kept).toBe(0);
  });
});

describe('runJoinery — kept joints that collide are re-opened (refine-joined spec §4, F3)', () => {
  // A corner leg thinned to 1-1/2in: both recorded 7/8in tenons are still inside the tenon range
  // [1/2, 1-1/4], but on this leg they pass through each other.
  const THIN = design(
    { name: 'Leg', at: [0, 0, 0], size: [1.5, 28, 1.5] },
    { name: 'Rail X', at: [1.5, 23.5, 0.375], size: [18, 3, 0.75] },
    { name: 'Rail Z', at: [0.375, 23.5, 1.5], size: [0.75, 3, 18] },
  );
  const ts = findSites(THIN);
  const tkey = (s: (typeof ts)[number]) => jointKey(THIN.boards[s.enter].name, THIN.boards[s.receive].name, s.axis, s.side);
  const tenons = ts.filter((s) => THIN.boards[s.receive].name === 'Leg');
  const recorded = new Map(tenons.map((s) => [tkey(s), { joint: 'mortise-tenon' as const, tenonLength: 0.875 }]));
  const shortAnswer = { joints: tenons.map((s) => ({ site: s.id, joint: 'mortise-tenon', tenonLength: 0.5 })) };
  const overlapXZ = (v: { kind: string; parts: string[] }) => v.kind === 'overlap' && [...v.parts].sort().join() === 'Rail X,Rail Z';
  const listedIn = (c: LlmClient) => String((c.complete as ReturnType<typeof vi.fn>).mock.calls[0][0].messages[0])
    .split('Sites:\n')[1]!.split('\n').filter((l) => /^\d+\. /.test(l));

  it('the fixture: both 7/8in tenons are valid on the thin leg, and applied together they overlap', () => {
    expect(tenons).toHaveLength(2);
    for (const s of tenons) expect(validChoice({ site: s.id, ...recorded.get(tkey(s))! }, s, THIN)).toBe(true);
    const j = applyJoints(THIN, ts, ts.map((s) => ({ site: s.id, ...(recorded.get(tkey(s)) ?? { joint: 'butt' as const }) })));
    expect(checkDesign(flatDocument(j.doc), { width: null, depth: null, height: null, maxParts: 3 }).some(overlapXZ)).toBe(true);
    expect(checkDesign(THIN, { width: null, depth: null, height: null, maxParts: 3 }).some(overlapXZ)).toBe(false);
  });

  it('re-opens both: they go to the chooser, are not kept, and the shorter answer leaves no new overlap', async () => {
    const c = client(shortAnswer);
    const out = await runJoinery(c, THIN, new AbortController().signal, () => {}, { fixed: recorded });
    if ('noSites' in out || 'refused' in out) throw new Error('sites');
    expect(c.complete).toHaveBeenCalledTimes(1);
    const listed = listedIn(c);
    expect(listed).toHaveLength(2);
    expect(listed.some((l) => l.includes('Rail X'))).toBe(true);
    expect(listed.some((l) => l.includes('Rail Z'))).toBe(true);
    expect(out.kept).toBe(0);
    expect(out.chosen).toBe(2);
    expect(out.violations).toEqual([]);
    expect(out.result.applied.filter((a) => a.joint === 'mortise-tenon')).toHaveLength(2);
  });

  it('a problem the caller already had (alsoPresent) re-opens nothing: no call', async () => {
    const c = client(shortAnswer);
    const out = await runJoinery(c, THIN, new AbortController().signal, () => {}, {
      fixed: recorded, alsoPresent: new Set([problemKey({ kind: 'overlap', message: '', parts: ['Rail X', 'Rail Z'] })]),
    });
    if ('noSites' in out || 'refused' in out) throw new Error('sites');
    expect(c.complete).not.toHaveBeenCalled();
    expect(out.kept).toBe(2);
  });

  it('a fixed BUTT whose part a collision names stays butt and is not sent (spec §4 fixed butts)', async () => {
    // A cleat under Rail X meets it; that meeting was left butt. The tenon collision names Rail X.
    const CLEATED = design(
      { name: 'Leg', at: [0, 0, 0], size: [1.5, 28, 1.5] },
      { name: 'Rail X', at: [1.5, 23.5, 0.375], size: [18, 3, 0.75] },
      { name: 'Rail Z', at: [0.375, 23.5, 1.5], size: [0.75, 3, 18] },
      { name: 'Cleat', at: [8, 20.5, 0.375], size: [2, 3, 0.75] },
    );
    const cs = findSites(CLEATED);
    const ck = (s: (typeof cs)[number]) => jointKey(CLEATED.boards[s.enter].name, CLEATED.boards[s.receive].name, s.axis, s.side);
    const cleatSite = cs.find((s) => [CLEATED.boards[s.enter].name, CLEATED.boards[s.receive].name].includes('Cleat'));
    expect(cleatSite).toBeDefined();
    expect([CLEATED.boards[cleatSite!.enter].name, CLEATED.boards[cleatSite!.receive].name]).toContain('Rail X');
    const fixed = new Map<string, { joint: 'mortise-tenon'; tenonLength: number } | { joint: 'butt' }>(
      cs.map((s) => [ck(s), CLEATED.boards[s.receive].name === 'Leg' ? { joint: 'mortise-tenon', tenonLength: 0.875 } : { joint: 'butt' }]));
    const c = client(shortAnswer);
    const out = await runJoinery(c, CLEATED, new AbortController().signal, () => {}, { fixed });
    if ('noSites' in out || 'refused' in out) throw new Error('sites');
    const listed = listedIn(c);
    expect(listed).toHaveLength(2);
    expect(listed.some((l) => l.includes('Cleat'))).toBe(false);
    expect(out.result.applied.find((a) => a.site === cleatSite!.id)?.joint ?? 'butt').toBe('butt');
  });
});

describe('runJoinery — tapered legs (AI-tapers spec §4)', () => {
  const face = (b: Board, axis: 0 | 2, start: number): AngleCut => ({
    id: `t${axis}`, ...taperCut({ face: axisFrame(b)[axis]!.dim as 'width' | 'thickness', from: endFacing(b, axis, 1), end: endFacing(b, 1, -1), start, amount: 0.375 }),
  });
  const tapered = (doc: FlatDocument, start: number): FlatDocument =>
    ({ ...doc, boards: doc.boards.map((b) => (b.name === 'Leg' ? { ...b, angleCuts: [face(b, 0, start), face(b, 2, start)] } : b)) });

  it('a document with holes no longer refuses: it runs (joinery-holes spec §3)', async () => {
    const c = client({ joints: [] });
    const holed = { ...CORNER, boards: CORNER.boards.map((b, i) => (i === 0 ? { ...b, holes: [{ id: 'h1', face: 'width' as const, from: 'max' as const, diameter: 0.375, depth: 1, along: 'length' as const, alongFrom: 'min' as const, station: 2, count: 1, pitch: 0, acrossFrom: 'min' as const, inset: 0.875 }] } : b)) };
    const out = await run(c, holed);
    if ('noSites' in out || 'refused' in out) throw new Error('expected a run');
    expect(out.result.doc).toBeDefined();
    expect(out.result.applied.length).toBeGreaterThan(0);
    expect(out.result.applied.some((a) => a.joint === 'mortise-tenon')).toBe(true);
  });
  it('refuses a taper that runs into a joint before any call, leaving the document alone', async () => {
    const c = client(short);
    const doc = tapered(CORNER, 24);
    const before = JSON.stringify(doc);
    const out = await run(c, doc);
    expect('refused' in out).toBe(true);
    expect(c.complete).not.toHaveBeenCalled();
    expect(JSON.stringify(doc)).toBe(before);
  });

  it('joins a leg tapered below its rails, and the joined leg passes the gate with its taper intact', async () => {
    const c = client(short);
    const doc = tapered(CORNER, 22);
    const cuts = doc.boards.find((b) => b.name === 'Leg')!.angleCuts;
    const out = await run(c, doc);
    if ('noSites' in out || 'refused' in out) throw new Error(`expected a run, got ${JSON.stringify(out)}`);
    expect(c.complete).toHaveBeenCalled();
    expect(out.violations).toEqual([]);
    expect(flatDocument(out.result.doc).boards.find((b) => b.name === 'Leg')!.angleCuts).toEqual(cuts);
  });

  it('a tenon grown at the untapered end leaves the taper exactly where it was', async () => {
    const TOP = design(
      { name: 'Leg', at: [0, 0, 0], size: [1.75, 28, 1.75] },
      { name: 'Top', at: [-1, 28, -1], size: [4, 1, 4] },
    );
    const doc = tapered(TOP, 20);
    const ids = findSites(doc).map((s) => s.id);
    const c = client({ joints: ids.map((site) => ({ site, joint: 'mortise-tenon', tenonLength: 0.5 })) });
    const cuts = doc.boards.find((b) => b.name === 'Leg')!.angleCuts;
    const out = await run(c, doc);
    if ('noSites' in out || 'refused' in out) throw new Error(`expected a run, got ${JSON.stringify(out)}`);
    expect(out.result.applied.map((a) => a.joint)).toEqual(['mortise-tenon']);
    const leg = flatDocument(out.result.doc).boards.find((b) => b.name === 'Leg')!;
    expect(leg.length).toBe(28.5);
    expect(leg.angleCuts).toEqual(cuts);
  });
});

// Joinery-curves chunk 2: a curved or profiled project runs, narrowed per site by featureAllowed.
describe('runJoinery with curves and profiles (joinery-features spec §3)', () => {
  /** The leg rounded over where its inner face (+X, the rail's end) meets the face the rail is flush with (-Z). */
  const ROUNDED = (): SloydDocument => {
    const d = design(
      { name: 'Leg', at: [0, 0, 0], size: [1.75, 28, 1.75] },
      { name: 'Rail', at: [1.75, 23.5, 0], size: [18, 3.5, 0.75] },
    );
    return { ...d, boards: d.boards.map((b) => {
      if (b.name !== 'Leg') return b;
      const dims = axisDimensions(b);
      const [w, t] = dims[0] === 'width' ? [[0, 1], [2, -1]] as const : [[2, -1], [0, 1]] as const;
      const s: ProfileSide = { across: 'width', from: endFacing(b, w[0], w[1] as -1 | 1) };
      const p: ProfileCut = { id: 'p', face: endFacing(b, t[0], t[1] as -1 | 1), kind: 'roundover', size: 0.25, fillet: 0, facing: 'face', run: { start: { side: s, through: 'min' }, end: { side: { ...s }, through: 'max' } } };
      return { ...b, profiles: [p] };
    }) };
  };
  const sent = (c: LlmClient) => String((c.complete as ReturnType<typeof vi.fn>).mock.calls[0][0].messages[0]);

  it('a curved project runs: the site lists mortise-tenon and not dado, and the note leads', async () => {
    const c = client({ joints: [{ site: 1, joint: 'mortise-tenon', tenonLength: 0.5 }] });
    const out = await run(c, ROUNDED());
    if ('noSites' in out || 'refused' in out) throw new Error('expected a run');
    const msg = sent(c);
    // The one site's exact kind list, as sent: the roundover rules the plain dado out, nothing else.
    const site = msg.split('\n').find((l) => l.startsWith('1. '))!;
    const kinds = site.split('Allowed: ')[1]!.replace(/\s*\([^)]*\)/g, '').replace(/\.$/, '').split(', ');
    expect(kinds).toEqual(['mortise-tenon', 'stopped-dado', 'butt']);
    expect(out.notes[0]).toBe("Rail → Leg: dado ruled out — Leg's roundover profile is in the way.");
    expect(out.result.applied.map((a) => a.joint)).toEqual(['mortise-tenon']);
  });

  it('every site left butt by a curve: no call', async () => {
    const d = design({ name: 'Leg', at: [0, 0, 0], size: [1.75, 28, 1.75] }, { name: 'Rail', at: [1.75, 23.5, 0], size: [18, 3.5, 0.75] });
    // A rounded corner of the rail's min end: every growing kind would grow into it.
    const corner: CurveCut = { id: 'k', through: 'thickness', uFrom: 'min', vFrom: 'min', start: [0, 0], segments: [{ type: 'line', to: [0, 3.4] }, { type: 'line', to: [0.4, 0] }, { type: 'line', to: [0, 0] }] };
    const doc: SloydDocument = { ...d, boards: d.boards.map((b) => (b.name === 'Rail' ? { ...b, curves: [corner] } : b)) };
    const c = client({ joints: [] });
    const out = await run(c, doc);
    if ('noSites' in out || 'refused' in out) throw new Error('expected a run');
    expect(c.complete).toHaveBeenCalledTimes(0);
    expect(out.result.applied.map((a) => a.joint)).toEqual(['butt']);
    expect(out.notes[0]).toBe("Rail → Leg: left as a butt — Rail's curve is in the way of every joint.");
  });
});

// Joinery-holes spec §3.5: a holed project runs, and only the joints a hole is in the way of are ruled out.
describe('runJoinery with holes (joinery-holes spec §3.5)', () => {
  type V3 = [number, number, number];
  /** A one-hole row drilled along world axis k from its fromSide face (the featureZones tests' helper, in brief). */
  const holeAt = (b: Board, k: number, fromSide: -1 | 1, at: V3, diameter: number, depth: number): HoleRow => {
    const dims = axisDimensions(b);
    const [p, q] = [0, 1, 2].filter((a) => a !== k);
    const local = (a: number) => fromWorldOffset(b, a, at[a] - b.position[a]);
    return { id: 'h', face: dims[k], from: endFacing(b, k, fromSide), diameter, depth, along: dims[p], alongFrom: 'min', station: local(p), count: 1, pitch: 0, acrossFrom: 'min', inset: local(q) };
  };
  const build = (parts: P[], holes: Record<string, (b: Board) => HoleRow[]>): SloydDocument => {
    const d = designToDocument({
      name: 'T',
      parts: parts.map((p) => ({ name: p.name, material: 'oak', at: { x: p.at[0], y: p.at[1], z: p.at[2] }, size: { x: p.size[0], y: p.size[1], z: p.size[2] } })),
    }, { centre: false }).doc;
    const flat = flatDocument(d).boards;
    return { ...d, boards: d.boards.map((b) => (holes[b.name] ? { ...b, holes: holes[b.name](flat.find((f) => f.name === b.name)!) } : b)) };
  };
  // 3/8 deep from the outer face of 3/4 stock under a 1/2-thick shelf: the tenon is ruled out, the dado kept.
  const TENON_OUT = () => build(
    [{ name: 'Side', at: [0, 0, 0], size: [0.75, 30, 11.25] }, { name: 'Shelf', at: [0.75, 12, 0], size: [20, 0.5, 11.25] }],
    { Side: (b) => [holeAt(b, 0, -1, [0, 12.25, 5], 0.25, 0.375)] },
  );
  // Dowel holes in the rail's end: every growing kind is ruled out, the site is left butt.
  const ALL_OUT = () => build(
    [{ name: 'Leg', at: [0, 0, 0], size: [1.75, 28, 1.75] }, { name: 'Rail', at: [1.75, 23.5, 0], size: [18, 3.5, 0.75] }],
    { Rail: (b) => [24.5, 26].map((y, i) => ({ ...holeAt(b, 0, -1, [0, y, 0.375], 0.375, 1), id: `d${i}` })) },
  );
  const sent = (c: LlmClient) => String((c.complete as ReturnType<typeof vi.fn>).mock.calls[0][0].messages[0]);

  it('a holed project runs: the sites sent list narrowed allowed', async () => {
    const c = client({ joints: [{ site: 1, joint: 'dado', depth: 0.25 }] });
    const out = await run(c, TENON_OUT());
    if ('noSites' in out || 'refused' in out) throw new Error('expected a run');
    const msg = sent(c);
    expect(msg).toContain('dado (depth');
    expect(msg).not.toContain('mortise-tenon');
    expect(out.result.applied.map((a) => a.joint)).toEqual(['dado']);
  });

  it('the summary lines lead the notes', async () => {
    // The model asks for the ruled-out tenon: its own note follows the summary line.
    const out = await run(client({ joints: [{ site: 1, joint: 'mortise-tenon', tenonLength: 0.25 }] }), TENON_OUT());
    if ('noSites' in out || 'refused' in out) throw new Error('expected a run');
    expect(out.notes[0]).toBe("Shelf → Side: mortise and tenon ruled out — Side's holes are in the way.");
    expect(out.notes[1]).toContain('mortise-tenon is not possible there');
  });

  it('every site left butt: no call', async () => {
    const c = client({ joints: [] });
    const out = await run(c, ALL_OUT());
    if ('noSites' in out || 'refused' in out) throw new Error('expected a run');
    expect(c.complete).toHaveBeenCalledTimes(0);
    expect(out.chosen).toBe(0);
    expect(out.result.applied.map((a) => a.joint)).toEqual(['butt']);
    expect(out.notes).toEqual(["Rail → Leg: left as a butt — Rail's holes are in the way of every joint."]);
  });

  it('the estimate with no sites given narrows through the real decider: every site ruled out to butt prices nothing', () => {
    const doc = ALL_OUT();
    expect(joineryEstimateUsd(client({ joints: [] }), doc)).toBeNull();
    // The same project without its holes is priced, so the null is the holes' doing.
    expect(joineryEstimateUsd(client({ joints: [] }), { ...doc, boards: doc.boards.map((b) => ({ ...b, holes: [] })) })).not.toBeNull();
  });

  it('the fallback path carries the summary lines too', async () => {
    const out = await run(client(new LlmError('overloaded', 'down')), TENON_OUT());
    if ('noSites' in out || 'refused' in out) throw new Error('expected a run');
    expect(out.fallback).toBeDefined();
    expect(out.notes[0]).toContain('mortise and tenon ruled out');
  });

  it('a project with no hole sends every allowed kind (byte for byte)', async () => {
    const c = client(long);
    await run(c);
    expect(sent(c)).toContain('mortise-tenon');
  });

  it('a hole-free site whose allowed is already butt alone is still sent, counted and priced', async () => {
    // A 0.2 in panel is too thin for any dado or mortise: allowedFor offers butt alone, with no feature involved.
    const thin = build(
      [{ name: 'Panel', at: [0, 0, 0], size: [0.2, 10, 10] }, { name: 'Rail', at: [0.2, 4, 2], size: [10, 1, 0.75] }], {},
    );
    const sites = findSites(flatDocument(thin));
    // The finder offers loose-tenon too (fu 905 r2); the pre-call trial withholds it (the planner: `Panel is too thin to take a loose tenon`), so butt alone is sent.
    expect(sites.map((s) => s.allowed)).toEqual([['loose-tenon', 'butt']]);
    const c = client({ joints: [{ site: 1, joint: 'butt' }] });
    const out = await run(c, thin);
    if ('noSites' in out || 'refused' in out) throw new Error('expected a run');
    expect(c.complete).toHaveBeenCalledTimes(1);
    expect(sent(c)).toContain('Allowed: butt.');
    expect(out.chosen).toBe(1);
    expect(joineryEstimateUsd(client(), thin)).not.toBeNull();
  });

  it('JOINERY_PROMPT and JOINT_SCHEMA are unchanged', () => {
    const hash = createHash('sha256').update(JOINERY_PROMPT).update('\0').update(JSON.stringify(JOINT_SCHEMA)).digest('hex');
    // fu 905 r2 Task 1 changed both on purpose: the loose-tenon enum value, joint line and rule of thumb. fu 488 D1/D6 likewise:
    // the box-joint enum value, joint line and rule of thumb. fu 501 D1/D6: the dovetail enum value, joint line and the drawer
    // rule of thumb split. fu 501 half-blind D1/D5: the half-blind-dovetail enum value, joint line and front-corner rule of thumb.
    expect(hash).toBe('1aa629a5f4b3abf7d1728b6fb35720a36cd2ea2c376f303f6f10d4ff9398f1b8');
  });
});

// Joinery-features chunk 3: a banded project runs, and only the joints a band is in the way of are ruled out.
describe('runJoinery with bands (joinery-features chunk 3)', () => {
  const TAPE = 'band-iron-on';
  /** Tape on a part's broad face, on the side named (board-local `across` and `from`, found by the posture-free default). */
  const withBands = (d: FlatDocument, name: string, bands: (b: Board) => { side: { across: 'length' | 'width'; from: 'min' | 'max' }; type: string }[]): FlatDocument =>
    ({ ...d, boards: d.boards.map((b) => (b.name === name ? { ...b, bands: bands(b) } : b)) });
  const SHELF = design(
    { name: 'Left', at: [0, 0, 0], size: [0.75, 30, 11.25] },
    { name: 'Right', at: [20.75, 0, 0], size: [0.75, 30, 11.25] },
    { name: 'Shelf', at: [0.75, 12, 0], size: [20, 0.75, 11.25] },
  );
  const SIDE = design({ name: 'Side', at: [0, 0, 0], size: [0.75, 30, 12] }, { name: 'Shelf', at: [0.75, 12, 0], size: [20, 0.75, 11.25] });
  const sideAt = (b: Board, across: 'length' | 'width', side: -1 | 1) => ({ across, from: endFacing(b, axisDimensions(b).indexOf(across), side) });

  it('the taped Q2 shelf (tape on the front edge, dadoed both ends) runs: one model call, every kind sent', async () => {
    const doc = withBands(SHELF, 'Shelf', (b) => [{ side: sideAt(b, 'width', -1), type: TAPE }]);
    const c = client({ joints: findSites(doc).map((s) => ({ site: s.id, joint: 'dado', depth: 0.25 })) });
    const out = await run(c, doc as unknown as SloydDocument);
    if ('noSites' in out || 'refused' in out) throw new Error('expected a run');
    expect(c.complete).toHaveBeenCalledTimes(1);
    expect(String((c.complete as ReturnType<typeof vi.fn>).mock.calls[0][0].messages[0])).toContain('mortise-tenon');
    expect(out.result.applied.map((a) => a.joint)).toEqual(['dado', 'dado']);
  });

  it('an end-banded shelf alone is left a butt: no call, the summary carries the butt line', async () => {
    const doc = withBands(SIDE, 'Shelf', (b) => [{ side: sideAt(b, 'length', -1), type: TAPE }]);
    const c = client({ joints: [] });
    const out = await run(c, doc as unknown as SloydDocument);
    if ('noSites' in out || 'refused' in out) throw new Error('expected a run');
    expect(c.complete).toHaveBeenCalledTimes(0);
    expect(out.chosen).toBe(0);
    expect(out.result.applied.map((a) => a.joint)).toEqual(['butt']);
    expect(out.notes).toEqual(["Shelf → Side: left as a butt — Shelf's edge band is in the way of every joint."]);
  });
});

describe('runJoinery keeps saved views (saved views spec §7)', () => {
  it('the joined result of a tree document carries the original views unchanged', async () => {
    const view = { id: 'v-keep', name: 'Joint', camera: { ortho: true, position: [10, 20, 30] as [number, number, number], target: [0, 1, 2] as [number, number, number], height: 40 }, section: { axis: 'side' as const, at: 3, flip: true }, explode: 0.5, hidden: ['p-gone', 'p-other'] };
    const tree = designToDocument({ name: 'Frames', parts: [], assemblies: [{
      name: 'Frame',
      parts: [
        { name: 'Leg', role: '', material: 'oak', at: { x: 0, y: 0, z: 0 }, size: { x: 1.75, y: 28, z: 1.75 } },
        { name: 'Rail', role: '', material: 'oak', at: { x: 1.75, y: 23.5, z: 0.5 }, size: { x: 18, y: 3, z: 0.75 } },
      ],
      placements: [{ name: 'Front', at: { x: 0, y: 0, z: 0 } }, { name: 'Back', at: { x: 0, y: 0, z: 30 } }],
    }] }).doc;
    const out = await run(client(short), { ...tree, views: [view] });
    if ('noSites' in out || 'refused' in out) throw new Error('expected a join');
    expect(worldParts(out.result.doc).some((b) => b.cuts.length > 0)).toBe(true);
    expect(out.result.doc.views).toEqual([view]);
  });
  it('a flat document too', async () => {
    const view = { id: 'v-keep', name: 'Joint', camera: { ortho: true, position: [10, 20, 30] as [number, number, number], target: [0, 1, 2] as [number, number, number], height: 40 }, section: { axis: 'side' as const, at: 3, flip: true }, explode: 0.5, hidden: ['p-gone', 'p-other'] };
    const out = await run(client(short), { ...CORNER, views: [view] });
    if ('noSites' in out || 'refused' in out) throw new Error('expected a join');
    expect(out.result.doc.views).toEqual([view]);
  });
});

describe('runJoinery builds chosen loose tenons (fu 905 r2 D4)', () => {
  /** A client answering by site label (`enter → receive`) through `pick`; butt elsewhere. */
  const answering = (doc: SloydDocument, pick: (enter: string, receive: string) => object | undefined) => {
    const flat = flatDocument(doc);
    const joints = findSites(flat).map((s) => ({ site: s.id, joint: 'butt', ...pick(flat.boards[s.enter]!.name, flat.boards[s.receive]!.name) }));
    return client({ joints });
  };
  const messagesOf = (c: LlmClient, call: number) => (vi.mocked(c.complete).mock.calls[call]![0] as { messages: string[] }).messages;

  it('round 1\'s table: loose at the stretchers — 4 loose tenons applied, the 8 apron lines unchanged, the message says the design uses them', async () => {
    const parts: P[] = [
      { name: 'Front left leg', at: [0, 0, 0], size: [1.5, 28, 1.5] }, { name: 'Front right leg', at: [18.5, 0, 0], size: [1.5, 28, 1.5] },
      { name: 'Back left leg', at: [0, 0, 15.5], size: [1.5, 28, 1.5] }, { name: 'Back right leg', at: [18.5, 0, 15.5], size: [1.5, 28, 1.5] },
      { name: 'Front apron', at: [1.5, 24, 0.375], size: [17, 3, 0.75] }, { name: 'Back apron', at: [1.5, 24, 15.875], size: [17, 3, 0.75] },
      { name: 'Left apron', at: [0.375, 24, 1.5], size: [0.75, 3, 14] }, { name: 'Right apron', at: [18.875, 24, 1.5], size: [0.75, 3, 14] },
    ];
    const base = design(...parts);
    const plan = looseTenonPlan(base, base.boards.map((b) => b.id), LOOSE_AUTO);
    if (typeof plan === 'string') throw new Error(plan);
    expect([plan.joints, plan.skipped]).toEqual([8, []]);
    const loosened = applyLooseTenons(base, plan);
    const stretchers = design({ name: 'Front stretcher', at: [1.5, 6, 0.375], size: [17, 2, 0.75] }, { name: 'Back stretcher', at: [1.5, 6, 15.875], size: [17, 2, 0.75] });
    const doc = migrateDocument({ ...loosened, boards: [...loosened.boards, ...stretchers.boards] });
    const c = answering(doc, (e) => (/stretcher/.test(e) ? { joint: 'loose-tenon' } : undefined));
    vi.mocked(checkDesign).mockClear();
    const out = await run(c, doc);
    // The checks read the result WITH the loose tenons (the stretchers' mortises are in the checked document).
    const mortisedStretchers = (f: FlatDocument) => f.boards.filter((b) => /stretcher/.test(b.name) && (b.mortises ?? []).length > 0).length;
    expect(vi.mocked(checkDesign).mock.calls.map(([f]) => mortisedStretchers(f))).toEqual([0, 2]);
    if (!('result' in out)) throw new Error(JSON.stringify(out));
    expect(c.complete).toHaveBeenCalledTimes(1);
    expect(messagesOf(c, 0)[0]).toContain('The design already uses loose tenons.');
    expect(out.result.applied.filter((a) => a.joint === 'loose-tenon')).toHaveLength(4);
    expect(out.notes.filter((n) => n.endsWith('left as it is — already loose-tenoned.'))).toHaveLength(8);
    expect(out.notes).toHaveLength(8);
    expect(out.violations).toEqual([]);
    expect(looseTenonJoints(flatDocument(out.result.doc))).toHaveLength(12);
    const aprons = (d: SloydDocument) => flatDocument(d).boards.filter((b) => /apron/.test(b.name)).map((b) => JSON.stringify(b));
    expect(aprons(out.result.doc)).toEqual(aprons(doc));
  });

  /** A middle post with a rail on each side at one height: the west rail's long cut tenon (built first) leaves the east rail's loose
   *  tenon, offered by the trial on the original, too short a joint at build (the planner's own skip). */
  const crossed = design(
    { name: 'Left post', at: [-11.25, 0, -0.75], size: [1.5, 30, 1.5] }, { name: 'Middle post', at: [-0.75, 0, -0.75], size: [1.5, 30, 1.5] },
    { name: 'Right post', at: [9.75, 0, -0.75], size: [1.5, 30, 1.5] },
    { name: 'West rail', at: [-9.75, 10, -0.375], size: [9, 3, 0.75] }, { name: 'East rail', at: [0.75, 10, -0.375], size: [9, 3, 0.75] },
  );
  const crossedPick = (e: string, r: string) => (e === 'West rail' && r === 'Middle post' ? { joint: 'mortise-tenon', tenonLength: 1.25 } : e === 'East rail' && r === 'Middle post' ? { joint: 'loose-tenon' } : undefined);
  const SKIP = 'East rail → Middle post: left as a butt — the joint is 3" long, and a loose tenon needs 3-9/16".';

  it('a build skip is a note and a butt, never a violation (inv 41): no repair round is spent on it', async () => {
    const c = answering(crossed, crossedPick);
    const out = await run(c, crossed);
    if (!('result' in out)) throw new Error(JSON.stringify(out));
    expect(out.notes).toEqual([SKIP]);
    expect(out.violations).toEqual([]);
    expect(c.complete).toHaveBeenCalledTimes(1);
    const east = findSites(flatDocument(crossed)).find((s) => flatDocument(crossed).boards[s.enter]!.name === 'East rail' && flatDocument(crossed).boards[s.receive]!.name === 'Middle post')!.id;
    expect(out.result.applied).toContainEqual({ site: east, joint: 'butt' });
    expect(out.result.applied.some((a) => a.joint === 'loose-tenon')).toBe(false);
    expect(flatDocument(out.result.doc).boards.some((b) => (b.mortises ?? []).length > 0)).toBe(false);
  });

  it('with a problem beside it, the skip joins the repair feedback (Site N: …), never the count', async () => {
    // CORNER's long tenons meet (a problem the joints introduced), set apart from the crossed frame.
    const corner = design(
      { name: 'Leg', at: [0, 0, 40], size: [1.75, 28, 1.75] },
      { name: 'Rail X', at: [1.75, 23.5, 40.5], size: [18, 3, 0.75] },
      { name: 'Rail Z', at: [0.5, 23.5, 41.75], size: [0.75, 3, 18] },
    );
    const doc = migrateDocument({ ...crossed, boards: [...crossed.boards, ...corner.boards] });
    const c = answering(doc, (e, r) => crossedPick(e, r) ?? (/^Rail [XZ]$/.test(e) ? { joint: 'mortise-tenon', tenonLength: 1.25 } : undefined));
    const out = await run(c, doc);
    if (!('result' in out)) throw new Error(JSON.stringify(out));
    expect(out.violations.length).toBeGreaterThan(0);
    expect(out.violations.every((v) => !v.parts.includes('East rail'))).toBe(true);
    expect(c.complete).toHaveBeenCalledTimes(1 + MAX_REPAIRS);
    const flat = flatDocument(doc);
    const east = findSites(flat).find((s) => flat.boards[s.enter]!.name === 'East rail' && flat.boards[s.receive]!.name === 'Middle post')!.id;
    const feedback = messagesOf(c, 1).at(-1)!;
    expect(feedback).toContain(`Site ${east}: the loose tenon could not be made (the joint is 3" long, and a loose tenon needs 3-9/16"); choose another joint.`);
    expect(feedback).toContain(`The joints you chose cause ${out.violations.length} new problem`);
  });
});
