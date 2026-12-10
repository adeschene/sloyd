import { describe, expect, it } from 'vitest';
import { createDocument, flatDocument } from './document';
import { FRAME, frameParts } from './splineFixtures';
import { applySplines, splineFills, splinePlan } from './splines';
import { applyKeys, keyFills, keyPlan } from './keyedMiters';
import { biscuitFrame } from './biscuitFixtures';
import { miterSlotFaults } from './miterSlotFaults';
import { miterKeyFaults } from './miterKeyFaults';
import { keyVolume } from './miterKeys';
import { biscuitLens, lensVolume, stoppedRun } from './miterSlots';
import { catalogOf } from './materials';
import { selectionWeight, weightByMaterial, weightOf } from './weight';
import type { Board, FlatDocument, SloydDocument } from './types';

/**
 * fu 794 (slots) and fu 809 (key kerfs): an EMPTY slot or kerf — fault-free, in no pair — takes its wood off its part (the kerf is
 * cut, nothing fills it). Joined ones are unchanged; a faulted one and a biscuit slot add nothing (Claude's calls, recorded in the
 * entries). Every fixture is maple, so the expected weight is the unslotted part's less Σ volume · ρ_maple / 1728.
 */

const maple = () => frameParts().map((b) => ({ ...b, material: 'maple' }));
const docOf = (boards: Board[]): SloydDocument => ({ ...createDocument('F'), boards });
const AUTO = { count: 1, kerf: null, depth: null, stops: [null, null] as [null, null], through: false, material: null as string | null };
const splined = (material: string | null = null): SloydDocument => {
  const doc = docOf(maple());
  const p = splinePlan(doc, FRAME, { ...AUTO, material });
  if (typeof p === 'string') throw new Error(p);
  return applySplines(doc, p);
};
const keyed = (material: string | null = null): SloydDocument => {
  const doc = docOf(maple());
  const p = keyPlan(doc, FRAME, { count: 1, kerf: 0.125, depth: 0.5, material });
  if (typeof p === 'string') throw new Error(p);
  return applyKeys(doc, p);
};
const rho = (f: FlatDocument) => catalogOf(f).get('maple')!.density as number;
const bare = (b: Board): Board => ({ ...b, miterSlots: undefined, miterKeys: undefined });
/** The frame with only the parts `keep` names (the others gone, so their partners' slots or kerfs are empty). */
const only = (doc: SloydDocument, keep: readonly string[]) => flatDocument({ ...doc, boards: (doc.boards as Board[]).filter((b) => keep.includes(b.id)) });

describe('fu 794: an empty spline slot weighs as removed wood', () => {
  it('a lone splined stile: one void per slot, its volume the slot\'s own; the part loses exactly that wood', () => {
    const f = only(splined(), ['L']);
    const l = f.boards[0]!;
    const fills = splineFills(f).get('L')!;
    expect(fills.length).toBe(l.miterSlots!.length);
    expect(fills.every((x) => x.material === null)).toBe(true);
    // The stopped slot's own volume (long · short · depth), never the spline blank.
    expect(fills.map((x) => x.volume)).toEqual(l.miterSlots!.map((s) => stoppedRun(s).long * s.short * s.depth));
    const removed = fills.reduce((t, x) => t + x.volume, 0);
    expect(removed).toBeGreaterThan(0);
    const plain = weightOf({ ...f, boards: [bare(l)] });
    expect(weightOf(f).pounds).toBeCloseTo(plain.pounds - (removed * rho(f)) / 1728, 12);
    expect(weightOf(f).unweighed).toEqual([]);
    expect(selectionWeight(f, new Set(['L'])).pounds).toBe(weightOf(f).pounds);
  });

  it('weightByMaterial still sums to weightOf, with no key for the empty slots', () => {
    const f = only(splined(), ['L', 'T']);   // L and T joined at their shared corner; each one's other end empty
    const by = weightByMaterial(f);
    expect([...by.keys()]).toEqual(['maple']);
    expect(by.get('maple')).toBeCloseTo(weightOf(f).pounds, 12);
    // Both joined and empty slots present: only the empty ones are voids (no spline material, so the joined pair adds nothing).
    const voids = [...splineFills(f).values()].flat();
    expect(voids.length).toBe(2);
  });

  it('a fully joined frame is byte for byte as before (no material: no fill at all)', () => {
    const f = flatDocument(splined());
    expect(splineFills(f).size).toBe(0);
    expect(weightOf(f)).toEqual(weightOf({ ...f, boards: f.boards.map(bare) }));
  });

  it('a walnut-splined frame with one part removed: the joined pairs fill, the orphaned slots are voids', () => {
    const f = only(splined('walnut'), ['L', 'T', 'R']);
    const all = [...splineFills(f).values()].flat();
    expect(all.filter((x) => x.material === 'walnut').length).toBe(4);
    expect(all.filter((x) => x.material === null).length).toBe(2);
  });

  it('a FAULTED lone slot adds nothing (Claude\'s call: its prism may leave the wood)', () => {
    const f = only(splined(), ['L']);
    const l = f.boards[0]!;
    const deep = { ...l, miterSlots: l.miterSlots!.map((s) => ({ ...s, depth: 40 })) };
    expect(deep.miterSlots.every((s) => miterSlotFaults(deep, s).length > 0)).toBe(true);
    const g: FlatDocument = { ...f, boards: [deep] };
    expect(splineFills(g).size).toBe(0);
    expect(weightOf(g).pounds).toBe(weightOf({ ...f, boards: [bare(l)] }).pounds);
  });

  it('a lone BISCUIT slot weighs as removed wood too (fu 835): its DRAWN lens, never its box', () => {
    const f = only(docOf(biscuitFrame().map((b) => ({ ...b, material: 'maple' }))), ['L']);
    expect(f.boards[0]!.miterSlots!.length).toBe(2);
    expect(f.boards[0]!.miterSlots!.every((s) => miterSlotFaults(f.boards[0]!, s).length === 0)).toBe(true);
    const fills = splineFills(f).get(f.boards[0]!.id)!;
    expect(fills).toEqual(f.boards[0]!.miterSlots!.map((s) => ({ volume: lensVolume(biscuitLens(f.boards[0]!, s, 'drawn')!, s.short), material: null })));
    expect(fills.every((x, i) => { const s = f.boards[0]!.miterSlots![i]!; return x.volume < stoppedRun(s).long * s.short * s.depth; })).toBe(true);
    expect(weightOf(f).pounds).toBeLessThan(weightOf({ ...f, boards: [bare(f.boards[0]!)] }).pounds);
  });
});

describe('fu 809: an empty key kerf weighs as removed wood', () => {
  it('a lone keyed stile: one void per kerf at keyVolume; the part loses exactly that wood', () => {
    const f = only(keyed('walnut'), ['L']);
    const l = f.boards[0]!;
    const fills = keyFills(f).get('L')!;
    expect(fills.length).toBe(l.miterKeys!.length);
    expect(fills.every((x) => x.material === null)).toBe(true);
    expect(fills.map((x) => x.volume)).toEqual(l.miterKeys!.map((k) => keyVolume(l, k)));
    const removed = fills.reduce((t, x) => t + x.volume, 0);
    expect(removed).toBeGreaterThan(0);
    expect(weightOf(f).pounds).toBeCloseTo(weightOf({ ...f, boards: [bare(l)] }).pounds - (removed * rho(f)) / 1728, 12);
    const by = weightByMaterial(f);
    expect([...by.keys()]).toEqual(['maple']);
    expect(by.get('maple')).toBeCloseTo(weightOf(f).pounds, 12);
  });

  it('a fully joined unmaterialed frame is byte for byte as before', () => {
    const f = flatDocument(keyed());
    expect(keyFills(f).size).toBe(0);
    expect(weightOf(f)).toEqual(weightOf({ ...f, boards: f.boards.map(bare) }));
  });

  it('a FAULTED lone kerf adds nothing', () => {
    const f = only(keyed(), ['L']);
    const l = f.boards[0]!;
    const deep = { ...l, miterKeys: l.miterKeys!.map((k) => ({ ...k, depth: 40 })) };
    expect(deep.miterKeys.every((k) => miterKeyFaults(deep, k).length > 0)).toBe(true);
    expect(keyFills({ ...f, boards: [deep] }).size).toBe(0);
  });
});
