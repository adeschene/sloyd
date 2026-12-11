import { describe, expect, it } from 'vitest';
import { createBoard, createDocument, flatDocument, migrateDocument } from './document';
import { designToDocument } from './generated';
import type { GeneratedPart, WorldCurve } from './generated';
import { curveDesignFaults } from './curveDesignFaults';
import { curveFaults } from './curves';
import { collapseViolations } from './assemblyChecks';
import { problemKey } from '../generate/run';
import { NONE_CARRIED, carriedFeatures } from './featureCarry';
import { CARRIED_ARCH } from './curveFixtures';
import type { Board, SloydDocument } from './types';

const v = (x: number, y: number, z: number) => ({ x, y, z });
/** A 30 x 5 x 3/4 apron standing on its long edge: length along x, width up y, thickness along z. */
const apron = (curves: WorldCurve[], name = 'Apron'): GeneratedPart =>
  ({ name, role: '', material: 'oak', at: v(0, 0, 0), size: v(30, 5, 0.75), holes: [], bands: [], profiles: [], curves });
/** An arch on the top edge running 5in past the +x end: a strict fault (runs-off), never a shape fault. */
const PAST: WorldCurve = { kind: 'arch', dirs: ['+y', '+z'], values: [3, 35, 1.5] };
const project = (boards: Board[]): SloydDocument => migrateDocument(JSON.parse(JSON.stringify({ ...createDocument('T'), boards })));

describe('curveDesignFaults (AI-curves spec §4.1)', () => {
  it('an arch that runs off is KEPT and reported as one curve-fault, in world and bench words', () => {
    const out = designToDocument({ name: 'T', parts: [apron([PAST])] });
    // Kept: nothing rejected, the arch stored (a strict fault never rejects; inv 53).
    expect(out.rejected).toEqual([]);
    const flat = flatDocument(out.doc);
    const b = flat.boards[0]!;
    expect(b.curves).toHaveLength(1);
    expect(curveFaults(b, b.curves[0]!)).toEqual([{ kind: 'runs-off', edge: { dim: 'length', side: 'max' } }]);
    expect(curveDesignFaults(flat, flat.units)).toEqual([{ kind: 'curve-fault', parts: ['Apron'],
      message: "Apron's arch on +y from 3 to 35 runs past its +x end.",
      shown: "Apron's arch on the width max side runs past the length max end." }]);
  });

  it('a bow and a corner name their edge and their two faces', () => {
    const out = designToDocument({ name: 'T', parts: [apron([{ kind: 'bow', dirs: ['-y', '+z'], values: [6] }, { kind: 'corner', dirs: ['+x', '+y'], values: [6] }])] });
    expect(out.rejected).toEqual([]);
    const flat = flatDocument(out.doc);
    expect(curveDesignFaults(flat, flat.units).map((x) => [x.message, x.shown])).toEqual([
      ["Apron's corner on +x/+y of radius 6 runs past its -y side.", "Apron's corner on the length max end and the width max side runs past the width min side."],
      ["Apron's bow on -y rising 6 runs past its +y side.", "Apron's bow on the width min side runs past the width max side."],
    ]);
  });

  it('a sound curve raises nothing; a curve-free part raises nothing', () => {
    const out = designToDocument({ name: 'T', parts: [apron([{ kind: 'arch', dirs: ['+y', '+z'], values: [3, 27, 1.5] }]), { ...apron([], 'Plain'), at: v(0, 0, 10) }] });
    const flat = flatDocument(out.doc);
    expect(flat.boards[0]!.curves).toHaveLength(1);
    expect(curveDesignFaults(flat, flat.units)).toEqual([]);
  });

  it("a carried curve's fault never reaches the model (anti-goal: a round it cannot win)", () => {
    // CARRIED_ARCH has no design form, so Refine carries it; on a 20in apron it runs past the length max end.
    const original = project([createBoard({ name: 'Apron', length: 30, width: 5, thickness: 0.75, curves: [CARRIED_ARCH] })]);
    const carried = carriedFeatures(original);
    expect([...carried.curves]).toEqual(['Apron']);
    const short = flatDocument(project([createBoard({ name: 'Apron', length: 20, width: 5, thickness: 0.75, curves: [CARRIED_ARCH] })]));
    expect(curveFaults(short.boards[0]!, short.boards[0]!.curves[0]!).length).toBeGreaterThan(0);
    // Without the set the fault is reported (the premise), with it never.
    expect(curveDesignFaults(short, short.units, NONE_CARRIED)).toHaveLength(1);
    expect(curveDesignFaults(short, short.units, carried)).toEqual([]);
  });

  it('two faulted curves of one assembly part stay two violations; the same curve in every placement merges', () => {
    const back: WorldCurve = { kind: 'arch', dirs: ['-y', '+z'], values: [-5, 20, 1] };
    const out = designToDocument({ name: 'A', parts: [], assemblies: [{ name: 'U', parts: [apron([PAST, back])],
      placements: [{ name: 'U1', at: v(0, 0, 0) }, { name: 'U2', at: v(0, 0, 10) }] }] });
    expect(out.rejected).toEqual([]);
    const flat = flatDocument(out.doc);
    const raw = curveDesignFaults(flat, flat.units);
    expect(raw).toHaveLength(4);
    expect(new Set(raw.map(problemKey)).size).toBe(4);
    expect(collapseViolations(raw, out.authored).map((x) => x.message)).toEqual([
      "U1 › Apron's arch on -y from -5 to 20 runs past its -x end. (in U1, U2)",
      "U1 › Apron's arch on +y from 3 to 35 runs past its +x end. (in U1, U2)",
    ]);
  });

  it('two runs-off arches on ONE edge are two violations (their world values in the message); collapseViolations keeps both', () => {
    const later: WorldCurve = { kind: 'arch', dirs: ['+y', '+z'], values: [20, 40, 1] };
    const out = designToDocument({ name: 'A', parts: [], assemblies: [{ name: 'U', parts: [apron([PAST, later])],
      placements: [{ name: 'U1', at: v(0, 0, 0) }, { name: 'U2', at: v(0, 0, 10) }] }] });
    expect(out.rejected).toEqual([]);
    const flat = flatDocument(out.doc);
    const raw = curveDesignFaults(flat, flat.units);
    expect(raw).toHaveLength(4);
    expect(collapseViolations(raw, out.authored).map((x) => x.message)).toEqual([
      "U1 › Apron's arch on +y from 20 to 40 runs past its +x end. (in U1, U2)",
      "U1 › Apron's arch on +y from 3 to 35 runs past its +x end. (in U1, U2)",
    ]);
  });

  it('on a TURNED part every edge in the message is a world direction; the shown text keeps the bench words', () => {
    // The apron's length runs along z here, its min end facing +z: the part's "length min end" is the world +z end.
    const turned: GeneratedPart = { ...apron([{ kind: 'arch', dirs: ['+y', '+x'], values: [3, 35, 1.5] }]), size: v(0.75, 5, 30) };
    const out = designToDocument({ name: 'T', parts: [turned] });
    expect(out.rejected).toEqual([]);
    const flat = flatDocument(out.doc);
    expect(curveDesignFaults(flat, flat.units).map((x) => [x.message, x.shown])).toEqual([[
      "Apron's arch on +y from 3 to 35 runs past its +z end.",
      "Apron's arch on the width max side runs past the length min end.",
    ]]);
  });
});

describe('a shifted Bow keeps today\'s place in a fault (fu 417: model-facing, strict)', () => {
  it('a Bow at a start that runs off is reported as a plain curve, never as a bow', () => {
    const b = createBoard({ id: 'r', name: 'Rail', length: 19, width: 3.5, thickness: 0.75, material: 'oak' });
    // start 1, span 19 on a 19 part: ends 1 past the far end, so the strict guard (not a shape fault) is what fires.
    const c = { id: 'k0', through: 'thickness' as const, uFrom: 'min' as const, vFrom: 'min' as const, start: [1, 0] as [number, number],
      segments: [{ type: 'line' as const, to: [1, 0.25] as [number, number] }, { type: 'arc' as const, to: [20, 0.25] as [number, number], side: 'right' as const, rise: 0.25 },
        { type: 'line' as const, to: [20, 0] as [number, number] }, { type: 'line' as const, to: [1, 0] as [number, number] }] };
    const flat = flatDocument(project([{ ...b, curves: [c] }]));
    const out = curveDesignFaults(flat, flat.units);
    expect(out).toHaveLength(1);
    expect(out[0]!.message).toMatch(/^Rail's curve on its thickness /);
    expect(out[0]!.shown).toMatch(/^Rail's curve on its thickness /);
  });
});
