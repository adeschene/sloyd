import { describe, expect, it } from 'vitest';
import { designToDocument, parseDesign } from './generated';
import type { GeneratedPart } from './generated';
import { carryFromOriginal } from './featureCarry';
import { worldParts } from './tree';
import type { Board, SloydDocument, StoredBoard } from './types';

// fu 556 (stored glue-up spec §7): Refine carries a part's stored glue-up by name, beside its grain; the model never sees or
// authors one (`parseDesign` drops it).
const v = (x: number, y: number, z: number) => ({ x, y, z });
const part = (name: string, size: [number, number, number]): GeneratedPart => ({ name, role: '', material: 'oak', at: v(0, 0, 0), size: v(...size) });
const glued = (doc: SloydDocument, name: string, strips: number): SloydDocument =>
  ({ ...doc, boards: doc.boards.map((b) => ((b as Board).name === name ? ({ ...b, glueUp: { strips } } as StoredBoard) : b)) });

describe('Refine carries a stored glue-up (fu 556)', () => {
  const base = designToDocument({ name: 'G', parts: [part('Top', [40, 0.75, 22]), part('Leg', [1.5, 28, 1.5])] }).doc;
  const original = glued(base, 'Top', 3);
  const refined = () => carryFromOriginal({ name: 'G', parts: [part('Top', [42, 0.75, 22]), part('Leg', [1.5, 28, 1.5]), part('New', [5, 1, 1])], assemblies: [] }, original);

  it('a part named as an original with one gets it, a fresh object', () => {
    const out = refined();
    const top = (original.boards as Board[]).find((b) => b.name === 'Top')!;
    expect(out.parts[0]!.glueUp).toEqual({ strips: 3 });
    expect(out.parts[0]!.glueUp).not.toBe(top.glueUp);
  });
  it('none to a part whose original has none, or that has no original', () => {
    const out = refined();
    expect('glueUp' in out.parts[1]!).toBe(false);
    expect('glueUp' in out.parts[2]!).toBe(false);
  });
  it('an incoming glueUp on an unmatched part is dropped', () => {
    const out = carryFromOriginal({ name: 'G', parts: [{ ...part('Other', [5, 1, 1]), glueUp: { strips: 5 } }], assemblies: [] }, original);
    expect('glueUp' in out.parts[0]!).toBe(false);
  });
  it('the converted document stores it', () => {
    const doc = designToDocument(refined()).doc;
    const parts = worldParts(doc);
    expect(parts.find((b) => b.name === 'Top')!.glueUp).toEqual({ strips: 3 });
    expect('glueUp' in parts.find((b) => b.name === 'Leg')!).toBe(false);
  });
  it('model output never yields one', () => {
    const d = parseDesign({ name: 'G', parts: [{ ...part('Top', [40, 0.75, 22]), angles: [], holes: [], bands: [], profiles: [], glueUp: { strips: 3 } }], assemblies: [] });
    expect(d).not.toBeNull();
    expect('glueUp' in d!.parts[0]!).toBe(false);
  });
});
