import { describe, expect, it, vi } from 'vitest';
import { runRefine } from './run';
import { REFINE_MAX, plainForRefine } from './refine';
import { documentToDesign } from '../document/refineDesign';
import { flatDocument, migrateDocument } from '../document/document';
import type { HoleRow, SloydDocument } from '../document/document';
import { designToDocument, toWireDesign } from '../document/generated';
import type { GeneratedDesign } from '../document/generated';
import type { LlmClient, LlmRequest, LlmResult } from '../llm/types';

// fu 1082, bit angle spec §8: the design form has no point angle; a matched row keeps its stored angle while the model's point
// is still a twist point, and drops it with the point.
const usage = { inputTokens: 10, outputTokens: 5, cacheReadTokens: 0, cacheWriteTokens: 0 };
const fakeClient = (step: GeneratedDesign): LlmClient => ({
  userTurn: (text) => ({ role: 'user', text }), estimateCostUsd: () => 0,
  complete: vi.fn(async (_r: LlmRequest): Promise<LlmResult> => ({ json: toWireDesign(step), assistantTurn: Object.freeze({ role: 'assistant' }), usage })),
});
const RS = { instruction: 'change it', width: null, depth: null, height: null, detail: 'moderate' as const };
const bp = (name: string, at: [number, number, number], size: [number, number, number]) =>
  ({ name, role: '', miters: [], bevels: [], chamfers: [], holes: [], bands: [], tapers: [], material: 'pine', at: { x: at[0], y: at[1], z: at[2] }, size: { x: size[0], y: size[1], z: size[2] } });
const PIN: HoleRow = { id: 'h1', face: 'thickness', from: 'max', diameter: 0.25, depth: 0.375, along: 'length', alongFrom: 'min', station: 5, count: 4, pitch: 2, acrossFrom: 'min', inset: 2, point: true, pointAngle: 135 };
const doc: SloydDocument = migrateDocument((() => {
  const d = designToDocument({ name: 'Case', assemblies: [], parts: [bp('Side', [0, 0, 0], [0.75, 30, 11.25])] }).doc;
  return { ...d, boards: d.boards.map((b) => ({ ...b, holes: [{ ...PIN }] })) };
})());
const echo = () => {
  const p = plainForRefine(doc); if ('refused' in p) throw new Error(p.refused.message);
  const r = documentToDesign(p.plain, REFINE_MAX); if ('refused' in r) throw new Error(r.refused.message);
  return r.design;
};
const withBottom = (d: GeneratedDesign, bottom: string) =>
  ({ ...d, parts: [{ ...d.parts[0]!, holes: (d.parts[0]!.holes as unknown as Record<string, unknown>[]).map((h) => ({ ...h, bottom })) }] }) as unknown as GeneratedDesign;
const refine = async (step: GeneratedDesign) => {
  const out = await runRefine(fakeClient(step), doc, RS, new AbortController().signal, () => {});
  if ('refused' in out) throw new Error(out.refused.message);
  return flatDocument(out.doc).boards[0]!.holes;
};

describe('Refine and a stored point angle (spec §8)', () => {
  it('the loaded fixture keeps its angle', () => expect(flatDocument(doc).boards[0]!.holes[0]!.pointAngle).toBe(135));
  it('an echoed row comes back exactly, its angle kept', async () => expect(await refine(echo())).toEqual([PIN]));
  it.each(['flat', 'brad'])('the model makes it %s: the same row, no angle key', async (bottom) => {
    const holes = await refine(withBottom(echo(), bottom));
    expect(holes).toHaveLength(1);
    expect(holes[0]!.id).toBe('h1');
    expect('pointAngle' in holes[0]!).toBe(false);
  });
});
