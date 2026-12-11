import { describe, expect, it } from 'vitest';
import { designToDocument } from '../../document/generated';
import { createBoard, flatDocument } from '../../document/document';
import type { Board, FlatDocument } from '../../document/document';
import { axisDimensions, boardExtents } from '../../document/geometry';
import { bowCurve, bowFields } from '../../document/curves';
import { bowOnRun, bowPlace } from '../../document/curvePlace';
import { endShoulder } from '../../document/shoulders';
import { findSites } from './sites';
import { applyJoints } from './recipes';
import type { JointChoice } from './recipes';
import { gateUnjoin } from './unjoin';

// fu 417, D6a: a Bow between the shoulders survives real joinery and unjoin. The rail's Bow is written plain (the whole edge),
// joined (rebaseCurves shifts it with the grown end), re-written over the run (bowOnRun), and the gate must prove the unjoin and
// give back a Bow with no `start` and `span === length`.
//
// D6 MEASUREMENT (2026-12-11): the largest |shoulder - Bow bound| (each Bow bound against the endShoulder it should land on, 18
// cases: 3 sizes x min/max/both x Bow from min/max) is EXACTLY 0. rebaseCurves and pocketFor add the same grown length, so 1e-9
// holds with the whole margin; no tolerance change.

type End = 'min' | 'max' | 'both';
type Edge = Parameters<typeof endShoulder>[3];
const IN = 25.4;
const SIZES: { label: string; length: number; L: number }[] = [
  { label: '18 in, L = 1', length: 18, L: 1 },
  { label: '457 mm, L = 25 mm', length: 457 / IN, L: 25 / IN },
  { label: '305 mm, L = 25 mm', length: 305 / IN, L: 25 / IN },
];

/** A flat rail with a big leg butted at each requested end, and a plain Bow of the given measure on its min face. */
function railAndLegs(length: number, ends: End, from: 'min' | 'max'): FlatDocument {
  const rail = createBoard({ name: 'Rail', length, width: 3.5, thickness: 0.75, posture: 'flat', rotation: 0 });
  rail.position = [2, 2, 2];
  rail.curves = [{ id: 'bow', ...bowCurve({ through: 'thickness', along: 'length', side: 'min', span: length, rise: 0.3, ...(from === 'max' ? { from: 'max' as const } : {}) }) }];
  const re = boardExtents(rail);
  const leg = (name: string, x: number) => {
    const l = createBoard({ name, length: 1, width: 1, thickness: 1, posture: 'upright' });
    axisDimensions(l).forEach((d, a) => { l[d] = a === 0 ? 1.75 : re[a]! + 4; });
    l.position = [x, 0, 0];
    return l;
  };
  const legs: Board[] = [];
  if (ends !== 'max') legs.push(leg('LegMin', 2 - 1.75));
  if (ends !== 'min') legs.push(leg('LegMax', 2 + length));
  const base = flatDocument(designToDocument({ name: 'T', parts: [{ name: 'P', material: 'oak', at: { x: 0, y: 0, z: 0 }, size: { x: 1, y: 1, z: 1 } }] }).doc);
  return { ...base, boards: [...legs, rail] };
}
const tenon = (doc: FlatDocument, L: number) => {
  const sites = findSites(doc);
  const mine = sites.filter((s) => doc.boards[s.enter].name === 'Rail');
  if (mine.length === 0) throw new Error('no joinery site for the rail');
  const choices: JointChoice[] = mine.map((s) => ({ site: s.id, joint: 'mortise-tenon', tenonLength: L }));
  return applyJoints(doc, sites, choices);
};
const railOf = (doc: FlatDocument) => doc.boards.find((b) => b.name === 'Rail')!;

let measured = 0;
let cases = 0;
const edgeOf = (): Edge => ({ dim: 'thickness', side: 'min' });

describe.each(SIZES)('a Bow between the shoulders, $label', ({ length, L }) => {
  describe.each(['min', 'max', 'both'] as const)('tenoned at %s', (ends) => {
    it.each(['min', 'max'] as const)('Bow measured from %s round-trips through unjoin', (from) => {
      const input = railAndLegs(length, ends, from);
      const out = tenon(input, L);
      const rail = railOf(out.doc);
      const f = bowFields(rail.curves[0]!, rail)!;
      expect(f).not.toBeNull();
      expect(bowPlace(f, rail)).toBe('shoulders');

      // The Bow's near bound against the shoulder it should land on (D6).
      const lo = from === 'max' ? rail.length - (f.start ?? 0) - f.span : f.start ?? 0;
      const sMin = endShoulder(rail, 'length', 'min', edgeOf());
      const sMax = endShoulder(rail, 'length', 'max', edgeOf());
      // The free end of a one-end rail has no shoulder (nothing to land on there).
      if (ends === 'min') expect(sMax).toBeNull();
      if (ends === 'max') expect(sMin).toBeNull();
      cases++;
      measured = Math.max(measured, Math.abs((sMin ?? 0) - lo), Math.abs((sMax ?? rail.length) - (lo + f.span)));

      const next = bowOnRun({ ...f, rise: 0.4 }, rail);
      const doc: FlatDocument = { ...out.doc, boards: out.doc.boards.map((b) => (b.name === 'Rail' ? { ...b, curves: [{ id: 'bow', ...next }] } : b)) };
      const gate = gateUnjoin(doc);
      expect('refused' in gate).toBe(false);
      if ('refused' in gate) return;
      const plain = gate.plain.find((b) => b.name === 'Rail')!;
      const pf = bowFields(plain.curves[0]!, plain)!;
      expect(pf).not.toBeNull();
      expect(pf.start).toBeUndefined();
      expect(pf.span).toBe(plain.length);
      expect(pf.rise).toBe(0.4);
    });
  });
});

describe('D6 measurement', () => {
  it('the largest |shoulder - Bow start| across the sweep stays within 1e-9', () => {
    // Runs after the sweep above (file order).
    expect(cases).toBe(18);
    expect(measured).toBe(0);
  });
});
