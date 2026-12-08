// fu 970 D1: the three whole-project refusals (splined, keyed and face-biscuited parts) are gone from Add joinery, Repair and a
// joined Refine. A slotted project is joined around its slots (Tasks 1–4), its slots, kerfs and pairs untouched; Repair and a
// joined Refine read it back like any other.
import { describe, expect, it, vi } from 'vitest';
import { flatDocument } from '../../document/document';
import type { SloydDocument } from '../../document/document';
import { biscuitJoints, splineJoints } from '../../document/splines';
import type { LlmClient, LlmUsage } from '../../llm/types';
import { runJoinery } from '../run';
import type { JoineryOutcome } from '../run';
import { plainForRefine } from '../refine';
import { repairDocument } from './repair';
import { joineryRefusal } from './tapers';
import { biscuitCarcase, keyedBoxBottomUnder, keyedBoxWithDivider, splinedBoxWithDivider } from './slotJoineryFixtures';
import { keyJoints } from '../../document/keyedMiters';

const usage: LlmUsage = { inputTokens: 1, outputTokens: 1, cacheReadTokens: 0, cacheWriteTokens: 0 };
/** A joinery client answering `joint` at every site it is sent (no paid call). */
const scripted = (joint: string) => {
  const complete = vi.fn(async (req: { messages: { text: string }[] }) => {
    const ids = [...req.messages[0]!.text.matchAll(/Site (\d+) /g)].map((m) => Number(m[1]));
    return { json: { joints: ids.map((site) => ({ site, joint })) }, assistantTurn: {}, usage };
  });
  return { complete, client: { userTurn: (text: string) => ({ role: 'user', text }), estimateCostUsd: () => 0, complete } as unknown as LlmClient };
};
const joinedBy = async (doc: SloydDocument, joint: string): Promise<JoineryOutcome> => {
  const { client } = scripted(joint);
  const out = await runJoinery(client, doc, new AbortController().signal, () => {});
  if (!('result' in out)) throw new Error(JSON.stringify(out));
  return out;
};
/** Every stored slot, kerf and face slot, by part name. */
const slotsOf = (doc: SloydDocument) => flatDocument(doc).boards.map((b) => JSON.stringify([b.name, b.miterSlots, b.miterKeys, b.biscuitSlots]));
const named = (out: JoineryOutcome) => {
  const flat = flatDocument(out.result.doc);
  return (n: string) => flat.boards.find((b) => b.name === n)!;
};

describe('no whole-project refusal for a slotted project (fu 970 D1)', () => {
  it.each([['splinedBoxWithDivider', splinedBoxWithDivider], ['keyedBoxBottomUnder', keyedBoxBottomUnder], ['biscuitCarcase', biscuitCarcase]] as const)(
    '%s: joineryRefusal is null in every entry', (_, make) => {
      for (const e of ['joinery', 'repair', 'refine'] as const) expect(joineryRefusal(e, make()), e).toBeNull();
    });
});

describe('splinedBoxWithDivider: joined around its splines (fu 970 D1)', () => {
  it('runJoinery dadoes the bottom and the divider; four spline joints, every slot as it was', async () => {
    const doc = splinedBoxWithDivider();
    const out = await joinedBy(doc, 'dado');
    expect(out.result.applied.map((a) => a.joint)).toEqual(['dado', 'dado', 'dado', 'dado']);
    expect(out.violations).toEqual([]);
    const part = named(out);
    for (const n of ['Side left', 'Side right', 'Front', 'Back']) expect(part(n).cuts.length, n).toBe(1);
    expect(splineJoints(flatDocument(out.result.doc))).toHaveLength(4);
    expect(slotsOf(out.result.doc)).toEqual(slotsOf(doc));
  });

  it('Repair is not refused: nothing to repair', async () => {
    const { result } = await joinedBy(splinedBoxWithDivider(), 'dado');
    expect(repairDocument(result.doc)).toBeNull();
  });

  it('a joined Refine is not refused: the four dados are read back and the plain parts keep every slot', async () => {
    const doc = splinedBoxWithDivider();
    const { result } = await joinedBy(doc, 'dado');
    const base = plainForRefine(result.doc);
    if (!('plain' in base)) throw new Error(JSON.stringify(base));
    expect(base.joints!.map((j) => `${j.enter} → ${j.receive}: ${j.choice.joint}`).sort()).toEqual(['Bottom → Side left: dado', 'Bottom → Side right: dado', 'Divider → Back: dado', 'Divider → Front: dado']);
    expect(slotsOf(base.plain)).toEqual(slotsOf(doc));
    expect(flatDocument(base.plain).boards.every((b) => b.cuts.length === 0)).toBe(true);
  });
});

describe('biscuitCarcase: joined around its face biscuits (fu 970 D1)', () => {
  it('runJoinery dadoes the shelf and the divider; eight face pairs, four `already biscuited` lines, every slot as it was', async () => {
    const doc = biscuitCarcase();
    const out = await joinedBy(doc, 'dado');
    expect(out.result.applied.map((a) => a.joint)).toEqual(['butt', 'butt', 'butt', 'butt', 'dado', 'dado', 'dado', 'dado']);
    expect(out.violations).toEqual([]);
    const part = named(out);
    for (const n of ['Left', 'Right', 'Bottom', 'Shelf']) expect(part(n).cuts.length, n).toBe(1);
    expect(out.notes.filter((n) => n.endsWith('already biscuited.'))).toHaveLength(4);
    const pairs = biscuitJoints(flatDocument(out.result.doc)).flatMap((j) => j.pairs);
    expect(pairs).toHaveLength(8);
    expect(pairs.every((p) => p.kind === 'face')).toBe(true);
    expect(slotsOf(out.result.doc)).toEqual(slotsOf(doc));
  });

  it('Repair is not refused: nothing to repair', async () => {
    const { result } = await joinedBy(biscuitCarcase(), 'dado');
    expect(repairDocument(result.doc)).toBeNull();
  });

  it('a joined Refine is not refused: the four dados are read back and the plain parts keep every face slot', async () => {
    const doc = biscuitCarcase();
    const { result } = await joinedBy(doc, 'dado');
    const base = plainForRefine(result.doc);
    if (!('plain' in base)) throw new Error(JSON.stringify(base));
    expect(base.joints!.filter((j) => j.choice.joint !== 'butt').map((j) => `${j.enter} → ${j.receive}: ${j.choice.joint}`).sort())
      .toEqual(['Divider → Bottom: dado', 'Divider → Shelf: dado', 'Shelf → Left: dado', 'Shelf → Right: dado']);
    expect(slotsOf(base.plain)).toEqual(slotsOf(doc));
  });
});

describe('keyedBoxBottomUnder: not refused (fu 970 D1)', () => {
  it('runJoinery runs; every wall is left alone, every kerf as it was; Repair and a joined Refine are not refused', async () => {
    const doc = keyedBoxBottomUnder();
    const out = await joinedBy(doc, 'rabbet');
    expect(slotsOf(out.result.doc)).toEqual(slotsOf(doc));
    expect(repairDocument(out.result.doc)).toBeNull();
    expect(plainForRefine(out.result.doc)).not.toHaveProperty('refused');
  });
});

describe('keyedBoxWithDivider: joined around its keys (fu 970 D1)', () => {
  it('runJoinery dadoes the bottom and the divider; four key joints, every kerf as it was; Repair and a joined Refine read it back', async () => {
    const doc = keyedBoxWithDivider();
    expect(keyJoints(flatDocument(doc))).toHaveLength(4);
    const out = await joinedBy(doc, 'dado');
    expect(out.result.applied.map((a) => a.joint)).toEqual(['dado', 'dado', 'dado', 'dado']);
    expect(out.violations).toEqual([]);
    expect(keyJoints(flatDocument(out.result.doc))).toHaveLength(4);
    expect(slotsOf(out.result.doc)).toEqual(slotsOf(doc));
    expect(repairDocument(out.result.doc)).toBeNull();
    const base = plainForRefine(out.result.doc);
    if (!('plain' in base)) throw new Error(JSON.stringify(base));
    expect(base.joints!.map((j) => `${j.enter} → ${j.receive}: ${j.choice.joint}`).sort()).toEqual(['Bottom → Side left: dado', 'Bottom → Side right: dado', 'Divider → Back: dado', 'Divider → Front: dado']);
    expect(slotsOf(base.plain)).toEqual(slotsOf(doc));
  });
});
