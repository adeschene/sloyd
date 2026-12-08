// fu 970 D4: a site whose two parts already share a recognised FACE biscuit pair is fixed as butt, never sent, never counted in the
// estimate, and named by its own line (`already biscuited`) in place of the left-alone line Task 3's pre-call gives its entering part.
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { createBoard, createDocument, flatDocument, migrateDocument } from '../../document/document';
import type { Board, FlatDocument, SloydDocument } from '../../document/document';
import { applyButtBiscuits, buttBiscuitPlan } from '../../document/biscuits';
import { biscuitSlotFaults } from '../../document/biscuitSlotFaults';
import { alreadyBiscuitedLine } from '../../document/ruledOutText';
import * as splines from '../../document/splines';
import type { LlmClient, LlmUsage } from '../../llm/types';
import { CHARS_PER_TOKEN } from '../estimate';
import { JOINERY_OUTPUT_PER_SITE, joineryEstimateUsd, runJoinery } from '../run';
import { narrowSites } from './alreadyJoined';
import { siteMessage } from './choose';
import { featureAllowed } from './featureZones';
import { findSites } from './sites';
import type { Site } from './sites';
import { biscuitCarcase, looseAndBiscuitedContact } from './slotJoineryFixtures';
import { looseTenonJoints } from '../../document/looseTenons';

// The recogniser counted, so a biscuit-free narrowing can be shown never to call it.
vi.mock('../../document/splines', async (orig) => {
  const real = await orig<typeof import('../../document/splines')>();
  return { ...real, biscuitJoints: vi.fn(real.biscuitJoints) };
});
const recogniser = vi.mocked(splines.biscuitJoints);
beforeEach(() => { recogniser.mockClear(); });

const label = (flat: FlatDocument, s: Site) => `${flat.boards[s.enter]!.name} → ${flat.boards[s.receive]!.name}`;
function narrowed(doc: SloydDocument) {
  const flat = flatDocument(doc);
  const found = findSites(flat);
  recogniser.mockClear();
  return { flat, found, out: narrowSites(doc, flat, found) };
}

/** The carcase with Top's face slots removed: Left → Top and Right → Top now have a biscuit-slotted ENTERING part and no pair. */
const topStripped = (): SloydDocument => {
  const d = biscuitCarcase();
  return { ...d, boards: d.boards.map((b) => {
    if (b.name !== 'Top') return b;
    const { biscuitSlots: _f, ...rest } = b as Board;
    return rest as Board;
  }) };
};

/**
 * A 1/2" panel laid on the edge of a 0.24" rail, one face biscuit pair between them: a face-against-edge site the FINDER offers only
 * butt (the rail is under 1/4" thick, so no rabbet), the analogue of round 1's thin receiver. `buttBiscuitPlan` will not plan an
 * edge-to-face joint with a thin panel (BB-R25), so the pair is planned on 3/4" stock and then reshaped, both slots centred across
 * the rail's 0.24" (inset 0.04126 of a 0.1575" kerf): the stored pair a user can author by hand in Properties. Both slots are sound
 * (`biscuitSlotFaults`), and the recogniser returns the pair (asserted below).
 */
function thinEdge(): SloydDocument {
  const R = createBoard({ id: 'R', name: 'Rail', posture: 'on-edge', rotation: 0, length: 12, width: 3, thickness: 0.75, position: [0, 0, 0] });
  const A = createBoard({ id: 'A', name: 'Panel', length: 12, width: 6, thickness: 0.75, position: [0, 3, 0] });
  const d = migrateDocument({ ...createDocument('Thin edge'), boards: [R, A] }) as SloydDocument;
  const plan = buttBiscuitPlan(d, ['A', 'R'], { size: null, count: null });
  if (typeof plan === 'string') throw new Error(plan);
  const j = applyButtBiscuits(d, plan);
  const centred = (b: Board): Board => ({ ...b, biscuitSlots: b.biscuitSlots!.map((s) => ({ ...s, inset: 0.04126 })) });
  return { ...j, boards: (j.boards as Board[]).map((b) => centred(b.id === 'A' ? { ...b, thickness: 0.5 } : { ...b, thickness: 0.24 })) };
}

describe('narrowSites: already biscuited (fu 970 D4)', () => {
  it('the carcase: sites 1–4 fixed as butt and reported, their ruled-out entries gone; sites 5–8 as featureAllowed left them', () => {
    const { flat, found, out } = narrowed(biscuitCarcase());
    const first = found.slice(0, 4);
    expect(first.map((s) => label(flat, s))).toEqual(['Left → Bottom', 'Left → Top', 'Right → Bottom', 'Right → Top']);
    expect(out.biscuited).toEqual(first.map((s) => s.id));
    for (const s of out.sites.slice(0, 4)) expect(s.allowed).toEqual(['butt']);
    // Task 3's pre-call had ruled out every growing kind there, left alone; the line below replaces those entries.
    const allowed = featureAllowed(flat, found);
    expect(allowed.ruledOut.filter((r) => r.site <= 4).length).toBeGreaterThan(0);
    expect(out.ruledOut).toEqual(allowed.ruledOut.filter((r) => r.site > 4));
    expect(out.sites.slice(4)).toEqual(allowed.sites.slice(4));
    expect(out.loose).toEqual([]);
    expect(out.usesLoose).toBe(false);
  });

  it('a biscuit-free document: `biscuited` is [] and the recogniser is never called', () => {
    const post = (id: string, name: string, x: number) =>
      createBoard({ id, name, posture: 'upright', length: 30, width: 1.5, thickness: 1.5, position: [x - 0.75, 0, -0.75] });
    const rail = createBoard({ id: 'ra', name: 'Rail', posture: 'on-edge', rotation: 0, length: 10.5, width: 3, thickness: 0.75, position: [-5.25, 10, -0.375] });
    const { out } = narrowed(migrateDocument({ ...createDocument('Plain'), boards: [post('pa', 'Post A', -6), post('pb', 'Post B', 6), rail] }) as SloydDocument);
    expect(out.biscuited).toEqual([]);
    expect(recogniser).not.toHaveBeenCalled();
  });

  it('the thin edge: the finder offers only butt, nothing is ruled out, the pair is recognised; the site is reported biscuited', () => {
    const doc = thinEdge();
    const flat = flatDocument(doc);
    for (const b of flat.boards) for (const s of b.biscuitSlots!) expect(biscuitSlotFaults(b, s)).toEqual([]);
    expect(splines.biscuitJoints(flat).map((j) => j.pairs.map((p) => p.kind))).toEqual([['face']]);
    const found = findSites(flat);
    expect(found.map((s) => [label(flat, s), s.kind, s.allowed])).toEqual([['Panel → Rail', 'face-against-edge', ['butt']]]);
    expect(featureAllowed(flat, found).ruledOut).toEqual([]);
    const { out } = narrowed(doc);
    expect(out.biscuited).toEqual([found[0]!.id]);
    expect(out.ruledOut).toEqual([]);
  });
});

describe('narrowSites: loose first (fu 978 (k))', () => {
  it('one contact with a loose pair AND a face biscuit pair is reported loose, never also biscuited', () => {
    const doc = looseAndBiscuitedContact();
    const { flat, found, out } = narrowed(doc);
    // The fixture really is both: each recogniser returns the one pair, between the site's two parts.
    const names = (j: { a: number; b: number }) => [flat.boards[j.a]!.name, flat.boards[j.b]!.name].sort();
    expect(looseTenonJoints(flat).map(names)).toEqual([['Bottom', 'Left']]);
    expect(splines.biscuitJoints(flat).filter((j) => j.pairs.some((p) => p.kind === 'face')).map(names)).toEqual([['Bottom', 'Left']]);
    expect(found.map((s) => label(flat, s))).toEqual(['Left → Bottom']);
    expect(out.loose).toEqual([found[0]!.id]);
    expect(out.usesLoose).toBe(true);
    expect(out.biscuited).toEqual([]);
    expect(out.sites.map((s) => s.allowed)).toEqual([['butt']]);
    expect(out.ruledOut).toEqual([]);
  });
});

describe('the estimate counts only the sites sent (fu 970 D4)', () => {
  const client: LlmClient = { userTurn: (text) => ({ role: 'user', text }), estimateCostUsd: () => 0, complete: vi.fn() };
  const shapeOf = (doc: SloydDocument, sites?: readonly Site[], loose?: readonly number[], usesLoose?: boolean) => {
    const spy = vi.fn((u: LlmUsage) => u.inputTokens);
    const range = joineryEstimateUsd({ ...client, estimateCostUsd: spy }, doc, sites, loose, usesLoose);
    return { range, usage: spy.mock.calls[0]?.[0] };
  };

  it('the carcase: only the shelf and divider sites are priced, passed or narrowed by the estimate itself', () => {
    const doc = biscuitCarcase();
    const { flat, out } = narrowed(doc);
    const later = out.sites.slice(4);
    const passed = shapeOf(doc, out.sites, [...out.loose, ...out.biscuited], out.usesLoose).usage!;
    expect(passed.outputTokens).toBe(4 * JOINERY_OUTPUT_PER_SITE);
    expect(passed.inputTokens).toBe(Math.ceil(siteMessage(flat, later, false).length / CHARS_PER_TOKEN));
    expect(shapeOf(doc).usage).toEqual(passed);
  });

  it('the thin edge (finder: butt only): the biscuited site is not priced, so there is nothing to price', () => {
    const doc = thinEdge();
    const { out } = narrowed(doc);
    expect(shapeOf(doc).range).toBeNull();
    expect(shapeOf(doc, out.sites, [...out.loose, ...out.biscuited], out.usesLoose).range).toBeNull();
  });
});

describe('runJoinery: already biscuited (fu 970 D4)', () => {
  const usage: LlmUsage = { inputTokens: 1, outputTokens: 1, cacheReadTokens: 0, cacheWriteTokens: 0 };
  /** A joinery client answering butt at every site it is sent. */
  const buttClient = () => {
    const complete = vi.fn(async (req: { messages: { text: string }[] }) => {
      const ids = [...req.messages[0]!.text.matchAll(/Site (\d+) /g)].map((m) => Number(m[1]));
      return { json: { joints: ids.map((site) => ({ site, joint: 'butt' })) }, assistantTurn: {}, usage };
    });
    return { complete, client: { userTurn: (text: string) => ({ role: 'user', text }), estimateCostUsd: () => 0, complete } as unknown as LlmClient };
  };
  const firstMessage = (complete: ReturnType<typeof vi.fn>) => (complete.mock.calls[0] as unknown as [{ messages: { text: string }[] }])[0].messages[0]!.text;
  const sitesOf = (text: string) => text.slice(text.indexOf('Sites:'));

  it('the carcase: four `already biscuited` lines; only the shelf and divider are sent', async () => {
    const doc = biscuitCarcase();
    const { client, complete } = buttClient();
    const out = await runJoinery(client, doc, new AbortController().signal, () => {});
    if (!('result' in out)) throw new Error(JSON.stringify(out));
    expect(complete).toHaveBeenCalledTimes(1);
    const sites = sitesOf(firstMessage(complete));
    expect(sites).toContain('Shelf → Left');
    expect(sites).toContain('Divider → Bottom');
    expect(sites).not.toMatch(/\b(Left|Right) → /);
    expect(out.notes.slice(0, 4)).toEqual([
      'Left → Bottom: left as it is — already biscuited.',
      'Left → Top: left as it is — already biscuited.',
      'Right → Bottom: left as it is — already biscuited.',
      'Right → Top: left as it is — already biscuited.',
    ]);
    expect(out.notes.filter((n) => /\b(Left|Right) → /.test(n))).toHaveLength(4);
    expect(alreadyBiscuitedLine('Left', 'Bottom')).toBe(out.notes[0]);
  });

  it('Top unslotted: a slotted entering part with no pair keeps the left-alone BUTT line; the paired sites read `already biscuited`', async () => {
    const doc = topStripped();
    const { client } = buttClient();
    const out = await runJoinery(client, doc, new AbortController().signal, () => {});
    if (!('result' in out)) throw new Error(JSON.stringify(out));
    expect(out.notes.slice(0, 4)).toEqual([
      'Left → Bottom: left as it is — already biscuited.',
      'Left → Top: left as a butt — Left has biscuit slots, so joinery leaves its size and place alone.',
      'Right → Bottom: left as it is — already biscuited.',
      'Right → Top: left as a butt — Right has biscuit slots, so joinery leaves its size and place alone.',
    ]);
  });

  it('the thin edge: the biscuited site the finder offered only butt is not sent, and gets its line', async () => {
    const doc = thinEdge();
    const { client, complete } = buttClient();
    const out = await runJoinery(client, doc, new AbortController().signal, () => {});
    if (!('result' in out)) throw new Error(JSON.stringify(out));
    expect(complete).not.toHaveBeenCalled();
    expect(out.notes).toEqual(['Panel → Rail: left as it is — already biscuited.']);
    expect(out.chosen).toBe(0);
  });
});
