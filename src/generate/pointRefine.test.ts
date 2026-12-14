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
  it('the design Refine sends says bottom: twist', () => {
    expect((echo(doc).parts[0]!.holes![0]!).bottom).toBe('twist');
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
  it('the model flips the point off: the SAME row (its id) comes back flat, with no point key (spec §5 as ruled)', async () => {
    const { holes } = await refine(doc, withHoles(echo(doc), (h) => ({ ...h, bottom: 'flat' })));
    const { point: _p, ...flat } = PIN;
    expect(holes).toEqual([flat]);
  });
  it('a point-only flip keeps the row\'s linked hardware and the stored order of two rows', async () => {
    const two: HoleRow[] = [{ ...PIN, id: 'h2', inset: 9 }, { ...PIN }];
    const base = caseOf(PIN);
    const linked = migrateDocument({ ...base, hardwareTypes: [{ id: 'hw-pin', name: 'Shelf pin', packSize: 1, pricePerPack: null }],
      boards: base.boards.map((b) => ({ ...b, holes: two.map((r) => ({ ...r })), hardware: [{ type: 'hw-pin', count: 1, row: 'h1' }] })) });
    const { client } = fakeClient(withHoles(echo(linked), (h) => ({ ...h, bottom: 'flat' })));
    const out = await runRefine(client, linked, RS, new AbortController().signal, () => {});
    if ('refused' in out) throw new Error(out.refused.message);
    const side = flatDocument(out.doc).boards[0]!;
    expect(side.holes.map((r) => [r.id, 'point' in r])).toEqual([['h2', false], ['h1', false]]);
    expect(side.hardware).toEqual([{ type: 'hw-pin', count: 1, row: 'h1' }]);
    expect(out.changes.map((c) => c.text)).toEqual(['Side: hole row on the right face now flat-bottomed', 'Side: hole row on the right face now flat-bottomed']);
  });
  it('the model points a flat row: the row comes back pointed', async () => {
    const { id: _i, point: _p, ...rest } = PIN;
    const flat = caseOf({ id: 'h1', ...rest });
    const { holes } = await refine(flat, withHoles(echo(flat), (h) => ({ ...h, bottom: 'twist' })));
    expect(holes).toEqual([PIN]);
  });
});

describe('Refine and a brad-point row (fu 1081, brad-point spec §6)', () => {
  const BRAD: HoleRow = { ...PIN, point: 'brad' };
  const doc = caseOf(BRAD);
  it('the design says bottom: brad, and an echo comes back as it was', async () => {
    expect(echo(doc).parts[0]!.holes![0]!.bottom).toBe('brad');
    expect((await refine(doc, echo(doc))).holes).toEqual([BRAD]);
  });
  it('one more pin keeps the brad point', async () => {
    const { holes } = await refine(doc, withHoles(echo(doc), (h) => ({ ...h, count: (h.count as number) + 1 })));
    expect([holes[0]!.count, holes[0]!.point]).toEqual([5, 'brad']);
  });
  it('the model makes it a twist bit: the same row, point: true, and the change list says so', async () => {
    const { client } = fakeClient(withHoles(echo(doc), (h) => ({ ...h, bottom: 'twist' })));
    const out = await runRefine(client, doc, RS, new AbortController().signal, () => {});
    if ('refused' in out) throw new Error(out.refused.message);
    expect(flatDocument(out.doc).boards[0]!.holes).toEqual([PIN]);
    expect(out.changes.map((c) => c.text)).toEqual(['Side: hole row on the right face now pointed']);
  });
  it('a twist row made brad: the change list says brad point', async () => {
    const { client } = fakeClient(withHoles(echo(caseOf(PIN)), (h) => ({ ...h, bottom: 'brad' })));
    const out = await runRefine(client, caseOf(PIN), RS, new AbortController().signal, () => {});
    if ('refused' in out) throw new Error(out.refused.message);
    expect(flatDocument(out.doc).boards[0]!.holes).toEqual([BRAD]);
    expect(out.changes.map((c) => c.text)).toEqual(['Side: hole row on the right face now brad point']);
  });
});
