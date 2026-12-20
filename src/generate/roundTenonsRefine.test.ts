import { afterEach, describe, expect, it, vi } from 'vitest';
import { runRefine } from './run';
import { REFINE_MAX, plainForRefine } from './refine';
import { documentToDesign } from '../document/refineDesign';
import { flatDocument } from '../document/document';
import type { SloydDocument } from '../document/document';
import { toWireDesign } from '../document/generated';
import type { GeneratedDesign } from '../document/generated';
import type { LlmClient, LlmRequest, LlmResult } from '../llm/types';
import * as fingerClaim from './joints/fingerClaim';
import { joinedStretcheredPosts } from './joints/roundTenonJoineryFixtures';

vi.mock('./joints/fingerClaim', async (orig) => {
  const a = await orig<typeof import('./joints/fingerClaim')>();
  return { ...a, changedKept: vi.fn(a.changedKept) };
});
afterEach(() => { vi.mocked(fingerClaim.changedKept).mockReset(); });

/*
 * fu 460 D1, D6: a joined Refine of a project with a round-tenoned part is no longer refused; the tenoned part is kept exactly
 * (round tenons spec §9, `keepsExactly`) and GUARDED through the re-join (`guardedKept` in run.ts, `changedKept`).
 */
const usage = { inputTokens: 10, outputTokens: 5, cacheReadTokens: 0, cacheWriteTokens: 0 };
function fakeClient(steps: unknown[]) {
  let i = 0;
  const client: LlmClient = {
    userTurn: (text) => ({ role: 'user', text }),
    estimateCostUsd: () => 0,
    complete: vi.fn(async (_req: LlmRequest): Promise<LlmResult> => {
      const step = steps[Math.min(i, steps.length - 1)] as GeneratedDesign;
      const turn = Object.freeze({ role: 'assistant', n: i++ });
      return { json: toWireDesign(step), assistantTurn: turn, usage };
    }),
  };
  return client;
}
const RS = { instruction: 'change it', width: null, depth: null, height: null, detail: 'moderate' as const };

describe('a joined Refine keeps a round-tenoned part and its joints (fu 460)', () => {
  it('refined unchanged: the joints re-applied, the rung kept exactly and guarded, its seats intact', async () => {
    const doc = joinedStretcheredPosts() as unknown as SloydDocument;
    const p = plainForRefine(doc);
    if ('refused' in p) throw new Error(p.refused.message);
    const r = documentToDesign(p.plain, REFINE_MAX);
    if ('refused' in r) throw new Error(r.refused.message);
    expect(r.design.parts.map((q) => q.name)).not.toContain('Stretcher');
    const client = fakeClient([r.design]);
    const out = await runRefine(client, doc, RS, new AbortController().signal, () => {});
    if ('refused' in out) throw new Error(out.refused.message);
    expect(out.joints?.notJoined).toBeUndefined();
    expect(out.joints?.kept).toBe(2);
    const names = vi.mocked(fingerClaim.changedKept).mock.calls.map((c) => c[3]);
    expect(names).toHaveLength(1);
    expect(names[0]).toContain('Stretcher');
    const named = (d: SloydDocument, n: string) => flatDocument(d).boards.find((b) => b.name === n)!;
    expect(JSON.stringify(named(out.doc, 'Stretcher'))).toBe(JSON.stringify(named(doc, 'Stretcher')));
    for (const n of ['Post a', 'Post b']) {
      expect(named(out.doc, n).holes, n).toEqual(named(doc, n).holes);
      expect(named(out.doc, n).cuts.length, n).toBe(named(doc, n).cuts.length);
    }
  });

  it('a re-join that changed the rung\'s tenon comes back unjoined', async () => {
    const doc = joinedStretcheredPosts() as unknown as SloydDocument;
    const p = plainForRefine(doc);
    if ('refused' in p) throw new Error(p.refused.message);
    const r = documentToDesign(p.plain, REFINE_MAX);
    if ('refused' in r) throw new Error(r.refused.message);
    // The REAL guard, judging a joined result whose rung tenon is 1/8" longer than the kept one.
    const real = (await vi.importActual<typeof import('./joints/fingerClaim')>('./joints/fingerClaim')).changedKept;
    vi.mocked(fingerClaim.changedKept).mockImplementationOnce((o, rp, j, n, d) => real(o, rp, { ...j, boards: j.boards.map((b) =>
      (b.name === 'Stretcher' && 'tenons' in b ? { ...b, tenons: b.tenons!.map((t) => ({ ...t, length: t.length + 1 / 8 })) } : b)) } as SloydDocument, n, d));
    const out = await runRefine(fakeClient([r.design]), doc, RS, new AbortController().signal, () => {});
    if ('refused' in out) throw new Error(out.refused.message);
    expect(out.joints?.notJoined).toBeDefined();
  });
});
