import { describe, expect, it, vi } from 'vitest';
import { runRefine } from './run';
import { REFINE_MAX, plainForRefine } from './refine';
import { documentToDesign } from '../document/refineDesign';
import { flatDocument, migrateDocument } from '../document/document';
import type { HoleRow, SloydDocument } from '../document/document';
import { designToDocument, toWireDesign } from '../document/generated';
import type { GeneratedDesign } from '../document/generated';
import type { LlmClient, LlmRequest, LlmResult } from '../llm/types';

// fu 1078 (design-form-point spec §1, §10): Refine carries a hole row's point through the design form.
const usage = { inputTokens: 10, outputTokens: 5, cacheReadTokens: 0, cacheWriteTokens: 0 };
function fakeClient(step: GeneratedDesign) {
  const seen: LlmRequest[] = [];
  const client: LlmClient = {
    userTurn: (text) => ({ role: 'user', text }), estimateCostUsd: () => 0,
    complete: vi.fn(async (r: LlmRequest): Promise<LlmResult> => { seen.push(r); return { json: toWireDesign(step), assistantTurn: Object.freeze({ role: 'assistant' }), usage }; }),
  };
  return { client, seen };
}
const RS = { instruction: 'change it', width: null, depth: null, height: null, detail: 'moderate' as const };
const bp = (name: string, at: [number, number, number], size: [number, number, number]) =>
  ({ name, role: '', miters: [], bevels: [], chamfers: [], holes: [], bands: [], tapers: [], material: 'pine', at: { x: at[0], y: at[1], z: at[2] }, size: { x: size[0], y: size[1], z: size[2] } });
const PIN: HoleRow = { id: 'h1', face: 'thickness', from: 'max', diameter: 0.25, depth: 0.375, along: 'length', alongFrom: 'min', station: 5, count: 4, pitch: 2, acrossFrom: 'min', inset: 2, point: true };
const caseOf = (row: HoleRow): SloydDocument => migrateDocument((() => {
  const d = designToDocument({ name: 'Case', assemblies: [], parts: [bp('Side', [0, 0, 0], [0.75, 30, 11.25])] }).doc;
  return { ...d, boards: d.boards.map((b) => ({ ...b, holes: [{ ...row }] })) };
})());
const echo = (doc: SloydDocument) => {
  const p = plainForRefine(doc); if ('refused' in p) throw new Error(p.refused.message);
  const r = documentToDesign(p.plain, REFINE_MAX); if ('refused' in r) throw new Error(r.refused.message);
  return r.design;
};
const withHoles = (d: GeneratedDesign, f: (h: Record<string, unknown>) => Record<string, unknown>) =>
  ({ ...d, parts: [{ ...d.parts[0]!, holes: (d.parts[0]!.holes as unknown as Record<string, unknown>[]).map(f) }] }) as unknown as GeneratedDesign;
const refine = async (doc: SloydDocument, step: GeneratedDesign) => {
  const { client, seen } = fakeClient(step);
  const out = await runRefine(client, doc, RS, new AbortController().signal, () => {});
  if ('refused' in out) throw new Error(out.refused.message);
  return { holes: flatDocument(out.doc).boards[0]!.holes, seen };
};

describe('Refine and a pointed row (fu 1078)', () => {
  const doc = caseOf(PIN);
  it('the design Refine sends says point: true', () => {
    expect((echo(doc).parts[0]!.holes![0]!).point).toBe(true);
  });
  it('an echoed row comes back as it was (its id and point)', async () => {
    expect((await refine(doc, echo(doc))).holes).toEqual([PIN]);
  });
  it('one more pin (count 4 → 5): the re-derived row KEEPS its point (the measured case)', async () => {
    const { holes } = await refine(doc, withHoles(echo(doc), (h) => ({ ...h, count: (h.count as number) + 1 })));
    expect(holes).toHaveLength(1);
    expect(holes[0]!.count).toBe(5);
    expect(holes[0]!.point).toBe(true);
  });
  it('the model flips the point off: the row comes back flat, with no point key', async () => {
    const { holes } = await refine(doc, withHoles(echo(doc), (h) => ({ ...h, point: false })));
    expect(holes).toHaveLength(1);
    expect('point' in holes[0]!).toBe(false);
    expect(holes[0]!.id).not.toBe(PIN.id);
  });
  it('the model points a flat row: the row comes back pointed', async () => {
    const { id: _i, point: _p, ...rest } = PIN;
    const flat = caseOf({ id: 'h1', ...rest });
    const { holes } = await refine(flat, withHoles(echo(flat), (h) => ({ ...h, point: true })));
    expect(holes[0]!.point).toBe(true);
  });
});
