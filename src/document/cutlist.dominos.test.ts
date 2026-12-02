import { describe, expect, it } from 'vitest';
import { buildCutList } from './document';
import type { Board, FlatDocument, Mortise } from './types';
import { dominoDoorFrame } from './looseTenonFixtures';
import { dominoOf, looseTenonJoints } from './looseTenons';
import { buildPurchase, defaultShop } from './purchase';

// Dominos Task 4 (fu 899, Dominos spec §7, G3): a Domino pair is bought, not cut: no Loose tenons row, no Buying piece; weight
// (inv 63's equal-volume fill at part A's material) unchanged.

const strip = (flat: FlatDocument): FlatDocument => ({
  ...flat,
  boards: flat.boards.map((b) => ({ ...b, mortises: b.mortises?.map((m) => { const { domino: _d, ...rest } = m; return rest as Mortise; }) })),
});
/** The rails oak, the stiles pine: every pair's side B (the stile) adds a fill, so the weight READS the loose joints. */
const oakRails = (flat: FlatDocument): FlatDocument => ({ ...flat, boards: flat.boards.map((b) => (b.id.startsWith('rail') ? { ...b, material: 'oak' } : b)) });

describe('the cut list skips Domino pairs (spec §7, G3)', () => {
  it('every pair a Domino: the block is absent, and Buying has no loose tenon piece', () => {
    const flat = dominoDoorFrame();
    const joints = looseTenonJoints(flat);
    expect(joints.flatMap((j) => j.pairs.map((_, k) => dominoOf(flat, j, k)))).toEqual(['5x30', '5x30', '5x30', '5x30']);
    const list = buildCutList(flat);
    expect(list.looseTenons).toBeUndefined();
    expect('looseTenons' in list).toBe(false);
    // Control: the same frame with the marks stripped lists all four as cut stock.
    expect(buildCutList(strip(flat)).looseTenons!.rows.reduce((n, r) => n + r.qty, 0)).toBe(4);
    const p = buildPurchase(flat, list, defaultShop());
    expect(JSON.stringify(p)).not.toContain('Loose tenons');
  });

  it('one Domino pair and three shop-made: only the shop-made rows (3)', () => {
    const flat = dominoDoorFrame('5x30', ['sl-b', 'rb-0']);
    const list = buildCutList(flat);
    expect(list.looseTenons!.rows.reduce((n, r) => n + r.qty, 0)).toBe(3);
    expect(list.looseTenons!.pieces).toHaveLength(3);
  });

  it('a half-marked pair is shop-made: listed (C4)', () => {
    const flat = dominoDoorFrame('5x30', ['sl-b']);
    expect(buildCutList(flat).looseTenons!.rows.reduce((n, r) => n + r.qty, 0)).toBe(4);
  });

  it('weight is unchanged: the same frame with `domino` stripped weighs the same, and the fill is read (mixed materials)', () => {
    // A Domino is round-ended (fu 898, C2): the stripped frame keeps that shape as shop-made round ends, so only the mark differs.
    const flat = oakRails(dominoDoorFrame());
    const roundStripped = (f: FlatDocument): FlatDocument => ({ ...f, boards: f.boards.map((b) => ({ ...b, mortises: b.mortises?.map((m) => ({ ...m, ends: 'round' as const })) })) });
    const a = buildCutList(flat), b = buildCutList(roundStripped(strip(flat)));
    expect(a.pounds).toBe(b.pounds);
    expect(a.weight).toEqual(b.weight);
    expect(a.groups.map((g) => g.pounds)).toEqual(b.groups.map((g) => g.pounds));
    // The fill is live: with no mortises at all the pine weighs less than with oak tenons in its mortises.
    const bare: FlatDocument = { ...flat, boards: flat.boards.map((x) => ({ ...x, mortises: [] as Mortise[] }) as Board) };
    expect(buildCutList(bare).pounds).not.toBe(a.pounds);
  });
});
