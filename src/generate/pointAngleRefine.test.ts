import { describe, expect, it, vi } from 'vitest';
import { runRefine } from './run';
import { REFINE_MAX, plainForRefine } from './refine';
import { documentToDesign } from '../document/refineDesign';
import { flatDocument, migrateDocument } from '../document/document';
import type { HoleRow, RoundTenon, SloydDocument } from '../document/document';
import { designToDocument, toWireDesign } from '../document/generated';
import type { GeneratedDesign } from '../document/generated';
import type { LlmClient, LlmRequest, LlmResult } from '../llm/types';

// fu 1082, bit angle spec §8 (the user's ruling 2026-12-17, "Keep the part whole"): the design form has no point angle, so Refine
// keeps a part with a 135° or 90° point whole, as a reamed one (`keptWhole`), and names why to the model and the dialog. The same
// naming closes fu 449's gap: a kept reamed part was named nothing in the dialog and "has a compound end cut" to the model.
const usage = { inputTokens: 10, outputTokens: 5, cacheReadTokens: 0, cacheWriteTokens: 0 };
const fakeClient = (step: (seen: LlmRequest) => GeneratedDesign) => {
  const sent: LlmRequest[] = [];
  const client: LlmClient = {
    userTurn: (text) => ({ role: 'user', text }), estimateCostUsd: () => 0,
    complete: vi.fn(async (r: LlmRequest): Promise<LlmResult> => { sent.push(r); return { json: toWireDesign(step(r)), assistantTurn: Object.freeze({ role: 'assistant' }), usage }; }),
  };
  return { client, sent };
};
const RS = { instruction: 'change it', width: null, depth: null, height: null, detail: 'moderate' as const };
const bp = (name: string, at: [number, number, number], size: [number, number, number]) =>
  ({ name, role: '', miters: [], bevels: [], chamfers: [], holes: [], bands: [], tapers: [], material: 'pine', at: { x: at[0], y: at[1], z: at[2] }, size: { x: size[0], y: size[1], z: size[2] } });
const PIN: HoleRow = { id: 'h1', face: 'thickness', from: 'max', diameter: 0.25, depth: 0.375, along: 'length', alongFrom: 'min', station: 5, count: 4, pitch: 2, acrossFrom: 'min', inset: 2, point: true };
const docWith = (holes: HoleRow[], tenons?: RoundTenon[]): SloydDocument => migrateDocument((() => {
  const d = designToDocument({ name: 'Case', assemblies: [], parts: [bp('Side', [0, 0, 0], [0.75, 30, 11.25]), bp('Top', [0, 30, 0], [12, 0.75, 11.25])] }).doc;
  return { ...d, boards: d.boards.map((b) => (b.name === 'Side' ? { ...b, holes, ...(tenons ? { tenons } : {}) } : b)) };
})());
const echo = (doc: SloydDocument) => {
  const p = plainForRefine(doc); if ('refused' in p) throw new Error(p.refused.message);
  const r = documentToDesign(p.plain, REFINE_MAX); if ('refused' in r) throw new Error(r.refused.message);
  return r.design;
};
const refine = async (doc: SloydDocument) => {
  const { client, sent } = fakeClient(() => echo(doc));
  const out = await runRefine(client, doc, RS, new AbortController().signal, () => {});
  if ('refused' in out) throw new Error(out.refused.message);
  return { out, side: flatDocument(out.doc).boards.find((b) => b.name === 'Side')!, sent: JSON.stringify(sent[0]) };
};

describe('Refine keeps a part with a 135° or 90° point whole (spec §8)', () => {
  it.each([135, 90] as const)('%s°: the part is not sent, comes back as stored, and the reason is named', async (a) => {
    const row: HoleRow = { ...PIN, pointAngle: a };
    const doc = docWith([row]);
    expect(echo(doc).parts.map((p) => p.name)).toEqual(['Top']);
    const { out, side, sent } = await refine(doc);
    expect(side.holes).toEqual([row]);
    expect(out.leaning).toEqual({ kept: ['Side'], why: ['135° or 90° points'], replaced: [] });
    expect(sent).toContain('\\"Side\\" has holes with a 135° or 90° bit point and is kept as is:');
  });
  it('a 118° point is refined as before (the part is sent)', () => {
    expect(echo(docWith([PIN])).parts.map((p) => p.name).sort()).toEqual(['Side', 'Top']);
  });
});

describe('a kept reamed part is named (fu 449\'s gap)', () => {
  it('a reamed hole: the dialog says "reamed holes", the model "has reamed holes" (never "a compound end cut")', async () => {
    const { id: _i, point: _p, ...plain } = PIN;
    const { out, sent } = await refine(docWith([{ id: 'r1', ...plain, depth: 'through', count: 1, taper: 6 }]));
    expect(out.leaning).toEqual({ kept: ['Side'], why: ['reamed holes'], replaced: [] });
    expect(sent).toContain('\\"Side\\" has reamed holes and is kept as is:');
    expect(sent).not.toContain('compound end cut');
  });
});

describe('Refine keeps a part with a wedged round tenon whole (fu 1099 (b), wedged round tenons spec §8)', () => {
  const T: RoundTenon = { id: 't1', end: 'max', diameter: 0.5, length: 1, wedges: 1, wedgeDepth: 0.75, wedgeKerf: 1 / 16, wedgeSpread: 'width' };
  it('the part comes back as stored, its wedge kept, and the reason is named', async () => {
    const doc = docWith([], [T]);
    const { out, side, sent } = await refine(doc);
    expect(side.tenons).toEqual([T]);
    expect(out.leaning!.kept).toEqual(['Side']);
    expect(out.leaning!.why[0]).toContain('wedged round tenons');
    expect(sent).toContain('has wedged round tenons');
  });
});
