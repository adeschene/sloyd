import { NAME_SEPARATOR, worldParts } from './tree';
import { createDocument, flatDocument, migrateDocument } from './document';
import { worldBands } from './bandWorld';
import { dirToLocal } from './taperWorld';
import { describe, expect, it } from 'vitest';
import { designToDocument, designSchema, edgingKeys, orient, parseDesign, toWireDesign, DESIGN_SCHEMA, MAX_MAGNITUDE } from './generated';
import { builtInCatalog, catalogOf } from './materials';
import { BUILT_IN_BAND } from './bandModel';
import builtinSchemaRaw from './fixtures/design-schema-builtin.json?raw';
import type { GeneratedAssembly, GeneratedDesign, GeneratedPart } from './generated';
import { boardExtents } from './geometry';
import { MATERIALS } from './types';
import type { BandType } from './types';
import { worldTapers } from './taperWorld';
import { checkDesign, rejectedViolations } from './designCheck';
import { worldAngles } from './angleWorld';
import { miterRatio } from './angleCuts';
import { archCurve } from './curves';
import { worldCurves } from './curveWorld';
import type { Board } from './types';

/** DESIGN_SCHEMA with its local `$ref`s expanded: what the model is held to. */
const deref = (root: any) => {
  const go = (x: any): any => {
    if (Array.isArray(x)) return x.map(go);
    if (x && typeof x === 'object') {
      if (x.$ref) return go(root.$defs[x.$ref.split('/').pop()]);
      return Object.fromEntries(Object.entries(x).filter(([k]) => k !== '$defs').map(([k, v]) => [k, go(v)]));
    }
    return x;
  };
  return go(root);
};
const SCHEMA = deref(DESIGN_SCHEMA);
/** A world direction as a band's stored side on `b` (the oracle reads the turn table through dirToLocal, inv 44). */
const localToSide = (b: Board, d: Parameters<typeof dirToLocal>[1]) => { const l = dirToLocal(b, d); return { across: l.dim, from: l.from }; };

const part = (name: string, at: [number, number, number], size: [number, number, number], material = 'pine', role = ''): GeneratedPart => ({
  name, role, material, miters: [], bevels: [], chamfers: [], curves: [], holes: [], bands: [], tapers: [], profiles: [],
  at: { x: at[0], y: at[1], z: at[2] },
  size: { x: size[0], y: size[1], z: size[2] },
});
const design = (...parts: GeneratedPart[]): GeneratedDesign => ({ name: 'Test', parts, assemblies: [] });
const v = (x: number, y: number, z: number) => ({ x, y, z });

// Bound from OUTSIDE the converter: the expected extents come from the
// existing boardExtents, never from orient's own arithmetic (invariant 23).
const asBoard = (o: ReturnType<typeof orient>): Board => ({
  id: 'x', name: 'x', position: [0, 0, 0], grain: 'length', material: 'pine', cuts: [], angleCuts: [], holes: [], curves: [], profiles: [], bands: [], cornerRule: 'long' as const, hardware: [], ...o,
});

describe('orient', () => {
  const PERMUTATIONS: [number, number, number][] = [
    [30, 0.75, 11], [30, 11, 0.75], [11, 30, 0.75],
    [0.75, 30, 11], [11, 0.75, 30], [0.75, 11, 30],
  ];
  it.each(PERMUTATIONS)('reproduces world size %s', (x, y, z) => {
    expect(boardExtents(asBoard(orient([x, y, z])))).toEqual([x, y, z]);
  });
  it('makes the longest side length and the shortest thickness', () => {
    const o = orient([11, 30, 0.75]);
    expect([o.length, o.width, o.thickness]).toEqual([30, 11, 0.75]);
  });
  it.each([[[24, 24, 0.75]], [[12, 12, 12]], [[0.75, 24, 24]]] as [[number, number, number]][])(
    'handles ties: %s', (size) => {
      expect(boardExtents(asBoard(orient(size)))).toEqual(size);
    });
});

describe('designToDocument', () => {
  it('rounds every at and size component to 1/16"', () => {
    const { doc } = designToDocument(design(part('A', [0, 0, 0], [10.03, 0.74, 3.97])));
    expect(boardExtents(worldParts(doc)[0])).toEqual([10, 0.75, 4]);
  });

  it('puts the design on the floor and centres its footprint on the origin', () => {
    const { doc } = designToDocument(design(
      part('A', [10, 5, 20], [4, 1, 2]),
      part('B', [14, 5, 20], [4, 1, 2]),
    ));
    const [a, b] = doc.boards;
    expect(a.position).toEqual([-4, 0, -1]);
    expect(b.position).toEqual([0, 0, -1]);
  });

  it('keeps every translated position on the 1/16" grid', () => {
    // footprint 1/16 wide: centring by half of it would land on 1/32
    const { doc } = designToDocument(design(part('A', [0, 0, 0], [1 / 16, 1, 1])));
    const x = worldParts(doc)[0].position[0];
    expect(Math.round(x * 16)).toBe(x * 16);
  });

  it('rejects a part with a non-finite number and keeps the rest', () => {
    const { doc, rejected } = designToDocument(design(
      part('Bad', [0, 0, 0], [Number.NaN, 1, 1]),
      part('Good', [0, 0, 0], [10, 1, 1]),
    ));
    expect(rejected).toEqual([{ name: 'Bad', reason: 'not-finite' }]);
    expect(worldParts(doc).map((b) => b.name)).toEqual(['Good']);
    expect(worldParts(doc).flatMap((b) => b.position).every(Number.isFinite)).toBe(true);
  });

  it.each([
    ['a size', [0, 0, 0], [1e308, 1, 1]],
    ['a position', [1e308, 0, 0], [10, 1, 1]],
  ] as const)('rejects %s that is finite but overflows when snapped (1e308 / (1/16) = Infinity)', (_, at, size) => {
    const { doc, rejected } = designToDocument(design(
      part('Huge', [...at], [...size]),
      part('Good', [0, 0, 0], [10, 1, 1]),
    ));
    expect(rejected).toEqual([{ name: 'Huge', reason: 'not-finite' }]);
    expect(worldParts(doc).map((b) => b.name)).toEqual(['Good']);
  });

  it.each([[0], [-2], [0.01]])('rejects a part whose size rounds to %s or below zero as too-small', (s) => {
    const { rejected } = designToDocument(design(part('Thin', [0, 0, 0], [10, s, 1])));
    expect(rejected).toEqual([{ name: 'Thin', reason: 'too-small' }]);
  });

  it('passes the result through migrateDocument — duplicate names are deduped', () => {
    const { doc } = designToDocument(design(
      part('Shelf', [0, 0, 0], [10, 1, 1]),
      part('Shelf', [0, 1, 0], [10, 1, 1]),
    ));
    const names = worldParts(doc).map((b) => b.name);
    expect(new Set(names).size).toBe(2);
    expect(names[0]).toBe('Shelf');
    expect(new Set(worldParts(doc).map((b) => b.id)).size).toBe(2);
  });

  it('falls back to a default name when the design name is blank', () => {
    expect(designToDocument({ name: '   ', parts: [] }).doc.name).toBe('Generated design');
  });

  it('generates no cuts and grain along length', () => {
    const { doc } = designToDocument(design(part('A', [0, 0, 0], [10, 1, 1])));
    expect(worldParts(doc)[0].cuts).toEqual([]);
    expect(worldParts(doc)[0].grain).toBe('length');
  });
});

const asm = (name: string, parts: GeneratedPart[], ...placements: [string, [number, number, number]][]): GeneratedAssembly => ({
  name, parts, placements: placements.map(([n, at]) => ({ name: n, at: v(...at) })),
});
const withAsm = (parts: GeneratedPart[], ...assemblies: GeneratedAssembly[]): GeneratedDesign => ({ name: 'Test', parts, assemblies });
const FRONT = part('Front', [0, 0, 0], [10, 4, 0.75]);

describe('designToDocument — assemblies', () => {
  it('places every copy at origin + local, after snap and centre', () => {
    const { doc } = designToDocument(withAsm([], asm('Drawer', [FRONT], ['Drawer 1', [0, 0, 0]], ['Drawer 2', [0, 5.01, 0]])));
    // x 0..10 → shift -5; z 0..0.75 → shift -0.375 (6/16, on the grid); y min 0.
    expect(worldParts(doc).map((b) => b.position)).toEqual([[-5, 0, -0.375], [-5, 5, -0.375]]);
  });

  it('a model-written › becomes > in every name it writes (fu 227)', () => {
    const { doc } = designToDocument(withAsm([part('Top › lid', [0, 9, 0], [10, 1, 4])],
      asm('Case › left', [part('Side › A', [0, 0, 0], [10, 4, 0.75])], ['Copy › 1', [0, 0, 0]])));
    expect(flatDocument(doc).boards.map((b) => b.name)).toEqual(['Top > lid', 'Copy > 1 › Side > A']);
    expect(doc.definitions[0]!.boards[0]!.name).toBe('Side > A');
  });

  it('never shifts definition-local coordinates', () => {
    const { doc } = designToDocument(withAsm([part('Base', [40, 0, 40], [4, 1, 4])], asm('Drawer', [FRONT], ['D', [0, 3, 0]])));
    expect(doc.definitions[0].boards[0].position).toEqual([0, 0, 0]);
  });

  it('works when the local min corner is not at the origin (review focus 1)', () => {
    const local = part('Front', [5, 0, 5], [10, 4, 0.75]);
    const { doc } = designToDocument(withAsm([], asm('Drawer', [local], ['A', [0, 0, 0]], ['B', [20, 0, 0]])));
    const xs = worldParts(doc).map((b) => b.position[0]);
    // world x spans 5..35 → centred → -15..15
    expect(xs).toEqual([-15, 5]);
    expect(Math.min(...worldParts(doc).map((b) => b.position[1]))).toBe(0);
  });

  it('shares one definition across placements, unturned', () => {
    const { doc } = designToDocument(withAsm([], asm('Drawer', [FRONT], ['A', [0, 0, 0]], ['B', [0, 5, 0]], ['C', [0, 10, 0]])));
    expect(doc.definitions).toHaveLength(1);
    expect(doc.instances.map((i) => i.definition)).toEqual(Array(3).fill(doc.definitions[0].id));
    expect(doc.instances.every((i) => i.rotation === 0)).toBe(true);
  });

  it('dedupes a placement name against a loose part (review focus 2)', () => {
    const { doc, authored } = designToDocument(withAsm([part('Drawer', [30, 0, 0], [4, 1, 4])], asm('Drawer', [FRONT], ['Drawer', [0, 0, 0]])));
    const flatNames = flatDocument(doc).boards.map((b) => b.name);
    expect(new Set(flatNames).size).toBe(flatNames.length);
    for (const n of flatNames) expect(authored.parts.has(n)).toBe(true);
  });

  it('dedupes three placements all named "Drawer", and the index follows (review focus 2)', () => {
    const { doc, authored } = designToDocument(withAsm([], asm('Drawer', [FRONT], ['Drawer', [0, 0, 0]], ['Drawer', [0, 5, 0]], ['Drawer', [0, 10, 0]])));
    const stored = doc.instances.map((i) => i.name);
    expect(new Set(stored).size).toBe(3);
    expect(authored.placements.get('Drawer')).toEqual(stored);
    expect([...authored.parts.keys()].sort()).toEqual(flatDocument(doc).boards.map((b) => b.name).sort());
  });

  it('indexes every flat display name back to what the model wrote', () => {
    const { doc, authored } = designToDocument(withAsm(
      [part('Top', [0, 10, 0], [20, 1, 20])],
      asm('Drawer', [FRONT, part('Side', [0, 0, 0.75], [0.75, 4, 10])], ['Upper', [0, 5, 0]], ['Lower', [0, 0, 0]]),
    ));
    const flat = flatDocument(doc).boards.map((b) => b.name).sort();
    expect([...authored.parts.keys()].sort()).toEqual(flat);
    expect(authored.parts.get(`Upper${NAME_SEPARATOR}Side`)).toEqual({ label: `Drawer${NAME_SEPARATOR}Side`, assembly: 'Drawer', placement: 'Upper' });
    expect(authored.parts.get('Top')).toEqual({ label: 'Top', assembly: null, placement: null });
    expect(authored.placements.get('Drawer')).toEqual(['Upper', 'Lower']);
  });

  it('keeps two same-named assemblies apart in the index (review focus 2)', () => {
    const { authored } = designToDocument(withAsm([], asm('Box', [FRONT], ['A', [0, 0, 0]]), asm('Box', [FRONT], ['B', [20, 0, 0]])));
    expect([...authored.placements.keys()]).toHaveLength(2);
  });

  it('drops an unplaced assembly and an all-rejected one, and says so', () => {
    const { doc, rejected } = designToDocument(withAsm(
      [part('Top', [0, 0, 0], [20, 1, 20])],
      asm('Ghost', [FRONT]),
      asm('Thin', [part('Sliver', [0, 0, 0], [10, 0.01, 1])], ['T', [0, 0, 0]]),
    ));
    expect(rejected).toEqual([
      { name: 'Ghost', reason: 'unplaced' },
      { name: `Sliver (in assembly Thin)`, reason: 'too-small' },
      { name: 'Thin', reason: 'empty' },
    ]);
    expect(doc.definitions).toHaveLength(0);
    expect(doc.instances).toHaveLength(0);
  });

  it('rejects a placement with a non-finite origin and keeps the others', () => {
    const { doc, rejected } = designToDocument(withAsm([], asm('Drawer', [FRONT], ['Bad', [Number.NaN, 0, 0]], ['Good', [0, 0, 0]])));
    expect(rejected).toEqual([{ name: 'Bad (placement of Drawer)', reason: 'not-finite' }]);
    expect(doc.instances.map((i) => i.name)).toEqual(['Good']);
  });

  it('reports an assembly whose placements are all non-finite as unplaced (F7)', () => {
    const { doc, rejected } = designToDocument(withAsm([part('Top', [0, 0, 0], [20, 1, 20])], asm('Drawer', [FRONT], ['A', [Number.NaN, 0, 0]], ['B', [0, Infinity, 0]])));
    expect(rejected).toEqual([
      { name: 'A (placement of Drawer)', reason: 'not-finite' },
      { name: 'B (placement of Drawer)', reason: 'not-finite' },
      { name: 'Drawer', reason: 'unplaced' },
    ]);
    expect(doc.instances).toHaveLength(0);
  });

  it('rejects a loose part at 1.1e307 (centring overflow) and keeps the rest (F3)', () => {
    const { doc, rejected } = designToDocument(design(part('Far', [1.1e307, 0, 0], [10, 1, 1]), part('Good', [0, 0, 0], [10, 1, 1])));
    expect(rejected).toEqual([{ name: 'Far', reason: 'not-finite' }]);
    expect(worldParts(doc).map((b) => b.name)).toEqual(['Good']);
  });

  it('rejects the only placement at 1.1e307 and reports the assembly unplaced (F3)', () => {
    const { doc, rejected } = designToDocument(withAsm([], asm('Drawer', [FRONT], ['Far', [1.1e307, 0, 0]])));
    expect(rejected).toEqual([
      { name: 'Far (placement of Drawer)', reason: 'not-finite' },
      { name: 'Drawer', reason: 'unplaced' },
    ]);
    expect(doc.boards).toHaveLength(0);
    expect(doc.instances).toHaveLength(0);
  });

  it('accepts exactly MAX_MAGNITUDE and rejects one grid step beyond it (F3)', () => {
    expect(MAX_MAGNITUDE).toBe(10_000);
    const ok = designToDocument(design(part('Edge', [10000, 0, 0], [10, 1, 1]), part('Big', [0, 0, 0], [10000, 1, 1])));
    expect(ok.rejected).toEqual([]);
    const bad = designToDocument(design(part('Edge', [10000.0625, 0, 0], [10, 1, 1]), part('Big', [0, 0, 0], [10000.0625, 1, 1]), part('Ok', [0, 0, 0], [1, 1, 1])));
    expect(bad.rejected.map((r) => r.name)).toEqual(['Edge', 'Big']);
    const pl = designToDocument(withAsm([], asm('Drawer', [FRONT], ['In', [10000, 0, 0]], ['Out', [0, 10000.0625, 0]])));
    expect(pl.rejected).toEqual([{ name: 'Out (placement of Drawer)', reason: 'not-finite' }]);
  });

  it('replaces the name separator in model names so flat names stay unambiguous (F4)', () => {
    const { doc, authored } = designToDocument(withAsm(
      [part(`D1${NAME_SEPARATOR}Front`, [30, 0, 0], [4, 1, 4])],
      asm('Drawer', [FRONT], ['D1', [0, 0, 0]]),
    ));
    const names = flatDocument(doc).boards.map((b) => b.name);
    expect(new Set(names).size).toBe(names.length);
    expect(names).toContain('D1 > Front');
    expect(authored.parts.get('D1 > Front')).toEqual({ label: 'D1 > Front', assembly: null, placement: null });
    expect(authored.parts.get(`D1${NAME_SEPARATOR}Front`)).toMatchObject({ assembly: 'Drawer' });
  });

  it('survives another migrateDocument unchanged', () => {
    const { doc } = designToDocument(withAsm([part('Top', [0, 10, 0], [20, 1, 20])], asm('Drawer', [FRONT], ['A', [0, 0, 0]], ['B', [0, 5, 0]])));
    expect(migrateDocument(JSON.parse(JSON.stringify(doc)))).toEqual(doc);
  });
});

describe('parseDesign', () => {
  const asm = (over: Record<string, unknown> = {}) => ({
    name: 'Drawer', parts: [part('Front', [0, 0, 0], [10, 4, 0.75])], placements: [{ name: 'Drawer 1', at: v(0, 0, 0) }], ...over,
  });
  it('rejects a design with no parts anywhere, even with an assembly (F7)', () => {
    expect(parseDesign({ name: 'T', parts: [], assemblies: [{ name: 'A', parts: [], placements: [{ name: 'P', at: v(0, 0, 0) }] }] })).toBeNull();
  });
  it('accepts a well-formed design', () => {
    const d = design(part('A', [0, 0, 0], [1, 2, 3]));
    expect(parseDesign(JSON.parse(JSON.stringify(toWireDesign(d))))).toEqual(d);
  });
  it('accepts a design with assemblies', () => {
    const d = { ...design(part('A', [0, 0, 0], [1, 2, 3])), assemblies: [asm()] };
    expect(parseDesign(JSON.parse(JSON.stringify(toWireDesign(d))))).toEqual(d);
  });
  it('accepts a design whose only parts are in assemblies', () => {
    const d = { name: 'x', parts: [], assemblies: [asm()] };
    expect(parseDesign(toWireDesign(d))).toEqual(d);
  });
  const okPart = { name: 'A', role: '', angles: [], holes: [], bands: [], profiles: [], material: 'pine', at: v(0, 0, 0), size: v(1, 1, 1) };
  it.each([
    null, 42, {}, { name: 'x' },
    { name: 'x', parts: [], assemblies: [] },                                   // no parts at all
    { name: 'x', parts: [okPart] },                                             // assemblies missing
    { name: 'x', parts: [{ ...okPart, role: undefined }], assemblies: [] },     // role missing
    { name: 'x', parts: [{ ...okPart, at: { x: 0, y: 0 } }], assemblies: [] },
    { name: 'x', parts: [{ ...okPart, material: 'constructor' }], assemblies: [] },
    { name: 'x', parts: [{ ...okPart, material: 'unobtanium' }], assemblies: [] },
    { name: 'x', parts: [okPart], assemblies: [{ name: 'D', parts: [{ ...okPart, material: 'unobtanium' }], placements: [] }] },
    { name: 'x', parts: [okPart], assemblies: [{ name: 'D', parts: [okPart], placements: [{ name: 'P', at: { x: 0, y: 0 } }] }] },
    { name: 'x', parts: [okPart], assemblies: [{ name: 'D', parts: [okPart] }] },  // placements missing
    { name: 'x', parts: [okPart], assemblies: [{ parts: [okPart], placements: [] }] }, // name missing
  ])('rejects %j', (bad) => {
    expect(parseDesign(bad)).toBeNull();
  });
  // fu 1081 (brad-point spec §6; fu 1078's boolean `point` before it): `bottom` is required, one of three.
  const hole = { face: '+z', diameter: 0.25, depth: 0.375, through: false, offset: v(0.5, 0.5, 1), toward: '+x', count: 1, pitch: 0 };
  it.each([{ ...hole }, { ...hole, bottom: 'pointed' }, { ...hole, bottom: true }, { ...hole, bottom: 'Brad' }, { ...hole, point: true }])('rejects a hole row whose bottom is not flat, twist or brad: %j', (h) => {
    expect(parseDesign({ name: 'x', parts: [{ ...okPart, holes: [h] }], assemblies: [] })).toBeNull();
  });
  it('carries a hole row\'s bottom both ways (wire and back)', () => {
    for (const bottom of ['flat', 'twist', 'brad'] as const) {
      const d = design({ ...part('A', [0, 0, 0], [4, 4, 1]), holes: [{ ...hole, bottom } as never] });
      const wire = JSON.parse(JSON.stringify(toWireDesign(d)));
      expect(wire.parts[0].holes[0].bottom).toBe(bottom);
      expect(parseDesign(wire)!.parts[0]!.holes![0]!.bottom).toBe(bottom);
    }
  });
  it('the wire writes bottom: "flat" for an internal row with none', () => {
    const d = design({ ...part('A', [0, 0, 0], [4, 4, 1]), holes: [{ ...hole } as never] });
    expect((toWireDesign(d) as { parts: { holes: { bottom: unknown }[] }[] }).parts[0]!.holes[0]!.bottom).toBe('flat');
  });
});

describe('DESIGN_SCHEMA', () => {
  it('defines the part and the direction once, in $defs, and references them (the API caps the compiled grammar)', () => {
    // Measured 2026-10-14: the same schema with the part written out twice (loose and in assemblies) was refused with
    // 400 "The compiled grammar is too large"; with $defs it compiled.
    const raw = DESIGN_SCHEMA as any;
    expect(raw.properties.parts.items).toEqual({ $ref: '#/$defs/part' });
    expect(raw.properties.assemblies.items.properties.parts.items).toEqual({ $ref: '#/$defs/part' });
    expect(raw.$defs.dir).toEqual({ type: 'string', enum: ['+x', '-x', '+y', '-y', '+z', '-z'] });
    const text = JSON.stringify(DESIGN_SCHEMA);
    expect(text.split('"+x","-x","+y","-y","+z","-z"').length - 1).toBe(1);
    expect(text.split('"material":').length - 1).toBe(1);
  });
  it("offers MATERIALS' keys but glass (glass spec G6)", () => {
    const parts = (SCHEMA as any).properties.parts.items;
    expect(parts.properties.material.enum).toEqual(Object.keys(MATERIALS).filter((m) => m !== 'glass'));
  });
  it('sets additionalProperties: false on every object', () => {
    const walk = (s: any): boolean =>
      s.type === 'array' ? walk(s.items)
        : s.type !== 'object' || (s.additionalProperties === false && Object.values(s.properties).every(walk));
    expect(walk(SCHEMA)).toBe(true);
  });
  it('requires role, assemblies and placements', () => {
    const s = SCHEMA as any;
    expect(s.required).toEqual(['name', 'parts', 'assemblies']);
    expect(s.properties.parts.items.required).toEqual(['name', 'role', 'material', 'at', 'size', 'angles', 'holes', 'bands', 'profiles']);
    const a = s.properties.assemblies.items;
    expect(a.required).toEqual(['name', 'parts', 'placements']);
    expect(a.properties.parts.items).toEqual(s.properties.parts.items);
    expect(a.properties.placements.items.required).toEqual(['name', 'at']);
  });
});

describe('parseDesign — normalised copy', () => {
  it('drops keys the schema does not have, at every level', () => {
    const raw = {
      name: 'x', extra: 1,
      parts: [{ name: 'A', role: '', angles: [], holes: [], bands: [], profiles: [], material: 'pine', at: v(0, 0, 0), size: v(1, 1, 1), grain: 'width', junk: true, tapers: [], angleFaults: ['x'] }],
      assemblies: [{ name: 'D', note: 'n', parts: [{ name: 'F', role: '', angles: [], holes: [], bands: [], profiles: [], material: 'pine', at: v(0, 0, 0), size: v(1, 1, 1), grain: 'width' }],
        placements: [{ name: 'P', at: { x: 0, y: 0, z: 0, w: 9 }, extra: 2 }] }],
    };
    const d = parseDesign(raw)!;
    expect(d).toEqual({
      name: 'x',
      parts: [{ name: 'A', role: '', miters: [], bevels: [], chamfers: [], curves: [], holes: [], bands: [], tapers: [], profiles: [], material: 'pine', at: v(0, 0, 0), size: v(1, 1, 1) }],
      assemblies: [{ name: 'D', parts: [{ name: 'F', role: '', miters: [], bevels: [], chamfers: [], curves: [], holes: [], bands: [], tapers: [], profiles: [], material: 'pine', at: v(0, 0, 0), size: v(1, 1, 1) }], placements: [{ name: 'P', at: v(0, 0, 0) }] }],
    });
    expect(d).not.toBe(raw);
  });
});

describe('designToDocument — options', () => {
  it('uses a valid grain on the part, and ignores an invalid one', () => {
    const { doc } = designToDocument(design(
      { ...part('A', [0, 0, 0], [10, 1, 4]), grain: 'width' },
      { ...part('B', [0, 1, 0], [10, 1, 4]), grain: 'diagonal' as never },
    ));
    expect(worldParts(doc).map((b) => b.grain)).toEqual(['width', 'length']);
  });

  it('with centre: false keeps X and Z, and still puts the lowest part on the floor', () => {
    const { doc } = designToDocument(design(
      part('A', [10, 5, 20], [4, 1, 2]),
      part('B', [14, 5, 20], [4, 1, 2]),
    ), { centre: false });
    expect(doc.boards.map((b) => b.position)).toEqual([[10, 0, 20], [14, 0, 20]]);
  });

  it('with centre: false a design the model lowered stays lowered (review focus 1)', () => {
    // The model removed a 4in toe kick and lowered the case onto the floor.
    const { doc } = designToDocument(design(part('Case', [0, 0, 0], [20, 30, 12])), { centre: false });
    expect(doc.boards[0].position).toEqual([0, 0, 0]);
  });

  it('shifts instance origins, never definition-local coordinates, with centre: false', () => {
    const { doc } = designToDocument({ name: 'T', parts: [], assemblies: [{ name: 'D', parts: [part('F', [0, 0, 0], [10, 4, 0.75])],
      placements: [{ name: 'P', at: v(7, 3, 9) }] }] }, { centre: false });
    expect(doc.instances[0].position).toEqual([7, 0, 9]);
    expect(doc.definitions[0].boards[0].position).toEqual([0, 0, 0]);
  });
});

describe('tapers in the design (AI-tapers spec §2)', () => {
  // The internal part (designToDocument's input) and its wire form (parseDesign's input: merged `angles`, AI-profiles R2).
  const legPart = (tapers: unknown) => ({ name: 'Leg', role: 'leg', material: 'oak', at: { x: 0, y: 0, z: 0 }, size: { x: 1.75, y: 28, z: 1.75 }, tapers, miters: [], bevels: [], chamfers: [], holes: [], bands: [] });
  const taperAngle = (t: { faces: unknown; toward: unknown; start: unknown; amount: unknown; [k: string]: unknown }) => {
    const { faces, toward, start, amount, ...rest } = t;
    return { kind: 'taper', dirs: faces, toward, values: [start, amount], ...rest };
  };
  const json = (tapers: { faces: unknown; toward: unknown; start: unknown; amount: unknown }[]) => ({ name: 'T', parts: [{ name: 'Leg', role: 'leg', material: 'oak', at: { x: 0, y: 0, z: 0 }, size: { x: 1.75, y: 28, z: 1.75 },
    angles: tapers.map(taperAngle), holes: [], bands: [], profiles: [] }], assemblies: [] });

  it('the schema requires angles on every part, with Dir enums', () => {
    const part = ((SCHEMA as any).properties).parts.items;
    expect(part.required).toContain('angles');
    expect(part.properties.angles.items.properties.toward.enum).toEqual(['+x', '-x', '+y', '-y', '+z', '-z']);
    expect(part.properties.angles.items.properties.dirs.items.enum).toEqual(['+x', '-x', '+y', '-y', '+z', '-z']);
    expect(part.properties.angles.items.required).toEqual(['kind', 'dirs', 'toward', 'values']);
  });
  it('parseDesign refuses a part without angles or with a malformed taper, and copies only schema fields', () => {
    const { angles: _a, ...noAngles } = json([]).parts[0]!;
    expect(parseDesign({ name: 'T', parts: [noAngles], assemblies: [] })).toBeNull();
    expect(parseDesign(json([{ faces: ['up'], toward: '-y', start: 1, amount: 1 }]))).toBeNull();
    expect(parseDesign(json([{ faces: ['+x'], toward: '-y', start: '1', amount: 1 }]))).toBeNull();
    const ok = parseDesign(json([{ faces: ['+x'], toward: '-y', start: 22, amount: 0.5, extra: 1 } as never]))!;
    expect(ok.parts[0]!.tapers).toEqual([{ faces: ['+x'], toward: '-y', start: 22, amount: 0.5 }]);
  });
  it('converts a tapered leg to stored tapers that read back in world words', () => {
    const { doc, rejected } = designToDocument(parseDesign(json([{ faces: ['+z', '+x'], toward: '-y', start: 22, amount: 0.5 }]))!);
    expect(rejected).toEqual([]);
    const leg = doc.boards[0]! as Board;
    expect(leg.angleCuts.every((c) => c.kind === 'taper')).toBe(true);
    expect(worldTapers(leg)).toEqual([{ faces: ['+x', '+z'], toward: '-y', start: 22, amount: 0.5 }]);
  });
  it('snaps start and amount like size, unless exact', () => {
    const d = parseDesign(json([{ faces: ['+x'], toward: '-y', start: 22.03, amount: 0.51 }]))!;
    expect(worldTapers(designToDocument(d).doc.boards[0]! as Board)).toEqual([{ faces: ['+x'], toward: '-y', start: 22, amount: 0.5 }]);
    const kept = designToDocument(d, { exact: new Set([22.03, 0.51]) }).doc.boards[0]! as Board;
    expect(worldTapers(kept)).toEqual([{ faces: ['+x'], toward: '-y', start: 22.03, amount: 0.51 }]);
  });
  it('rejects the part on a broken taper rule, naming the part and the rule', () => {
    const { doc, rejected } = designToDocument(parseDesign(json([{ faces: ['+z'], toward: '-x', start: 1, amount: 0.25 }]))!);
    expect(doc.boards).toEqual([]);
    expect(rejected).toEqual([{ name: 'Leg', reason: 'taper', detail: expect.stringContaining('Leg has a taper toward -x') }]);
    expect(rejectedViolations(rejected)[0]!.message).toBe(rejected[0]!.detail);
  });
  it('rejects a non-finite taper number in taper words, not position-or-size words (fu 313)', () => {
    for (const bad of [{ start: Infinity, amount: 0.5 }, { start: 20, amount: NaN }, { start: 20, amount: 20_000 }]) {
      const { rejected } = designToDocument({ name: 'T', parts: [legPart([{ faces: ['+x'], toward: '-y', ...bad }]) as never] });
      expect(rejected).toEqual([{ name: 'Leg', reason: 'taper', detail: 'Leg has a taper whose start or amount is not a finite number or is beyond 10,000in.' }]);
    }
  });
  it('an untapered part converts exactly as before (angleCuts: [])', () => {
    expect((designToDocument(parseDesign(json([]))!).doc.boards[0]! as Board).angleCuts).toEqual([]);
  });
});

describe('miters, bevels and chamfers in the design (AI-angles spec §5)', () => {
  const v = (x: number, y: number, z: number) => ({ x, y, z });
  const base = { role: '', material: 'oak', tapers: [], miters: [], bevels: [], chamfers: [], holes: [], bands: [] };
  it('the schema: one strict angles array carries every kind (AI-profiles spec R2)', () => {
    const part = (SCHEMA as any).properties.parts.items;
    expect(part.properties.angles.items.properties.kind.enum).toEqual(['taper', 'miter', 'bevel', 'chamfer', 'arch', 'bow', 'corner']);
    expect(part.properties.angles.items.additionalProperties).toBe(false);
    for (const k of ['miters', 'bevels', 'chamfers']) expect(part.properties).not.toHaveProperty(k);
  });
  it('parseDesign refuses a part without angles, and copies only schema fields', () => {
    const p = { name: 'Top', role: '', material: 'oak', angles: [], holes: [], bands: [], profiles: [], at: v(0, 0, 0), size: v(18, 0.75, 12) };
    const { angles: _a, ...noAngles } = p;
    expect(parseDesign({ name: 'T', parts: [{ ...noAngles, miters: [], bevels: [], chamfers: [], tapers: [] }], assemblies: [] })).toBeNull();
    const ok = parseDesign({ name: 'T', parts: [{ ...p, angles: [{ kind: 'chamfer', dirs: ['+y', '+z'], toward: '+y', values: [0.125, 0.125], extra: 1 }] }], assemblies: [] });
    expect(ok!.parts[0]!.chamfers).toEqual([{ edge: ['+y', '+z'], legs: [0.125, 0.125] }]);
  });
  it('a chamfered top converts: the chamfer is stored on the faces it names, legs snapped', () => {
    const { doc, rejected } = designToDocument({ name: 'T', parts: [
      { name: 'Top', ...base, at: v(0, 0, 0), size: v(18, 0.75, 12), chamfers: [{ edge: ['+y', '+z'], legs: [0.13, 0.13] }] },
    ] }, { centre: false });
    expect(rejected).toEqual([]);
    const b = doc.boards[0] as Board;
    expect(b.angleCuts).toHaveLength(1);
    expect(worldAngles(b)!.chamfers).toEqual([{ edge: ['+y', '+z'], legs: [0.125, 0.125] }]);
  });
  it('a flat mitered picture frame converts and checks with no overlap (Review Focus 1)', () => {
    // 12 x 12 outside, 1.5 wide, 3/4 thick, lying on the floor (Y up). Each member its full outside length; the
    // corners overlap as boxes, the miters (long point outside) remove it.
    const m = (end: string, longPoint: string) => ({ end, longPoint, angle: 45 });
    const { doc, rejected } = designToDocument({ name: 'Frame', parts: [
      { name: 'Front', ...base, at: v(0, 0, 0), size: v(12, 0.75, 1.5), miters: [m('-x', '-z'), m('+x', '-z')] },
      { name: 'Back', ...base, at: v(0, 0, 10.5), size: v(12, 0.75, 1.5), miters: [m('-x', '+z'), m('+x', '+z')] },
      { name: 'Left', ...base, at: v(0, 0, 0), size: v(1.5, 0.75, 12), miters: [m('-z', '-x'), m('+z', '-x')] },
      { name: 'Right', ...base, at: v(10.5, 0, 0), size: v(1.5, 0.75, 12), miters: [m('-z', '+x'), m('+z', '+x')] },
    ] } as never, { centre: false });
    expect(rejected).toEqual([]);
    expect(checkDesign(flatDocument(doc), { width: null, depth: null, height: null, maxParts: 10 })).toEqual([]);
  });
  it('a fault rejects the part, worded for the model', () => {
    const { rejected } = designToDocument({ name: 'T', parts: [
      { name: 'Rail', ...base, at: v(0, 0, 0), size: v(18, 3, 0.75), miters: [{ end: '+y', longPoint: '-z', angle: 45 }] },
    ] } as never);
    expect(rejected).toEqual([{ name: 'Rail', reason: 'angle', detail: expect.stringMatching(/^Rail has a miter at \+y, which is not an end of the part/) }]);
  });
  it('angle cuts leaving no wood together are rejected (bodies empty)', () => {
    const { rejected } = designToDocument({ name: 'T', parts: [
      { name: 'Stick', ...base, at: v(0, 0, 0), size: v(10, 1, 1), chamfers: [
        { edge: ['+y', '+z'], legs: [1, 1] }, { edge: ['-y', '-z'], legs: [1, 1] },
      ] },
    ] } as never);
    expect(rejected.map((r) => r.reason)).toEqual(['angle']);
  });
  it('tapers first, then miters, bevels, chamfers — one stored order whatever the model wrote', () => {
    const p = { name: 'Leg', ...base, at: v(0, 0, 0), size: v(1.75, 28, 1.75),
      tapers: [{ faces: ['+x'], toward: '-y', start: 20, amount: 0.25 }], chamfers: [{ edge: ['-x', '-z'], legs: [0.125, 0.125] }, { edge: ['-x', '+z'], legs: [0.125, 0.125] }] };
    const a = designToDocument({ name: 'T', parts: [p] } as never).doc.boards[0] as Board;
    const b = designToDocument({ name: 'T', parts: [{ ...p, chamfers: [...p.chamfers].reverse() }] } as never).doc.boards[0] as Board;
    expect(a.angleCuts.map((c) => c.kind)).toEqual(['taper', 'chamfer', 'chamfer']);
    expect(b.angleCuts.map(({ id: _i, ...c }) => c)).toEqual(a.angleCuts.map(({ id: _i, ...c }) => c));
  });
  it('exactAngles keeps a stored slope; without it the angle is rounded to 0.1°', () => {
    const p = { name: 'Rail', ...base, at: v(0, 0, 0), size: v(18, 3, 0.75), miters: [{ end: '+x', longPoint: '-z', angle: 37.4999 }] };
    const plain = designToDocument({ name: 'T', parts: [p] } as never, { centre: false }).doc.boards[0] as Board;
    expect(plain.angleCuts[0]!.points[1][1]).toBe(0.75 * miterRatio(37.5));
    const kept = designToDocument({ name: 'T', parts: [p] } as never, { centre: false, exactAngles: new Map([[37.4999, 0.77]]) }).doc.boards[0] as Board;
    expect(kept.angleCuts[0]!.points[1][1]).toBe(0.75 * 0.77);
  });
});

describe('the design schema per catalog (custom materials spec §6)', () => {
  const ash = { id: 'm-s-ash1', label: 'Ash', color: '#d8c8a8', kind: 'solid' as const };
  const ashPart = { name: 'A', role: 'top', material: 'm-s-ash1', at: { x: 0, y: 0, z: 0 }, size: { x: 10, y: 1, z: 10 }, tapers: [], miters: [], bevels: [], chamfers: [], holes: [], bands: [], profiles: [] };
  const ashWire = toWireDesign({ name: 'X', parts: [ashPart] }) as { parts: unknown[] };
  it("Generate's schema is byte-identical to the last live-compiled schema", () => {
    // The API's compiled-grammar cap (fu 322) is checked live on these bytes. Re-captured 2026-10-23 with the holes array
    // (AI-holes spec §2.2): the old bytes plus `holes` exactly; Refine's form of it (two custom materials, 2,952 chars)
    // compiled, req_011CgJGkuYyCJ51nxdbdHDTn. Re-captured 2026-10-23 with `bands` (AI-bands spec §2.2) and `vec3` moved into
    // `$defs`: the first form (vec3 inline) was refused, req_011CgJpd3fNoqKzSmffAtj5M; Refine's form of this one (a custom
    // solid, a custom sheet, a custom solid band type; 2,911 chars) compiled, req_011CgJpkiPjQyZQA8DGccLtW. Re-captured
    // 2026-10-23 with the four angle arrays merged into `angles` and `profiles` added (AI-profiles spec R1, R2): Refine's
    // form (the same customs; 2,800 chars) compiled, req_011CgK3FpwL6Fshe5BsSWfuC. Re-captured 2026-10-31 with `arch`, `bow`,
    // `corner` added to `angles`' kind enum (AI-curves spec §3.1, §3.3): Refine's form (the same customs; 2,822 chars)
    // compiled, req_011CgasZizY9hCFmnzx9bw7d; the upper bound (6 custom materials, 4 band types; 2,963 chars) compiled,
    // req_011Cgasacn1amWZzWvekwpy5.
    // 2026-11-30 (fu 275): `chamfer` appended to profiles' kind enum (one enum value, nothing else); its live compile is OWED (Task 4).
    // 2026-12-14 (fu 1081, brad-point spec §6): a hole row's `bottom` enum (flat, twist, brad) in place of fu 1078's boolean
    // `point`: Refine's form (2,885 chars) compiled, req_011Ci2Q9y4soMXiMj8FFBS2p; the upper bound (6 custom materials, 4
    // band types; 3,036 chars) compiled, req_011Ci2QAT6rLueEoX7Xe2Ruw. Generate's built-in form: 2,826 chars.
    // Change it only after a new live compile.
    expect(JSON.stringify(DESIGN_SCHEMA)).toBe(builtinSchemaRaw.trim());
    expect(JSON.stringify(designSchema(builtInCatalog()))).toBe(builtinSchemaRaw.trim());
    expect(JSON.stringify(designSchema())).toBe(builtinSchemaRaw.trim());
  });
  it("Refine's schema adds the project's ids to the material enum, still defined once in $defs", () => {
    const s = designSchema(catalogOf({ materials: [ash] })) as { $defs: { part: { properties: { material: { enum: string[] } } } } };
    expect(s.$defs.part.properties.material.enum).toEqual([...Object.keys(MATERIALS).filter((m) => m !== 'glass'), 'm-s-ash1']);
    const glazed = designSchema(catalogOf({ materials: [ash] }), undefined, true) as typeof s;
    expect(glazed.$defs.part.properties.material.enum).toEqual([...Object.keys(MATERIALS), 'm-s-ash1']);
    expect(JSON.stringify(s).match(/"enum":\["pine"/g)).toHaveLength(1);
  });
  it('parseDesign accepts a custom id only with a catalog that knows it', () => {
    const design = { name: 'X', assemblies: [], parts: ashWire.parts };
    expect(parseDesign(design)).toBeNull();
    expect(parseDesign(design, catalogOf({ materials: [] }))).toBeNull();
    expect(parseDesign(design, catalogOf({ materials: [ash] }))?.parts[0]!.material).toBe('m-s-ash1');
    const inAssembly = { name: 'X', parts: [], assemblies: [{ name: 'S', parts: ashWire.parts, placements: [{ name: 'S1', at: { x: 0, y: 0, z: 0 } }] }] };
    expect(parseDesign(inAssembly)).toBeNull();
    expect(parseDesign(inAssembly, catalogOf({ materials: [ash] }))?.assemblies![0]!.parts[0]!.material).toBe('m-s-ash1');
  });
  it('designToDocument keeps a custom material only when given the list that defines it', () => {
    const design = { name: 'X', assemblies: [], parts: [ashPart] };
    const kept = designToDocument(design, { materials: [ash] }).doc;
    expect((kept.boards[0] as Board).material).toBe('m-s-ash1');
    expect(kept.materials).toEqual([ash]);
    const lost = designToDocument(design).doc;
    expect((lost.boards[0] as Board).material).toBe('pine');
    expect(lost.materials).toEqual([]);
  });
});

describe('holes in the design (AI-holes spec §2.1)', () => {
  const base = { role: '', material: 'oak', tapers: [], miters: [], bevels: [], chamfers: [], holes: [], bands: [] };
  const wireBase = { role: '', material: 'oak', angles: [], holes: [], bands: [], profiles: [] };
  const row = { face: '+x', diameter: 0.25, depth: 0.375, through: false, offset: { x: 0.75, y: 6, z: 2 }, toward: '+y', count: 20, pitch: 1.25, bottom: 'flat' };
  it('the schema: holes is required, before bands and profiles, and each row is strict with exactly the nine fields (bottom: fu 1081, the boolean point of fu 1078 before it)', () => {
    const raw = DESIGN_SCHEMA as any;
    const part = raw.$defs.part;
    expect(Object.keys(part.properties).at(-3)).toBe('holes');
    expect(part.required.at(-3)).toBe('holes');   // `bands` (AI-bands spec §2.2) and `profiles` (AI-profiles spec §2.1) follow it
    const item = part.properties.holes.items;
    expect(Object.keys(item.properties)).toEqual(['face', 'diameter', 'depth', 'through', 'offset', 'toward', 'count', 'pitch', 'bottom']);
    expect(item.required).toEqual(['face', 'diameter', 'depth', 'through', 'offset', 'toward', 'count', 'pitch', 'bottom']);
    expect(item.properties.bottom).toEqual({ type: 'string', enum: ['flat', 'twist', 'brad'] });
    expect(item.additionalProperties).toBe(false);
    // The direction is referenced, never inlined (inv 48; fu 322).
    expect(item.properties.face).toEqual({ $ref: '#/$defs/dir' });
    expect(item.properties.toward).toEqual({ $ref: '#/$defs/dir' });
    expect(item.properties.through).toEqual({ type: 'boolean' });
    expect((SCHEMA as any).properties.parts.items.properties.holes.items.properties.offset.required).toEqual(['x', 'y', 'z']);
  });
  it('parseDesign refuses a part without holes, keeps a valid row and drops an unknown key on a row', () => {
    const p = { name: 'Side', ...wireBase, at: v(0, 0, 0), size: v(0.75, 30, 12) };
    const { holes: _h, ...noHoles } = p;
    expect(parseDesign({ name: 'T', parts: [noHoles], assemblies: [] })).toBeNull();
    expect(parseDesign({ name: 'T', parts: [], assemblies: [{ name: 'D', parts: [noHoles], placements: [] }] })).toBeNull();
    const ok = parseDesign({ name: 'T', parts: [{ ...p, holes: [{ ...row, offset: { ...row.offset, w: 1 }, extra: 1 }] }], assemblies: [] });
    expect(ok!.parts[0]!.holes).toEqual([row]);
    expect(ok!.parts[0]!.holes![0]).not.toBe(row);
  });
  it.each([
    ['face', 'up'], ['toward', undefined], ['through', 'no'], ['diameter', '1/4'], ['depth', null], ['count', '2'], ['pitch', undefined],
    ['offset', { x: 0, y: 0 }], ['bottom', undefined], ['bottom', 'no'], ['bottom', false],
  ])('parseDesign refuses a row whose %s is %j', (k, bad) => {
    const p = { name: 'Side', ...wireBase, at: v(0, 0, 0), size: v(0.75, 30, 12), holes: [{ ...row, [k]: bad }] };
    expect(parseDesign({ name: 'T', parts: [p], assemblies: [] })).toBeNull();
  });
  // Final review I2: a huge FINITE number passes the raw check but snaps to Infinity (or past MAX_MAGNITUDE); the stored
  // numbers are checked after the grid, so the part is rejected with reason 'hole' instead of losing the row in the loader.
  // A part lying along x, so offset.x is the ALONG coordinate (on the face axis the plane rule would reject first).
  const flat = { ...row, face: '+z', offset: { x: 2, y: 6, z: 0.75 }, toward: '+x', count: 3 };
  it.each([
    ['diameter 1e308', { ...flat, diameter: 1e308 }],
    ['offset.x 1e307', { ...flat, offset: { ...flat.offset, x: 1e307 } }],
    ['offset.y 1e307 (across)', { ...flat, offset: { ...flat.offset, y: 1e307 } }],
    ['pitch 20000', { ...flat, pitch: 20_000 }],
  ])('a row with %s is rejected with reason hole', (_name, bad) => {
    const ok = designToDocument({ name: 'T', parts: [{ name: 'Shelf', ...base, at: v(0, 0, 0), size: v(30, 12, 0.75), holes: [flat] } as GeneratedPart] });
    expect(ok.rejected).toEqual([]);
    expect(flatDocument(ok.doc).boards[0]!.holes).toHaveLength(1);
    const { doc, rejected } = designToDocument({ name: 'T', parts: [{ name: 'Shelf', ...base, at: v(0, 0, 0), size: v(30, 12, 0.75), holes: [bad] } as GeneratedPart] });
    expect(rejected).toEqual([{ name: 'Shelf', reason: 'hole', detail: 'Shelf has a hole row on +z with a number that is not finite or is beyond 10,000in.' }]);
    expect(doc.boards).toEqual([]);
  });
});

describe('bands in the design (AI-bands spec §2.2, §3.1)', () => {
  const ash = { id: 'm-s-ash1', label: 'Ash', color: '#d8c8a8', kind: 'solid' as const };
  const birch = { id: 'm-v-birch', label: 'Birch', color: '#e0d0b0', kind: 'sheet-veneered' as const, sheet: { length: 96, width: 48 } };
  const maple: BandType = { id: 'id_maple', name: 'Maple edging', kind: 'solid', thickness: 0.25, lengthAllowance: 0.5, material: 'm-s-ash1', widthAllowance: 0.0625 };
  const base = { name: 'Top', role: '', material: 'oak', angles: [], holes: [], profiles: [], at: v(0, 0, 0), size: v(20, 0.75, 10) };

  it('the schema: bands is required, before profiles, and each item is strict with exactly edge and edging', () => {
    const part = (DESIGN_SCHEMA as any).$defs.part;
    expect(Object.keys(part.properties).at(-2)).toBe('bands');
    expect(part.required.at(-2)).toBe('bands');   // `profiles` follows it (AI-profiles spec §2.1)
    const item = part.properties.bands.items;
    expect(Object.keys(item.properties)).toEqual(['edge', 'edging']);
    expect(item.required).toEqual(['edge', 'edging']);
    expect(item.additionalProperties).toBe(false);
    expect(item.properties.edge).toEqual({ $ref: '#/$defs/dir' });
    expect(item.properties.edging.type).toBe('string');
  });
  it('vec3 is defined once in $defs and referenced (the compile probe, fu 322)', () => {
    const raw = DESIGN_SCHEMA as any;
    expect(raw.$defs.vec3.required).toEqual(['x', 'y', 'z']);
    expect(JSON.stringify(raw).match(/"x":\{/g)).toHaveLength(1);
    expect(raw.$defs.part.properties.at).toEqual({ $ref: '#/$defs/vec3' });
    expect(raw.$defs.part.properties.holes.items.properties.offset).toEqual({ $ref: '#/$defs/vec3' });
  });
  it('edgingKeys: veneer first, a solid built-in species yes, a sheet no', () => {
    const keys = edgingKeys(builtInCatalog(), [BUILT_IN_BAND]);
    expect(keys[0]).toBe('veneer');
    expect(keys).toContain('solid oak');
    expect(keys).not.toContain('solid plywood');
    expect(keys).not.toContain(BUILT_IN_BAND.id);
  });
  it('edgingKeys: a custom band type and a custom solid material appear; a custom sheet does not', () => {
    const keys = edgingKeys(catalogOf({ materials: [ash, birch] }), [BUILT_IN_BAND, maple]);
    expect(keys.slice(0, 2)).toEqual(['veneer', 'id_maple']);
    expect(keys).toContain('solid m-s-ash1');
    expect(keys).not.toContain('solid m-v-birch');
    const s = designSchema(catalogOf({ materials: [ash, birch] }), [BUILT_IN_BAND, maple]) as any;
    expect(s.$defs.part.properties.bands.items.properties.edging.enum).toEqual(keys);
  });
  it('parseDesign refuses a part without bands, or an edging outside the keys; keeps a valid band', () => {
    const p = { ...base, bands: [{ edge: '+z', edging: 'veneer' }] };
    const { bands: _b, ...noBands } = p;
    expect(parseDesign({ name: 'T', parts: [noBands], assemblies: [] })).toBeNull();
    expect(parseDesign({ name: 'T', parts: [], assemblies: [{ name: 'D', parts: [noBands], placements: [] }] })).toBeNull();
    expect(parseDesign({ name: 'T', parts: [{ ...p, bands: [{ edge: '+z', edging: 'solid plywood' }] }], assemblies: [] })).toBeNull();
    expect(parseDesign({ name: 'T', parts: [{ ...p, bands: [{ edge: 'up', edging: 'veneer' }] }], assemblies: [] })).toBeNull();
    const ok = parseDesign({ name: 'T', parts: [{ ...p, bands: [{ edge: '+z', edging: 'solid oak', extra: 1 }] }], assemblies: [] });
    expect(ok!.parts[0]!.bands).toEqual([{ edge: '+z', edging: 'solid oak' }]);
  });
  it('parseDesign takes the project band types: a custom type id is valid only when given', () => {
    const p = { ...base, bands: [{ edge: '-x', edging: 'id_maple' }] };
    expect(parseDesign({ name: 'T', parts: [p], assemblies: [] })).toBeNull();
    expect(parseDesign({ name: 'T', parts: [p], assemblies: [] }, builtInCatalog(), [BUILT_IN_BAND, maple])?.parts[0]!.bands).toEqual([{ edge: '-x', edging: 'id_maple' }]);
  });
});

describe('bands converted (AI-bands spec §3.1–3.2)', () => {
  const banded = (name: string, at: [number, number, number], bands: GeneratedPart['bands']): GeneratedPart => ({ ...part(name, at, [20, 0.75, 10], 'oak'), bands });
  const OAK = { kind: 'solid', thickness: 0.25, material: 'oak', name: 'Oak edging' };

  it('Generate: "solid oak" on +z becomes a stored band on that side and ONE minted Oak edging type; the load gate keeps it', () => {
    const { doc, rejected } = designToDocument(design(
      banded('Top', [0, 0, 0], [{ edge: '+z', edging: 'solid oak' }, { edge: '-x', edging: 'veneer' }]),
      banded('Shelf', [0, 10, 0], [{ edge: '+z', edging: 'solid oak' }]),
    ));
    expect(rejected).toEqual([]);
    expect(doc.bandTypes).toHaveLength(2);
    expect(doc.bandTypes[0]).toEqual(BUILT_IN_BAND);
    const oak = doc.bandTypes[1]!;
    expect(oak).toMatchObject(OAK);
    const top = flatDocument(doc).boards.find((b) => b.name === 'Top')!;
    expect(worldBands(top)).toEqual(expect.arrayContaining([{ edge: '+z', edging: oak.id }, { edge: '-x', edging: 'veneer' }]));
    expect(top.bands).toHaveLength(2);
    expect(top.cornerRule).toBe('long');
    expect(flatDocument(doc).boards.find((b) => b.name === 'Shelf')!.bands).toEqual([{ side: localToSide(top, '+z'), type: oak.id }]);
    // The round trip a saved file makes: bands and the minted type survive.
    const again = migrateDocument(JSON.parse(JSON.stringify(doc)));
    expect(again.bandTypes).toEqual(doc.bandTypes);
    expect(flatDocument(again).boards.find((b) => b.name === 'Top')!.bands).toEqual(top.bands);
  });

  it('a band-free Generate keeps createDocument\'s band types exactly', () => {
    const { doc } = designToDocument(design(part('Top', [0, 0, 0], [20, 0.75, 10])));
    expect(doc.bandTypes).toEqual(createDocument('x').bandTypes);
  });

  it('Review Focus 4: an assembly placed three times with a banded part mints ONE type; the band is on the definition part', () => {
    const a: GeneratedAssembly = { name: 'Bay', parts: [banded('Shelf', [0, 0, 0], [{ edge: '+z', edging: 'solid walnut' }])],
      placements: [{ name: 'Bay 1', at: v(0, 0, 0) }, { name: 'Bay 2', at: v(0, 0, 20) }, { name: 'Bay 3', at: v(0, 0, 40) }] };
    const { doc, rejected } = designToDocument({ name: 'T', parts: [], assemblies: [a] });
    expect(rejected).toEqual([]);
    expect(doc.bandTypes.filter((t) => t.kind === 'solid')).toHaveLength(1);
    const walnut = doc.bandTypes.find((t) => t.kind === 'solid')!;
    expect(walnut).toMatchObject({ material: 'walnut', name: 'Walnut edging', thickness: 0.25 });
    expect(doc.instances).toHaveLength(3);
    expect(doc.definitions).toHaveLength(1);
    expect((doc.definitions[0]!.boards[0] as Board).bands).toEqual([{ side: expect.anything(), type: walnut.id }]);
    expect(flatDocument(doc).boards.map((b) => b.bands.map((x) => x.type))).toEqual([[walnut.id], [walnut.id], [walnut.id]]);
  });

  it('a band on a broad face rejects the part with reason band, and the feedback names it', () => {
    const { doc, rejected } = designToDocument(design(banded('Top', [0, 0, 0], [{ edge: '+y', edging: 'veneer' }])));
    expect(rejected).toEqual([{ name: 'Top', reason: 'band', detail: 'Top has edging on a broad face (+y).' }]);
    expect(doc.boards).toEqual([]);
    expect(rejectedViolations(rejected).map((x) => x.message)).toEqual(['Top has edging on a broad face (+y).']);
  });

  it('two edgings on one edge reject the part (an assembly part is named in its assembly)', () => {
    const a: GeneratedAssembly = { name: 'Bay', parts: [banded('Shelf', [0, 0, 0], [{ edge: '+z', edging: 'veneer' }, { edge: '+z', edging: 'solid oak' }]), part('Side', [0, 1, 0], [20, 0.75, 10])],
      placements: [{ name: 'Bay 1', at: v(0, 0, 0) }] };
    const { rejected } = designToDocument({ name: 'T', parts: [], assemblies: [a] });
    expect(rejected).toEqual([{ name: 'Shelf (in assembly Bay)', reason: 'band', detail: 'Shelf (in assembly Bay) has two edgings on +z.' }]);
  });

  it('a faulted band (veneer on a 1in-thick part) is STORED, not rejected', () => {
    const { doc, rejected } = designToDocument(design({ ...part('Slab', [0, 0, 0], [20, 1, 10]), bands: [{ edge: '+x', edging: 'veneer' }] }));
    expect(rejected).toEqual([]);
    expect(flatDocument(doc).boards[0]!.bands).toHaveLength(1);
  });
});

describe('the merged angles form and profiles (AI-profiles spec R2, R6.4)', () => {
  const part0 = (over: Record<string, unknown> = {}) => ({ name: 'Leg', role: 'leg', material: 'oak', at: v(0, 0, 0), size: v(1.75, 28, 1.75),
    angles: [], holes: [], bands: [], profiles: [], ...over });
  const wire = (...parts: Record<string, unknown>[]) => ({ name: 'T', parts, assemblies: [] });
  const TAPER = { kind: 'taper', dirs: ['+x', '+z'], toward: '-y', values: [22, 0.375] };
  const MITER = { kind: 'miter', dirs: ['+y'], toward: '+x', values: [45] };
  const BEVEL = { kind: 'bevel', dirs: ['+x'], toward: '+y', values: [15] };
  const CHAMFER = { kind: 'chamfer', dirs: ['-x', '-z'], toward: '-x', values: [0.125, 0.25] };
  const PROFILE = { edge: ['+y', '+z'], kind: 'roundover', size: 0.25, fillet: 0, depth: 0, facing: 'face', allRound: false, start: 0, end: 20 };

  it('the schema: angles and profiles are required, the four old arrays are gone, each item strict', () => {
    const raw = (DESIGN_SCHEMA as any).$defs.part;
    expect(Object.keys(raw.properties)).toEqual(['name', 'role', 'material', 'at', 'size', 'angles', 'holes', 'bands', 'profiles']);
    expect(raw.required).toEqual(['name', 'role', 'material', 'at', 'size', 'angles', 'holes', 'bands', 'profiles']);
    for (const k of ['tapers', 'miters', 'bevels', 'chamfers']) expect(raw.properties).not.toHaveProperty(k);
    const a = raw.properties.angles.items;
    expect(a).toEqual({
      type: 'object',
      properties: { kind: { type: 'string', enum: ['taper', 'miter', 'bevel', 'chamfer', 'arch', 'bow', 'corner'] }, dirs: { type: 'array', items: { $ref: '#/$defs/dir' } },
        toward: { $ref: '#/$defs/dir' }, values: { type: 'array', items: { type: 'number' } } },
      required: ['kind', 'dirs', 'toward', 'values'],
      additionalProperties: false,
    });
    const p = raw.properties.profiles.items;
    expect(p).toEqual({
      type: 'object',
      properties: { edge: { type: 'array', items: { $ref: '#/$defs/dir' } }, kind: { type: 'string', enum: ['roundover', 'cove', 'ogee', 'bead', 'thumbnail', 'chamfer'] },
        size: { type: 'number' }, fillet: { type: 'number' }, depth: { type: 'number' }, facing: { type: 'string', enum: ['face', 'edge'] },
        allRound: { type: 'boolean' }, start: { type: 'number' }, end: { type: 'number' } },
      required: ['edge', 'kind', 'size', 'fillet', 'depth', 'facing', 'allRound', 'start', 'end'],
      additionalProperties: false,
    });
  });

  it('parseDesign splits angles by kind into the internal arrays, in array order (R2 table)', () => {
    const TAPER2 = { kind: 'taper', dirs: ['-x'], toward: '-y', values: [20, 0.25] };
    const d = parseDesign(wire(part0({ angles: [CHAMFER, TAPER, MITER, BEVEL, TAPER2], profiles: [PROFILE] })))!;
    const p = d.parts[0]!;
    expect(p.tapers).toEqual([{ faces: ['+x', '+z'], toward: '-y', start: 22, amount: 0.375 }, { faces: ['-x'], toward: '-y', start: 20, amount: 0.25 }]);
    expect(p.miters).toEqual([{ end: '+y', longPoint: '+x', angle: 45 }]);
    expect(p.bevels).toEqual([{ face: '+x', longPoint: '+y', angle: 15 }]);
    expect(p.chamfers).toEqual([{ edge: ['-x', '-z'], legs: [0.125, 0.25] }]);
    expect(p.profiles).toEqual([PROFILE]);
    expect(p).not.toHaveProperty('angleFaults');
    // A chamfer's toward is ignored (R2): any direction parses to the same chamfer.
    expect(parseDesign(wire(part0({ angles: [{ ...CHAMFER, toward: '+y' }] })))!.parts[0]!.chamfers).toEqual(p.chamfers);
  });

  it('parseDesign refuses a part with the old arrays, a malformed angle or a malformed profile', () => {
    expect(parseDesign(wire({ ...part0(), angles: undefined, tapers: [], miters: [], bevels: [], chamfers: [] }))).toBeNull();
    expect(parseDesign(wire({ ...part0(), profiles: undefined }))).toBeNull();
    expect(parseDesign({ name: 'T', parts: [], assemblies: [{ name: 'D', parts: [{ ...part0(), profiles: undefined }], placements: [] }] })).toBeNull();
    for (const bad of [{ ...MITER, kind: 'dado' }, { ...MITER, dirs: ['up'] }, { ...MITER, toward: undefined }, { ...MITER, values: ['45'] }, { ...MITER, dirs: '+y' }]) {
      expect(parseDesign(wire(part0({ angles: [bad] })))).toBeNull();
    }
    for (const bad of [{ ...PROFILE, kind: 'bevel' }, { ...PROFILE, facing: 'side' }, { ...PROFILE, allRound: 'no' }, { ...PROFILE, edge: ['+y', 'up'] },
      { ...PROFILE, size: '1/4' }, { ...PROFILE, end: undefined }]) {
      expect(parseDesign(wire(part0({ profiles: [bad] })))).toBeNull();
    }
  });

  it('toWireDesign(parseDesign(x)) is x, for every kind, loose and in an assembly', () => {
    const x = { name: 'T', parts: [part0({ angles: [TAPER, MITER, BEVEL, CHAMFER], profiles: [PROFILE, { ...PROFILE, kind: 'thumbnail', depth: 0.125, allRound: true }] })],
      assemblies: [{ name: 'D', parts: [part0({ name: 'F', angles: [{ ...TAPER, dirs: ['+x'] }, CHAMFER, { ...CHAMFER, dirs: ['+x', '+z'], toward: '+x' }] })], placements: [{ name: 'D1', at: v(1, 2, 3) }] }] };
    expect(toWireDesign(parseDesign(x)!)).toEqual(x);
    // Merged in the order tapers, miters, bevels, chamfers (R2: Refine's writer), each kind's own order kept.
    const mixed = toWireDesign(parseDesign(wire(part0({ angles: [CHAMFER, BEVEL, { ...MITER, values: [30] }, TAPER, MITER] })))!) as any;
    expect(mixed.parts[0].angles).toEqual([TAPER, { ...MITER, values: [30] }, MITER, BEVEL, CHAMFER]);
  });

  it('toWireDesign drops the TS-only fields, writes a chamfer toward as its first face, and defaults absent arrays', () => {
    const p: GeneratedPart = { ...part('Top', [0, 0, 0], [20, 0.75, 10]), grain: 'width', angleFaults: ['has a miter with 2 directions; a miter takes 1'],
      chamfers: [{ edge: ['+y', '+z'], legs: [0.125, 0.125] }],
      carry: { originalHoles: [], originalProfiles: [], originalCurves: [], hadCurves: false, curves: [], profiles: [], bands: [], cornerRule: 'long', hardware: [] } };
    const { tapers: _t, miters: _m, bevels: _b, chamfers: _c, holes: _h, bands: _bd, profiles: _p, ...bare } = p;
    const out = toWireDesign({ name: 'T', parts: [p, { ...bare, name: 'Bare' }], assemblies: [{ name: 'A', parts: [], placements: [], carry: { hardware: [] } }] }) as any;
    expect(out.parts[0]).toEqual({ name: 'Top', role: '', material: 'pine', at: v(0, 0, 0), size: v(20, 0.75, 10),
      angles: [{ kind: 'chamfer', dirs: ['+y', '+z'], toward: '+y', values: [0.125, 0.125] }], holes: [], bands: [], profiles: [] });
    expect(Object.keys(out.parts[0])).toEqual(['name', 'role', 'material', 'at', 'size', 'angles', 'holes', 'bands', 'profiles']);
    expect(out.parts[1]).toMatchObject({ angles: [], holes: [], bands: [], profiles: [] });
    expect(out.assemblies[0]).toEqual({ name: 'A', parts: [], placements: [] });
    expect(toWireDesign({ name: 'T', parts: [] })).toEqual({ name: 'T', parts: [], assemblies: [] });
  });

  // R2: a wrong count for its kind is a shape fault — the part is rejected with its kind's reason, fed back; other parts
  // are unaffected. A count the old form accepted is never refused (taper 1–4 faces, a chamfer's two faces and legs).
  it.each([
    ['taper', [], [22, 0.5], 'has a taper with 0 directions; a taper takes 1 to 4', 'taper'],
    ['taper', ['+x', '-x', '+z', '-z', '+y'], [22, 0.5], 'has a taper with 5 directions; a taper takes 1 to 4', 'taper'],
    ['taper', ['+x'], [22], 'has a taper with 1 value; a taper takes 2', 'taper'],
    ['taper', ['+x'], [22, 0.5, 1], 'has a taper with 3 values; a taper takes 2', 'taper'],
    ['miter', ['+y', '-y'], [45], 'has a miter with 2 directions; a miter takes 1', 'angle'],
    ['miter', [], [45], 'has a miter with 0 directions; a miter takes 1', 'angle'],
    ['miter', ['+y'], [45, 45], 'has a miter with 2 values; a miter takes 1', 'angle'],
    ['bevel', ['+x', '+z'], [15], 'has a bevel with 2 directions; a bevel takes 1', 'angle'],
    ['bevel', ['+x'], [], 'has a bevel with 0 values; a bevel takes 1', 'angle'],
    ['chamfer', ['+x'], [0.125, 0.125], 'has a chamfer with 1 direction; a chamfer takes 2', 'angle'],
    ['chamfer', ['+x', '+z', '-x'], [0.125, 0.125], 'has a chamfer with 3 directions; a chamfer takes 2', 'angle'],
    ['chamfer', ['+x', '+z'], [0.125], 'has a chamfer with 1 value; a chamfer takes 2', 'angle'],
  ])('a %s with dirs %j and values %j is a shape fault: "%s", reason %s', (kind, dirs, values, fault, reason) => {
    const bad = { kind, dirs, toward: kind === 'miter' ? '+x' : '-y', values };
    const d = parseDesign(wire(part0({ angles: [bad] }), { ...part0(), name: 'Other' }))!;
    expect(d).not.toBeNull();
    expect(d.parts[0]!.angleFaults).toEqual([fault]);
    // The faulted entry never reaches the internal arrays (designDiff and turnCandidates read them before convertPart).
    expect([...d.parts[0]!.tapers!, ...d.parts[0]!.miters!, ...d.parts[0]!.bevels!, ...d.parts[0]!.chamfers!]).toEqual([]);
    const { doc, rejected } = designToDocument(d);
    expect(rejected).toEqual([{ name: 'Leg', reason, detail: `Leg ${fault}.` }]);
    expect(doc.boards.map((b) => (b as Board).name)).toEqual(['Other']);
    expect(rejectedViolations(rejected)[0]!.message).toBe(`Leg ${fault}.`);
  });

  it('counts the old form accepted still parse clean: a taper on 1 and on 4 faces, a miter, a bevel, a chamfer', () => {
    for (const a of [{ ...TAPER, dirs: ['+x'] }, { ...TAPER, dirs: ['+x', '-x', '+z', '-z'] }, MITER, BEVEL, CHAMFER]) {
      expect(parseDesign(wire(part0({ angles: [a] })))!.parts[0]).not.toHaveProperty('angleFaults');
    }
  });

  it('a taper fault decides the reason over an angle fault on the same part; every fault is kept at parse', () => {
    const d = parseDesign(wire(part0({ angles: [{ ...MITER, dirs: [] }, { ...TAPER, values: [1] }] })))!;
    expect(d.parts[0]!.angleFaults).toEqual(['has a miter with 0 directions; a miter takes 1', 'has a taper with 1 value; a taper takes 2']);
    expect(designToDocument(d).rejected).toEqual([{ name: 'Leg', reason: 'taper', detail: 'Leg has a taper with 1 value; a taper takes 2.' }]);
  });

  it('an assembly part with a wrong count is rejected under its assembly name', () => {
    const d = parseDesign({ name: 'T', parts: [], assemblies: [{ name: 'Bay', parts: [part0({ name: 'Slat', angles: [{ ...CHAMFER, values: [0.125] }] }), part0({ name: 'Side' })],
      placements: [{ name: 'Bay 1', at: v(0, 0, 0) }] }] })!;
    expect(designToDocument(d).rejected).toEqual([{ name: 'Slat (in assembly Bay)', reason: 'angle', detail: 'Slat (in assembly Bay) has a chamfer with 1 value; a chamfer takes 2.' }]);
  });
});

describe('curves join the angles item (AI-curves spec §3.1, §3.2)', () => {
  const part0 = (over: Record<string, unknown> = {}) => ({ name: 'Apron', role: 'apron', material: 'oak', at: v(0, 0, 0), size: v(30, 5, 0.75),
    angles: [], holes: [], bands: [], profiles: [], ...over });
  const wire = (...parts: Record<string, unknown>[]) => ({ name: 'T', parts, assemblies: [] });
  const TAPER = { kind: 'taper', dirs: ['+x'], toward: '-y', values: [22, 0.375] };
  const ARCH = { kind: 'arch', dirs: ['-y', '+z'], toward: '-y', values: [3, 27, 1.5] };
  const BOW = { kind: 'bow', dirs: ['+y', '+z'], toward: '+y', values: [0.5] };
  const CORNER = { kind: 'corner', dirs: ['+x', '+y'], toward: '+x', values: [1] };
  const curveOf = (a: { kind: string; dirs: string[]; values: number[] }) => ({ kind: a.kind, dirs: a.dirs, values: a.values });

  it("the schema: kind's enum is exactly the four angle kinds then arch, bow, corner; nothing else changed", () => {
    expect((DESIGN_SCHEMA as any).$defs.part.properties.angles.items.properties.kind.enum).toEqual(['taper', 'miter', 'bevel', 'chamfer', 'arch', 'bow', 'corner']);
    // The last live-compiled schema with ONLY that enum edited is today's schema (fu 322: three enum values, nothing else).
    const fixture = JSON.parse(builtinSchemaRaw);
    fixture.$defs.part.properties.angles.items.properties.kind.enum = ['taper', 'miter', 'bevel', 'chamfer', 'arch', 'bow', 'corner'];
    expect(JSON.stringify(DESIGN_SCHEMA)).toBe(JSON.stringify(fixture));
  });

  it('angles splits curves in order: a taper, an arch, a corner and a bow', () => {
    const d = parseDesign(wire(part0({ angles: [TAPER, ARCH, CORNER, BOW] })))!;
    const p = d.parts[0]!;
    expect(p.tapers).toEqual([{ faces: ['+x'], toward: '-y', start: 22, amount: 0.375 }]);
    expect(p.curves).toEqual([curveOf(ARCH), curveOf(CORNER), curveOf(BOW)]);
    expect([...p.miters!, ...p.bevels!, ...p.chamfers!]).toEqual([]);
    expect(p).not.toHaveProperty('angleFaults');
    // `toward` is ignored on all three (spec §3.1): any direction parses to the same curves.
    expect(parseDesign(wire(part0({ angles: [{ ...ARCH, toward: '+x' }, { ...CORNER, toward: '-z' }, { ...BOW, toward: '-x' }] })))!.parts[0]!.curves).toEqual(p.curves);
    // A curve-free part parses an empty `curves`, as the other kinds.
    expect(parseDesign(wire(part0()))!.parts[0]!.curves).toEqual([]);
  });

  it('toWireDesign writes curves after the angle kinds, toward = dirs[0]; parseDesign(toWireDesign(d)) gives the curves back', () => {
    const d = parseDesign(wire(part0({ angles: [BOW, ARCH, TAPER, CORNER] })))!;
    const out = toWireDesign(d) as any;
    // After the angle kinds, the curves in their own order (spec §3.2's canonical order is worldCurves', Task 6).
    expect(out.parts[0].angles).toEqual([TAPER, BOW, ARCH, CORNER]);
    expect(parseDesign(out)!.parts[0]!.curves).toEqual(d.parts[0]!.curves);
    // An internal curve with no toward is written with toward = dirs[0], loose and in an assembly.
    const p: GeneratedPart = { ...part('Top', [0, 0, 0], [20, 0.75, 10]), curves: [{ kind: 'corner', dirs: ['-x', '+z'], values: [2] }] };
    const w = toWireDesign({ name: 'T', parts: [p], assemblies: [{ name: 'A', parts: [p], placements: [] }] }) as any;
    expect(w.parts[0].angles).toEqual([{ kind: 'corner', dirs: ['-x', '+z'], toward: '-x', values: [2] }]);
    expect(w.assemblies[0].parts[0].angles).toEqual(w.parts[0].angles);
    expect(toWireDesign(parseDesign(w)!)).toEqual(w);
  });

  // §3.2: a wrong count for its kind is a shape fault, reason 'curve'; "an" before arch.
  it.each([
    ['arch', ['-y'], [3, 27, 1.5], 'has an arch with 1 direction; an arch takes 2'],
    ['arch', ['-y', '+z', '+x'], [3, 27, 1.5], 'has an arch with 3 directions; an arch takes 2'],
    ['arch', ['-y', '+z'], [3, 27], 'has an arch with 2 values; an arch takes 3'],
    ['bow', ['+y'], [0.5], 'has a bow with 1 direction; a bow takes 2'],
    ['bow', ['+y', '+z'], [0.5, 1, 2], 'has a bow with 3 values; a bow takes 1'],
    ['corner', ['+x', '+y'], [1, 1], 'has a corner with 2 values; a corner takes 1'],
    ['corner', [], [1], 'has a corner with 0 directions; a corner takes 2'],
  ])('a curve count fault rejects the part with reason curve: %s %j %j', (kind, dirs, values, fault) => {
    const d = parseDesign(wire(part0({ angles: [{ kind, dirs, toward: '+x', values }] }), { ...part0(), name: 'Other' }))!;
    expect(d.parts[0]!.angleFaults).toEqual([fault]);
    expect(d.parts[0]!.curves).toEqual([]);
    const { doc, rejected } = designToDocument(d);
    expect(rejected).toEqual([{ name: 'Apron', reason: 'curve', detail: `Apron ${fault}.` }]);
    expect(doc.boards.map((b) => (b as Board).name)).toEqual(['Other']);
    expect(rejectedViolations(rejected)[0]!.message).toBe(`Apron ${fault}.`);
  });

  it('a curve count fault rejects the part with reason curve, over an angle fault; a taper fault still decides first', () => {
    const curveBad = { ...ARCH, values: [3, 27] }, miterBad = { kind: 'miter', dirs: [], toward: '+x', values: [45] }, taperBad = { ...TAPER, values: [1] };
    const one = parseDesign(wire(part0({ angles: [miterBad, curveBad] })))!;
    expect(designToDocument(one).rejected).toEqual([{ name: 'Apron', reason: 'curve', detail: 'Apron has an arch with 2 values; an arch takes 3.' }]);
    const two = parseDesign(wire(part0({ angles: [curveBad, miterBad, taperBad] })))!;
    expect(two.parts[0]!.angleFaults).toEqual(['has an arch with 2 values; an arch takes 3', 'has a miter with 0 directions; a miter takes 1', 'has a taper with 1 value; a taper takes 2']);
    expect(designToDocument(two).rejected).toEqual([{ name: 'Apron', reason: 'taper', detail: 'Apron has a taper with 1 value; a taper takes 2.' }]);
    // The voice for a 'curve' rejection with no detail.
    expect(rejectedViolations([{ name: 'Apron', reason: 'curve' }])[0]!.message).toBe('Apron has an arch, bow or rounded corner that cannot be built.');
  });

  it('the existing kinds\' fault texts are unchanged', () => {
    const d = parseDesign(wire(part0({ angles: [{ kind: 'bevel', dirs: ['+x'], toward: '+y', values: [] }] })))!;
    expect(d.parts[0]!.angleFaults).toEqual(['has a bevel with 0 values; a bevel takes 1']);
  });

  it('Generate: a part\'s curves are converted and stored (AI-curves spec §4.1); its design form reads them back', () => {
    const { doc, rejected } = designToDocument(parseDesign(wire(part0({ angles: [ARCH] })))!);
    expect(rejected).toEqual([]);
    const b = doc.boards[0] as Board;
    expect([b.length, b.width, b.thickness]).toEqual([30, 5, 0.75]);
    expect(b.curves.map(({ id: _id, ...c }) => c)).toEqual([archCurve({ through: 'thickness', along: 'length', side: 'min', from: 'min', start: 3, span: 24, rise: 1.5 })]);
    expect(worldCurves(b)).toEqual([curveOf(ARCH)]);
  });

  it('Generate: a curve shape fault rejects the part with reason curve, in the converter\'s words', () => {
    const { doc, rejected } = designToDocument(parseDesign(wire(part0({ angles: [{ ...ARCH, values: [10, 4, 1] }] }), { ...part0(), name: 'Other' }))!);
    expect(rejected).toEqual([{ name: 'Apron', reason: 'curve', detail: 'Apron has an arch whose end 4 is not past its start 10.' }]);
    expect(doc.boards.map((b) => (b as Board).name)).toEqual(['Other']);
  });
});

describe('DESIGN_SCHEMA and splined miters (spec §9)', () => {
  it('the design format has no word for a miter slot: the schema never mentions one', () => {
    expect(JSON.stringify(DESIGN_SCHEMA)).not.toMatch(/miterSlot|spline/i);
  });
});

describe('edging types minted for parts that never convert (code review R6, K1)', () => {
  const part = (name: string, at: number[], size: number[], bands: GeneratedPart['bands'] = []): GeneratedPart =>
    ({ name, role: '', material: 'pine', at: { x: at[0]!, y: at[1]!, z: at[2]! }, size: { x: size[0]!, y: size[1]!, z: size[2]! }, bands });
  it('a rejected part, or a placement that never lands, leaves no edging type behind; a used one and the project\'s own stay', () => {
    const r = designToDocument({ name: 'C', parts: [
      part('Top', [0, 0, 0], [40, 0.75, 20], [{ edge: '+x', edging: 'solid oak' }]),
      part('Bad', [0, 0, 0], [0, 0.75, 20], [{ edge: '+x', edging: 'solid walnut' }])],
    assemblies: [{ name: 'A', parts: [part('P', [0, 0, 0], [10, 1, 1], [{ edge: '+x', edging: 'solid cherry' }])], placements: [{ name: 'A1', at: { x: NaN, y: 0, z: 0 } }] }] }, { centre: false });
    expect(r.rejected.map((x) => x.name).sort()).toEqual(['A', 'A1 (placement of A)', 'Bad']);
    const used = new Set(r.doc.boards.flatMap((b) => ('bands' in b ? b.bands.map((x) => x.type) : [])));
    expect(r.doc.bandTypes.map((t) => t.name)).toEqual([BUILT_IN_BAND.name, 'Oak edging']);
    expect(r.doc.bandTypes.filter((t) => t.id !== BUILT_IN_BAND.id).every((t) => used.has(t.id))).toBe(true);
  });
});

describe('restoreCurves keeps today\'s match with a shifted original Bow (fu 417: model-facing, strict)', () => {
  // A whole-edge Bow comes back from the model for a part whose ORIGINAL Bow sat at start 1 over the whole 19in (it ran
  // 1in past the far end). Today `deriveCurveKind` does not read the original as a Bow, `worldOf` gives it no design form, and
  // nothing matches: the converted Bow takes a FRESH id. Widening the readers must not make it match.
  const shifted = { id: 'orig', through: 'thickness' as const, uFrom: 'min' as const, vFrom: 'min' as const, start: [1, 0] as [number, number],
    segments: [{ type: 'line' as const, to: [1, 0.25] as [number, number] }, { type: 'arc' as const, to: [20, 0.25] as [number, number], side: 'right' as const, rise: 0.25 },
      { type: 'line' as const, to: [20, 0] as [number, number] }, { type: 'line' as const, to: [1, 0] as [number, number] }] };
  const p: GeneratedPart = { ...part('Rail', [0, 0, 0], [19, 0.75, 3.5]), curves: [{ kind: 'bow', dirs: ['-z', '+y'], values: [0.25] }],
    carry: { frame: { posture: 'flat', rotation: 0, extents: [19, 0.75, 3.5] }, originalHoles: [], originalProfiles: [], originalCurves: [shifted], hadCurves: true,
      curves: [], profiles: [], bands: [], cornerRule: 'long', hardware: [] } };
  it('the converted Bow is fresh, not the shifted original', () => {
    const out = designToDocument({ name: 'T', parts: [p], assemblies: [] });
    expect(out.rejected).toEqual([]);
    const b = flatDocument(out.doc).boards[0]!;
    expect(b.curves).toHaveLength(1);
    expect(b.curves[0]!.id).not.toBe('orig');
    expect(b.curves[0]!.start).toEqual([0, 0]);
  });
});
