import { describe, expect, it, vi } from 'vitest';
import { runRefine } from './run';
import { REFINE_MAX, plainForRefine } from './refine';
import { documentToDesign } from '../document/refineDesign';
import { createBoard, createDocument, flatDocument } from '../document/document';
import type { Board, SloydDocument } from '../document/document';
import { miterCut, miterRatio } from '../document/angleCuts';
import { toWireDesign } from '../document/generated';
import type { GeneratedDesign } from '../document/generated';
import type { LlmClient, LlmRequest, LlmResult } from '../llm/types';

const usage = { inputTokens: 10, outputTokens: 5, cacheReadTokens: 0, cacheWriteTokens: 0 };
/** A scripted model (`headsRefine.test.ts`' pattern): every call answered with `design`, in the wire form. */
function echoClient(design: GeneratedDesign): LlmClient {
  let i = 0;
  return {
    userTurn: (text) => ({ role: 'user', text }),
    estimateCostUsd: () => 0,
    complete: vi.fn(async (_req: LlmRequest): Promise<LlmResult> => ({ json: toWireDesign(design), assistantTurn: Object.freeze({ role: 'assistant', n: i++ }), usage })),
  };
}
const RS = { instruction: 'change nothing', width: null, depth: null, height: null, detail: 'moderate' as const };

describe('Refine keeps an untouched angle cut to the bit (fu 877 F2), through runRefine', () => {
  it('two rails mitered at 12° over 2.75" and 1.5", echoed unchanged: both cuts come back exactly', async () => {
    // The slope map alone (before F2) keeps the 2.75" rail's slope, and 1.5 × it is an ulp past the 1.5" rail's own depth.
    const rail = (name: string, width: number, z: number): Board => {
      const b = createBoard({ id: name, name, length: 24, width, thickness: 0.75, posture: 'flat', position: [0, 0, z] });
      return { ...b, angleCuts: [{ id: `${name}-m`, ...miterCut({ end: 'min', across: 'width', longSide: 'min', ratio: miterRatio(12) }, b) }] };
    };
    const doc: SloydDocument = { ...createDocument('Rails'), boards: [rail('Wide', 2.75, 0), rail('Narrow', 1.5, 10)] };
    const p = plainForRefine(doc);
    if ('refused' in p) throw new Error(p.refused.message);
    const r = documentToDesign(p.plain, REFINE_MAX);
    if ('refused' in r) throw new Error(r.refused.message);
    const out = await runRefine(echoClient(r.design), doc, RS, new AbortController().signal, () => {});
    if ('refused' in out) throw new Error(out.refused.message);
    const cuts = (d: SloydDocument, n: string) => flatDocument(d).boards.find((b) => b.name === n)!.angleCuts.map(({ id: _i, ...c }) => c);
    for (const n of ['Wide', 'Narrow']) expect(cuts(out.doc, n)).toEqual(cuts(doc, n));
  });
});
