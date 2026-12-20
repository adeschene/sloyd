import { describe, expect, it, vi } from 'vitest';
import { flatDocument } from '../../document/document';
import type { Board, FlatDocument, SloydDocument } from '../../document/types';
import { tenonFaults, tenonsOf } from '../../document/roundTenons';
import { tenonJoints } from '../../document/tenonJoints';
import { ruledOutLine } from '../../document/ruledOutText';
import type { LlmClient } from '../../llm/types';
import { applyJoints, leftAloneReason } from './recipes';
import type { JointChoice } from './recipes';
import { featureAllowed } from './featureZones';
import { findSites, rangesOf } from './sites';
import type { Site } from './sites';
import { gateUnjoin, sameJoined } from './unjoin';
import { changedKept } from './fingerClaim';
import { runJoinery } from '../run';
import { repairDocument } from './repair';
import { enteringShelves, joinedStretcheredPosts, pegRail, postWithOuterBatten, stretcheredPosts } from './roundTenonJoineryFixtures';
import { migrateDocument } from '../../document/document';

/*
 * fu 460: joinery, Repair and a joined Refine no longer refuse a round tenon; they rule kinds out per site instead
 * (spec 2026-12-20-sloyd-joinery-tolerates-round-tenons-design.md, D2–D6).
 */

const nameOf = (flat: FlatDocument, i: number) => flat.boards[i]!.name;
const named = (flat: FlatDocument, n: string) => flat.boards.find((b) => b.name === n)!;
/** Every non-butt kind a site allows, as the largest-size choice `featureAllowed` trials (stopped dado: its first stop end). */
const choiceFor = (flat: FlatDocument, s: Site, kind: JointChoice['joint']): JointChoice => {
  const r = rangesOf(s, flat);
  switch (kind) {
    case 'dado': return { site: s.id, joint: kind, depth: r.dadoDepth[1] };
    case 'rabbet': return { site: s.id, joint: kind, depth: r.rabbetDepth[1] };
    case 'mortise-tenon': return { site: s.id, joint: kind, tenonLength: r.tenonLength[1] };
    case 'stopped-dado': return { site: s.id, joint: kind, depth: r.dadoDepth[1], stopAt: s.stopEnds[0]!, inset: r.inset(s.stopEnds[0]!)[0] };
    default: return { site: s.id, joint: kind };
  }
};
/** `flat` with `kind` applied alone at site `s` (every other site butt). */
const alone = (flat: FlatDocument, sites: readonly Site[], s: Site, kind: JointChoice['joint']) =>
  applyJoints(flat, sites as Site[], sites.map((x) => (x.id === s.id ? choiceFor(flat, s, kind) : { site: x.id, joint: 'butt' as const })));
const seats = (flat: FlatDocument) => tenonJoints(flat).map((j) => [nameOf(flat, j.a), nameOf(flat, j.b), j.tenon, j.row].join('|')).sort();
const stripTenons = (flat: FlatDocument): FlatDocument => ({ ...flat, boards: flat.boards.map((b) => { const { tenons: _t, ...rest } = b; return rest as Board; }) });

describe('D3: no pocket into a round tenon\'s zone', () => {
  it('the peg rail: Q (into the zone) loses every pocket kind, named round tenons; R (clear) keeps all, and joins clean', () => {
    const flat = flatDocument(pegRail());
    const sites = findSites(flat);
    expect(sites.map((s) => [nameOf(flat, s.enter), nameOf(flat, s.receive), s.allowed])).toEqual([
      ['Q', 'P', ['mortise-tenon', 'dado', 'stopped-dado', 'loose-tenon', 'butt']],
      ['R', 'P', ['mortise-tenon', 'dado', 'stopped-dado', 'loose-tenon', 'butt']],
    ]);
    const out = featureAllowed(flat, sites);
    expect(out.ruledOut.map((r) => [r.site, r.kind, nameOf(flat, r.part), r.feature])).toEqual([
      [1, 'mortise-tenon', 'P', 'round tenons'], [1, 'dado', 'P', 'round tenons'], [1, 'stopped-dado', 'P', 'round tenons'],
    ]);
    expect(out.sites.map((s) => s.allowed)).toEqual([['loose-tenon', 'butt'], sites[1]!.allowed]);
    expect(ruledOutLine({ enter: 'Q', receive: 'P', kinds: ['mortise-tenon', 'dado', 'stopped-dado'], butt: false, part: 'P', feature: 'round tenons' }))
      .toBe("Q → P: mortise and tenon, dado and stopped dado ruled out — P's round tenons are in the way.");
    // Independent oracle (`tenonFaults`, the tenon's own decider): each ruled-out kind, applied anyway, faults the tenon; each
    // kept kind at R faults nothing.
    for (const k of ['mortise-tenon', 'dado', 'stopped-dado'] as const) {
      const q = alone(flat, sites, sites[0]!, k);
      expect(q.skipped, k).toEqual([]);
      expect(tenonFaults(named(q.doc, 'P'), tenonsOf(named(q.doc, 'P'))[0]!).map((f) => f.kind), `Q ${k}`).toContain('meets-feature');
      const r = alone(flat, sites, sites[1]!, k);
      expect(r.skipped, k).toEqual([]);
      expect(named(r.doc, 'P').cuts.length, `R ${k} cut`).toBe(1);
      expect(tenonFaults(named(r.doc, 'P'), tenonsOf(named(r.doc, 'P'))[0]!), `R ${k}`).toEqual([]);
    }
  });

  it('byte for byte without the tenon: the same sites array back, nothing ruled out', () => {
    const flat = stripTenons(flatDocument(pegRail()));
    const sites = findSites(flat);
    const out = featureAllowed(flat, sites);
    expect(out.sites).toBe(sites);
    expect(out.ruledOut).toEqual([]);
  });
});

describe('D2: a round-tenoned part is left alone', () => {
  it('a tenoned ENTERING part: every growing kind ruled out before any trial, marked left alone', () => {
    const flat = flatDocument(enteringShelves());
    const sites = findSites(flat);
    expect(sites.map((s) => [nameOf(flat, s.enter), nameOf(flat, s.receive)])).toEqual([['S', 'T'], ['S2', 'U']]);
    const out = featureAllowed(flat, sites);
    expect(out.ruledOut.map((r) => [r.site, r.kind, nameOf(flat, r.part), r.leftAlone])).toEqual([
      [1, 'mortise-tenon', 'S', true], [1, 'dado', 'S', true], [2, 'mortise-tenon', 'S2', true], [2, 'dado', 'S2', true],
    ]);
    expect(out.sites.map((s) => s.allowed)).toEqual([['loose-tenon', 'butt'], ['loose-tenon', 'butt']]);
  });

  it('applyJoints skips a grow of a tenoned part, in the left-alone sentence; the part and its tenon untouched', () => {
    const flat = flatDocument(enteringShelves());
    const sites = findSites(flat);
    for (const k of ['mortise-tenon', 'dado'] as const) {
      const res = alone(flat, sites, sites[0]!, k);
      expect(res.skipped, k).toEqual([{ site: 1, reason: 'S has a round tenon, so joinery leaves its size and place alone' }]);
      expect(JSON.stringify(named(res.doc, 'S')), k).toBe(JSON.stringify(named(flat, 'S')));
    }
  });

  it('the sentence counts: two round tenons', () => {
    const b = named(flatDocument(stretcheredPosts()), 'Stretcher');
    expect(tenonsOf(b)).toHaveLength(2);
    expect(leftAloneReason(b)).toBe('Stretcher has round tenons, so joinery leaves its size and place alone');
  });
});

describe('D4: every seated tenon stays seated', () => {
  for (const plinth of [false, true]) {
    it(`stretchered posts${plinth ? ' on a plinth (the posts enter and grow)' : ''}: every kind at every site keeps every seat`, () => {
      const flat = flatDocument(stretcheredPosts(plinth));
      expect(seats(flat)).toHaveLength(2);
      const sites = featureAllowed(flat, findSites(flat)).sites;
      // The rung makes no site with either post (its box stops at the shoulders).
      expect(sites.filter((s) => [s.enter, s.receive].some((i) => nameOf(flat, i) === 'Stretcher') && [s.enter, s.receive].some((i) => nameOf(flat, i).startsWith('Post')))).toEqual([]);
      let n = 0;
      for (const s of sites) {
        for (const k of s.allowed.filter((x) => x !== 'butt' && x !== 'loose-tenon')) {
          const res = alone(flat, sites, s, k);
          expect(res.skipped, `${s.id} ${k}`).toEqual([]);
          expect(seats(res.doc), `${s.id} ${k}`).toEqual(seats(flat));
          const [a, b] = [named(flat, 'Stretcher'), named(res.doc, 'Stretcher')];
          expect([b.length, b.width, b.thickness, b.tenons], `${s.id} ${k}`).toEqual([a.length, a.width, a.thickness, a.tenons]);
          expect([b.position[0], b.position[1] + res.drop, b.position[2]].map((v, i) => v - a.position[i]!).every((d) => Math.abs(d) < 1e-9), `${s.id} ${k} moved`).toBe(true);
          n += 1;
        }
      }
      expect(n).toBe(plinth ? 13 : 9);
    });
  }
});

describe('D4: the moving kinds and the loose tenon (measured, pinned)', () => {
  it('a half-lap that would move a socket holder away from its rung is refused by the move guard; the seats kept', () => {
    const flat = flatDocument(postWithOuterBatten());
    const sites = featureAllowed(flat, findSites(flat)).sites;
    expect(sites.map((s) => [s.kind, nameOf(flat, s.enter), nameOf(flat, s.receive), s.allowed])).toEqual([['crossing', 'Post a', 'Batten', ['half-lap', 'butt']]]);
    const res = applyJoints(flat, sites, [{ site: sites[0]!.id, joint: 'half-lap' }]);
    // The rung's box reaches into each socket (its tenons), so ANY move of a socket holder meets it.
    expect(res.skipped).toEqual([{ site: 1, reason: 'moving Post a would drive it into Stretcher' }]);
    expect(seats(res.doc)).toEqual(seats(flat));
    expect(seats(flat)).toHaveLength(2);
  });

  const usage = { inputTokens: 1, outputTokens: 1, cacheReadTokens: 0, cacheWriteTokens: 0 };
  /** runJoinery answering loose-tenon at every site it is sent. */
  const looseEverywhere = async (doc: SloydDocument) => {
    let sent = '';
    const complete = vi.fn(async (req: { messages: { text: string }[] }) => {
      sent = req.messages[0]!.text;
      const ids = [...sent.matchAll(/^(\d+)\. /gm)].map((m) => Number(m[1]));
      return { json: { joints: ids.map((site) => ({ site, joint: 'loose-tenon' })) }, assistantTurn: {}, usage };
    });
    const client = { userTurn: (text: string) => ({ role: 'user', text }), estimateCostUsd: () => 0, complete } as unknown as LlmClient;
    const out = await runJoinery(client, doc, new AbortController().signal, () => {});
    if (!('result' in out)) throw new Error(JSON.stringify(out));
    return { sent, out };
  };
  const faults = (flat: FlatDocument) => flat.boards.flatMap((b) => tenonsOf(b).flatMap((t) => tenonFaults(b, t)));

  it('a loose tenon is never planned at a tenon\'s end or zone (the planner reads it as already joined): S joins at its plain end, S2 and Q stay butt', async () => {
    const e = await looseEverywhere(enteringShelves());
    expect(e.sent).toContain('S → T');
    expect(e.sent).not.toContain('S2 → U');
    expect(e.out.result.applied.filter((a) => a.joint !== 'butt')).toEqual([{ site: 1, joint: 'loose-tenon' }]);
    expect(faults(flatDocument(e.out.result.doc))).toEqual([]);
    // Q straddling P's shoulder (x 7.6–8.35; the zone starts at 8) as well as inside it.
    const straddle = (d: SloydDocument) => migrateDocument({ ...d, boards: d.boards.map((b) => (b.name === 'Q' ? { ...b, position: [7.6, b.position[1], b.position[2]] as [number, number, number] } : b)) });
    for (const doc of [pegRail(), straddle(pegRail())]) {
      const p = await looseEverywhere(doc);
      expect(p.sent).not.toContain('Q → P');
      expect(p.out.result.applied.filter((a) => a.joint !== 'butt')).toEqual([{ site: 2, joint: 'loose-tenon' }]);
      expect(p.out.notes).toEqual(["Q → P: left as a butt — P's round tenons are in the way of every joint."]);
      expect(faults(flatDocument(p.out.result.doc))).toEqual([]);
    }
  });
});

describe('D5 and D6: the read-back and the kept-part guard see a round tenon', () => {
  const shifted = (flat: FlatDocument, by: number): FlatDocument => ({ ...flat, boards: flat.boards.map((b) => (b.name === 'Stretcher'
    ? { ...b, tenons: tenonsOf(b).map((t, i) => (i === 0 ? { ...t, diameter: t.diameter + by } : t)) } : b)) });

  it('sameJoined fails a tenon changed by 1/16" and passes one within the gate tolerance; the joined posts pass the gate', () => {
    const joined = joinedStretcheredPosts();
    expect(sameJoined(joined, structuredClone(joined))).toBe(true);
    expect(sameJoined(shifted(joined, 1 / 16), joined)).toBe(false);
    expect(sameJoined(shifted(joined, 1e-12), joined)).toBe(true);
    expect('refused' in gateUnjoin(joined)).toBe(false);
  });

  it('changedKept names a guarded kept part whose round tenon the re-join changed', () => {
    const joined = joinedStretcheredPosts() as unknown as SloydDocument;
    const plain = flatDocument(stretcheredPosts()) as unknown as SloydDocument;
    expect(changedKept(joined, plain, joined, ['Stretcher'])).toBeNull();
    expect(changedKept(joined, plain, shifted(joined as unknown as FlatDocument, 1 / 16) as unknown as SloydDocument, ['Stretcher'])).toBe('Stretcher');
  });
});

describe('D1 end to end: Add joinery and Repair run on a project with round tenons', () => {
  const usage = { inputTokens: 1, outputTokens: 1, cacheReadTokens: 0, cacheWriteTokens: 0 };
  it('the peg rail: one call; R joined with a mortise and tenon, Q left as a butt with its line; P\'s tenon unharmed', async () => {
    const doc = pegRail();
    const before = JSON.stringify(doc);
    const complete = vi.fn(async () => ({ json: { joints: [{ site: 2, joint: 'mortise-tenon', tenonLength: 0.5 }] }, assistantTurn: {}, usage }));
    const client = { userTurn: (text: string) => ({ role: 'user', text }), estimateCostUsd: () => 0, complete } as unknown as LlmClient;
    const out = await runJoinery(client, doc, new AbortController().signal, () => {});
    if (!('result' in out)) throw new Error(JSON.stringify(out));
    expect(complete).toHaveBeenCalledTimes(1);
    const sent = (complete.mock.calls[0] as unknown as [{ messages: { text: string }[] }])[0].messages[0]!.text;
    expect(sent).toContain('R → P');
    expect(sent).not.toContain('Q → P');
    expect(out.notes).toEqual(["Q → P: left as a butt — P's round tenons are in the way of every joint."]);
    expect(out.result.applied.filter((a) => a.joint !== 'butt')).toEqual([{ site: 2, joint: 'mortise-tenon' }]);
    const p = named(flatDocument(out.result.doc), 'P');
    expect(p.tenons).toEqual(named(flatDocument(doc), 'P').tenons);
    expect(tenonFaults(p, tenonsOf(p)[0]!)).toEqual([]);
    expect(JSON.stringify(doc)).toBe(before);
  });

  it('Repair reads the joined stretchered posts back: nothing to repair, never a refusal', () => {
    // null: every joint read back sound (before fu 460: "Repair can't join a part with a round tenon yet: Stretcher.").
    expect(repairDocument(joinedStretcheredPosts() as unknown as SloydDocument)).toBeNull();
  });
});
