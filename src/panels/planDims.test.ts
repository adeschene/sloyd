import { fitChain, noRoomNote, packPlaced, CHAIN_MAX, DIM_LABEL_PAD, EXT_GAP } from './planDims';
import { labelWidth } from './diagramLabels';
import type { PlacedLine } from '../document/placedDims';
import type { DimAxis } from '../document/dimensions';

// labelWidth('1"') = 2 × 12.4 = 24.8; + pad 8 = 32.8 needed. At scale 4: 1in = 4 (drop), 9in = 36 (keep).
const seg = (from: number, to: number) => ({ from, to, label: `${to - from}"` });
const axis = (chain: ReturnType<typeof seg>[]): DimAxis => ({ name: 'Height', overall: seg(0, 1), chain });

describe('fitChain', () => {
  it('drops a label that does not fit and says so', () => {
    const r = fitChain(axis([seg(0, 1), seg(1, 10), seg(10, 19), seg(19, 28)]), 4);
    expect(r.chain.map((c) => c.from)).toEqual([1, 10, 19]);
    expect(r.note).toBe('1 small height spacing not labelled');
  });
  it('drops only the narrow segments, however many, and keeps the ones that fit', () => {
    // Scale 4: a 1in segment is 4 wide, a 9in one 36 (label needs 12.4·chars+8 ≥ 20.4, so 36 fits).
    // 5 segments, 3 dropped (the 1in ones): the two 9in ones stay; no one-third rule omits the chain.
    const r = fitChain(axis([seg(0, 1), seg(1, 10), seg(10, 11), seg(11, 20), seg(20, 21)]), 4);
    expect(r.chain.map((c) => c.from)).toEqual([1, 11]);
    expect(r.note).toBe('3 small height spacings not labelled');
  });
  it('caps at CHAIN_MAX segments', () => {
    const many = (n: number) => axis(Array.from({ length: n }, (_, k) => seg(k, k + 1)));
    expect(CHAIN_MAX).toBe(12);
    expect(fitChain(many(12), 40).chain).toHaveLength(12);       // 1in = 40 ≥ 32.8: all fit
    expect(fitChain(many(13), 40)).toEqual({ chain: [], note: 'Height chain omitted — too dense' });
  });
  it('has no note for an empty chain', () => {
    expect(fitChain(axis([]), 4)).toEqual({ chain: [], note: null });
  });
});

describe('packPlaced (placed-dimensions spec §6.2, as amended)', () => {
  const SCALE = 10;
  const line = (id: string, from: number, to: number, label = 'a'): PlacedLine => ({ id, from, to, a: [from, 0], b: [to, 0], label, axis: 'x' });
  const rows = (lines: PlacedLine[]) => Object.fromEntries(packPlaced(lines, SCALE).packed.map((p) => [p.line.id, p.row]));

  it('two disjoint spans share row 0', () => {
    // 'a' and its pad fit every span below (the shortest is 30 units): none is past. A ends at 50; B starts at 60 ≥ 50 + 8.
    expect(labelWidth('a') + DIM_LABEL_PAD).toBeLessThanOrEqual(3 * SCALE);
    expect(rows([line('A', 0, 5), line('B', 6, 10)])).toEqual({ A: 0, B: 0 });
  });

  it('two overlapping spans take rows 0 and 1', () => {
    expect(rows([line('A', 0, 5), line('B', 4, 10)])).toEqual({ A: 0, B: 1 });
  });

  it('two spans closer than DIM_LABEL_PAD take rows 0 and 1', () => {
    // A ends at 50; B starts at 55, clear of A's span but inside the pad (50 + 8 > 55).
    expect(5 * SCALE + DIM_LABEL_PAD).toBeGreaterThan(5.5 * SCALE);
    expect(rows([line('A', 0, 5), line('B', 5.5, 10)])).toEqual({ A: 0, B: 1 });
  });

  it('a 1/4" span with a long label is past, and a span starting inside its label\'s room takes the next row (Review Focus 5)', () => {
    const label = '1/4"';
    const W = labelWidth(label);
    // Past: the label and its pad need more than the 2.5-unit span.
    expect(W + DIM_LABEL_PAD).toBeGreaterThan(0.25 * SCALE);
    // B starts at 30: clear of the span's own end (2.5 + 8) but inside the label's room (2.5 + 4 + W + 8).
    const start = 3 * SCALE;
    expect(start).toBeGreaterThanOrEqual(0.25 * SCALE + DIM_LABEL_PAD);
    expect(start).toBeLessThan(0.25 * SCALE + EXT_GAP + W + DIM_LABEL_PAD);
    const out = packPlaced([line('A', 0, 0.25, label), line('B', 3, 10)], SCALE).packed;
    expect(out.find((p) => p.line.id === 'A')).toMatchObject({ row: 0, label: 'past' });
    expect(out.find((p) => p.line.id === 'B')).toMatchObject({ row: 1, label: 'centre' });
  });

  it('a span starting past the label\'s room shares the row', () => {
    const label = '1/4"';
    const start = 0.25 * SCALE + EXT_GAP + labelWidth(label) + DIM_LABEL_PAD + 1;
    expect(rows([line('A', 0, 0.25, label), line('B', start / SCALE, 20)])).toEqual({ A: 0, B: 0 });
  });

  it('packs in order of from, whatever the input order', () => {
    // Sorted: A [0,5], B [6,12], C [20,30] all fit row 0. Taken in input order C would claim row 0 first and push A, B down.
    expect(rows([line('C', 20, 30), line('A', 0, 5), line('B', 6, 12)])).toEqual({ A: 0, B: 0, C: 0 });
  });

  it('breaks a tie on from by to', () => {
    // Sorted: S [0,3] row 0, L [0,5] row 1, N [4,9] row 0 (30 + 8 ≤ 40). Taking L first would put N in row 1.
    expect(rows([line('L', 0, 5), line('S', 0, 3), line('N', 4, 9)])).toEqual({ S: 0, L: 1, N: 0 });
  });

  it('a past label goes by room: past to when it fits hi, else before from when it fits lo (Amended ruling 3)', () => {
    const label = '1/4"';
    const W = labelWidth(label);
    // A [20, 20.25]: past would end at 202.5 + 4 + W, beyond hi = 210; before, it occupies [200 − 4 − W, 202.5].
    const hi = 210;
    expect(20.25 * SCALE + EXT_GAP + W).toBeGreaterThan(hi);
    const a = packPlaced([line('A', 20, 20.25, label)], SCALE, { hi }).packed[0]!;
    expect(a.label).toBe('before');
    // B [0, 15] ends at 150: clear of A's own span (200 − 8) but inside the label's room before it (200 − 4 − W − 8).
    expect(15 * SCALE + DIM_LABEL_PAD).toBeLessThanOrEqual(20 * SCALE);
    expect(15 * SCALE + DIM_LABEL_PAD).toBeGreaterThan(20 * SCALE - EXT_GAP - W);
    expect(Object.fromEntries(packPlaced([line('A', 20, 20.25, label), line('B', 0, 15)], SCALE, { hi }).packed.map((p) => [p.line.id, p.row])))
      .toEqual({ B: 0, A: 1 });
    // Ending exactly at hi it stays past, and reports no overhang.
    const atHi = packPlaced([line('A', 20, 20.25, label)], SCALE, { hi: 20.25 * SCALE + EXT_GAP + W });
    expect(atHi.packed[0]!.label).toBe('past');
    expect(atHi.overhang).toBe(0);
  });

  it('a label fitting neither side goes past to and reports its overhang beyond hi, for the layout to reserve', () => {
    const label = '1/4"';
    const W = labelWidth(label);
    const hi = 210;
    const lo = 20 * SCALE - EXT_GAP - W + 1; // one unit short of room before from
    const r = packPlaced([line('A', 20, 20.25, label), line('C', 0, 10)], SCALE, { lo, hi });
    expect(r.packed.find((p) => p.line.id === 'A')!.label).toBe('past');
    expect(r.overhang).toBeCloseTo(20.25 * SCALE + EXT_GAP + W - hi, 9);
    // With room before from it would have gone there, with nothing to reserve.
    const ok = packPlaced([line('A', 20, 20.25, label)], SCALE, { lo: lo - 1, hi });
    expect(ok.packed[0]!.label).toBe('before');
    expect(ok.overhang).toBe(0);
  });

  it('a line that would open a row past maxRows is dropped, never drawn (Amended ruling 2)', () => {
    const lines = [line('A', 0, 5), line('B', 1, 6), line('C', 2, 7)];
    const r = packPlaced(lines, SCALE, { maxRows: 2 });
    expect(r.packed.map((p) => [p.line.id, p.row])).toEqual([['A', 0], ['B', 1]]);
    expect(r.dropped.map((l) => l.id)).toEqual(['C']);
  });

  describe('running lines, when a band overflows (fu 623)', () => {
    const heights = (...tos: number[]) => tos.map((t) => line(`h${t}`, 0, t));
    const at = (r: ReturnType<typeof packPlaced>) => Object.fromEntries(r.packed.map((p) => [p.line.id, { row: p.row, label: p.label, span: p.span, ...(p.datum === undefined ? {} : { datum: p.datum }) }]));

    it('not while every line has a row', () => {
      expect(packPlaced(heights(10, 20, 30), SCALE, { maxRows: 3 }).packed.map((p) => p.row)).toEqual([0, 1, 2]);
    });
    it('one datum: one row, each drawn past the one before it, the circle on the first', () => {
      const r = packPlaced(heights(30, 10, 20), SCALE, { maxRows: 2 });
      expect(r.dropped).toEqual([]);
      expect(at(r)).toEqual({ h10: { row: 0, label: 'atTo', span: [0, 10], datum: 0 }, h20: { row: 0, label: 'atTo', span: [10, 20] }, h30: { row: 0, label: 'atTo', span: [20, 30] } });
    });
    it('a shared far end runs back from it', () => {
      const r = packPlaced([line('A', 0, 30), line('B', 10, 30), line('C', 20, 30)], SCALE, { maxRows: 1 });
      expect(at(r)).toEqual({ C: { row: 0, label: 'atFrom', span: [20, 30], datum: 30 }, B: { row: 0, label: 'atFrom', span: [10, 20] }, A: { row: 0, label: 'atFrom', span: [0, 10] } });
    });
    it('an end with no room for its label past the last starts a second running line', () => {
      const need = (labelWidth('a') + DIM_LABEL_PAD) / SCALE;
      const r = packPlaced(heights(10, 10 + need - 0.01, 20, 20 + need - 0.01), SCALE, { maxRows: 2 });
      expect(r.dropped).toEqual([]);
      expect(new Set(r.packed.map((p) => p.row)).size).toBe(2);
      expect(r.packed.filter((p) => p.datum !== undefined)).toHaveLength(2);
      const exact = packPlaced(heights(16, 16 + need + 1e-9, 30), SCALE, { maxRows: 1 });
      expect(exact.dropped).toEqual([]);
    });
    it('one too short for its label keeps its own row and label', () => {
      const r = packPlaced(heights(0.25, 10, 20), SCALE, { maxRows: 2 });
      expect(r.dropped).toEqual([]);
      expect(at(r)['h0.25']).toMatchObject({ label: 'past', span: [0, 0.25] });
      expect(at(r).h10!.row).not.toBe(at(r)['h0.25']!.row);
    });
    it('the datum most share is taken first; a line left over keeps its own row', () => {
      const r = packPlaced([...heights(10, 20, 30), line('B', 10, 30), line('C', 5, 25)], SCALE, { maxRows: 3 });
      expect(r.dropped).toEqual([]);
      expect(at(r)).toMatchObject({ h30: { label: 'atTo' }, B: { label: 'centre', span: [10, 30] }, C: { label: 'centre', span: [5, 25] } });
    });
    it('a line measured from both places goes with the one more share', () => {
      const r = packPlaced([line('A', 0, 30), line('B', 0, 10), line('C', 10, 30), line('D', 20, 30)], SCALE, { maxRows: 2 });
      expect(at(r)).toMatchObject({ A: { label: 'atFrom' }, C: { label: 'atFrom' }, D: { label: 'atFrom', datum: 30 }, B: { label: 'centre' } });
    });
    it('places a hair apart are one place', () => {
      const r = packPlaced([line('A', 0, 10), line('B', 1e-9, 20)], SCALE, { maxRows: 1 });
      expect(r.dropped).toEqual([]);
      expect(packPlaced([line('A', 0, 10), line('B', 1e-3, 20)], SCALE, { maxRows: 1 }).dropped).toHaveLength(1);
    });
    it('many places shared by two: a thousand lines are quick', () => {
      const ls = Array.from({ length: 1000 }, (_, i) => ({ ...line(`l${i}`, Math.floor(i / 2) * 0.01, 50 + ((i * 37) % 1000) * 0.02) }));
      const t = performance.now();
      packPlaced(ls, SCALE, { maxRows: 6 });
      expect(performance.now() - t).toBeLessThan(1500);
    });
    it('one alone on a running line is an ordinary line', () => {
      const r = packPlaced(heights(10, 10.5, 20), SCALE, { maxRows: 2 });
      expect(at(r)['h10.5']).toEqual({ row: expect.any(Number), label: 'centre', span: [0, 10.5] });
    });
    it('kept only when it leaves fewer out: a long running line never takes the row short ones shared', () => {
      const r = packPlaced([line('A', 0, 5), line('B', 0, 50), line('C', 6, 12), line('D', 13, 20)], SCALE, { maxRows: 1 });
      expect(r.packed.map((p) => p.line.id)).toEqual(['A', 'C', 'D']);
      expect(r.dropped.map((l) => l.id)).toEqual(['B']);
    });
    /** Rows alone, worked here: by start, first row that clears (every label below fits its span or sits past it). */
    const plainDropped = (ls: PlacedLine[], maxRows: number) => {
      const ends: number[] = [];
      let n = 0;
      const w = labelWidth('a');
      const u = ls.map((l, i) => ({ s: l.from * SCALE, e: l.to * SCALE + (w + DIM_LABEL_PAD <= (l.to - l.from) * SCALE ? 0 : EXT_GAP + w), t: l.to, i }));
      for (const x of u.sort((p, q) => p.s - q.s || p.t - q.t || p.i - q.i)) {
        const row = ends.findIndex((e) => e + DIM_LABEL_PAD <= x.s);
        if (row >= 0) ends[row] = x.e; else if (ends.length < maxRows) ends.push(x.e); else n++;
      }
      return n;
    };
    it('never leaves out more than rows alone would, and loses none', () => {
      let seed = 7;
      const rnd = (n: number) => (seed = (seed * 1103515245 + 12345) % 2147483648) % n;
      for (let k = 0; k < 300; k++) {
        const ls = Array.from({ length: 3 + rnd(10) }, (_, i) => { const f = rnd(5); return line(`l${i}`, f, f + 1 + rnd(12)); });
        const maxRows = 1 + rnd(4);
        const all = packPlaced(ls, SCALE);
        const rowsAlone = Math.max(...all.packed.map((p) => p.row)) + 1;
        const r = packPlaced(ls, SCALE, { maxRows });
        expect([...r.packed.map((p) => p.line.id), ...r.dropped.map((l) => l.id)].sort()).toEqual(ls.map((l) => l.id).sort());
        const alone = plainDropped(ls, maxRows);
        expect(r.dropped.length).toBeLessThanOrEqual(alone);
        if (rowsAlone <= maxRows) expect(r.packed.some((p) => p.datum !== undefined)).toBe(false);
        for (let row = 0; row < maxRows; row++) {
          const spans = r.packed.filter((p) => p.row === row).map((p) => p.span).sort((p, q) => p[0] - q[0]);
          for (let j = 1; j < spans.length; j++) expect(spans[j]![0]).toBeGreaterThanOrEqual(spans[j - 1]![1]);
        }
      }
    });
  });
});

describe('a line that asks for a row (fu 616)', () => {
  const SCALE = 10;
  const line = (id: string, from: number, to: number, row?: number): PlacedLine => ({ id, from, to, a: [from, 0], b: [to, 0], label: 'a', axis: 'x', ...(row === undefined ? {} : { row }) });
  const rows = (ls: PlacedLine[], maxRows?: number) => Object.fromEntries(packPlaced(ls, SCALE, maxRows === undefined ? {} : { maxRows }).packed.map((p) => [p.line.id, p.row]));

  it('takes it, and the rest go round it', () => {
    const [A, B, C] = [line('A', 0, 30), line('B', 0, 20), line('C', 0, 10)];
    expect(rows([A, B, C])).toEqual({ C: 0, B: 1, A: 2 });
    expect(rows([{ ...A, row: 0 }, B, C])).toEqual({ A: 0, C: 1, B: 2 });
    expect(rows([A, B, { ...C, row: 2 }])).toEqual({ B: 0, A: 1, C: 2 });
    // Two asking for one row: the first along keeps it, the next goes one further out; at the last row, inward.
    expect(rows([{ ...A, row: 0 }, { ...B, row: 0 }, C])).toEqual({ B: 0, A: 1, C: 2 });
    expect(rows([{ ...A, row: 2 }, { ...B, row: 2 }, C])).toEqual({ C: 0, B: 1, A: 2 });
    expect(rows([{ ...A, row: 2 }, { ...B, row: 2 }, C], 3)).toEqual({ C: 0, A: 1, B: 2 });
  });
  it('shares it with one it clears, and a row nobody took closes up', () => {
    expect(rows([line('A', 0, 10, 1), line('B', 12, 20, 1), line('C', 0, 20)])).toEqual({ C: 0, A: 1, B: 1 });
    expect(rows([line('A', 0, 10, 5)])).toEqual({ A: 0 });
    expect(rows([line('A', 0, 10, 4), line('B', 12, 20)])).toEqual({ A: 1, B: 0 });
    // Rows 6 and 4 asked for, by two lines alone: the one that asked to be farther out is, whichever comes first along.
    for (const m of [undefined, 6]) {
      expect(rows([line('A', 0, 20, 5), line('B', 1, 20, 3)], m)).toEqual({ B: 0, A: 1 });
      expect(rows([line('A', 0, 20, 3), line('B', 1, 20, 5)], m)).toEqual({ A: 0, B: 1 });
    }
  });
  it('keeps the label room on both sides of one already placed', () => {
    // B asks for the row and stands at 10.5 to 20; A ends 5 units before it, inside DIM_LABEL_PAD, so it goes out one.
    expect(rows([line('A', 0, 10), line('B', 10.5, 20, 0)])).toEqual({ B: 0, A: 1 });
    expect(rows([line('A', 0, 9.6), line('B', 10.5, 20, 0)])).toEqual({ B: 0, A: 0 });
  });
  it('says how far a label past its end overhangs, for the layout to reserve', () => {
    const [short, room] = [line('A', 20, 20.25, 1), { lo: 190, hi: 205 }];
    const r = packPlaced([short, line('B', 0, 20)], SCALE, room);
    expect(r.packed.find((p) => p.line.id === 'A')).toMatchObject({ label: 'past', row: 1 });
    expect(r.overhang).toBeCloseTo(202.5 + EXT_GAP + labelWidth('a') - 205, 9);
  });
  it('is given up when a line would be left out for it: exactly the packing without it', () => {
    // Two rows hold these four only as A|B over C|D; A asked into C's row and D out of it leaves one without.
    const ls = [line('A', 0, 10), line('B', 11, 30), line('C', 0, 19), line('D', 20, 30)];
    const asked = [{ ...ls[0]!, row: 0 }, ls[1]!, ls[2]!, { ...ls[3]!, row: 0 }];
    const bare = packPlaced(ls, SCALE, { maxRows: 2 });
    const r = packPlaced(asked, SCALE, { maxRows: 2 });
    expect(bare.dropped).toEqual([]);
    expect(r.packed.map((p) => [p.line.id, p.row])).toEqual(bare.packed.map((p) => [p.line.id, p.row]));
  });
  it('over many sheets: with none asking nothing changes; with some, none is lost that was drawn, no two overlap and no row is empty', () => {
    let seed = 11;
    const rnd = (n: number) => (seed = (seed * 1103515245 + 12345) % 2147483648) % n;
    let honoured = 0;
    for (let k = 0; k < 400; k++) {
      const ls = Array.from({ length: 2 + rnd(8) }, (_, i) => { const f = rnd(25); return line(`l${i}`, f, f + 1 + rnd(12)); });
      const maxRows = 1 + rnd(6);
      const hi = 200 + rnd(200);
      const bare = packPlaced(ls, SCALE, { maxRows, hi });
      const some = ls.map((l) => (rnd(2) === 0 ? { ...l, row: rnd(8) } : l));
      const r = packPlaced(some, SCALE, { maxRows, hi });
      expect(r.dropped.length).toBeLessThanOrEqual(bare.dropped.length);
      expect([...r.packed.map((p) => p.line.id), ...r.dropped.map((l) => l.id)].sort()).toEqual(ls.map((l) => l.id).sort());
      const used = new Set(r.packed.map((p) => p.row));
      expect([...used].sort()).toEqual([...used].map((_, i) => i));
      expect(used.size).toBeLessThanOrEqual(maxRows);
      if (r.dropped.length > 0 || r.packed.some((p) => p.datum !== undefined)) continue;
      honoured++;
      const reach = (p: (typeof r.packed)[number]) => [p.line.from * SCALE - (p.label === 'before' ? EXT_GAP + labelWidth('a') : 0), p.line.to * SCALE + (p.label === 'past' ? EXT_GAP + labelWidth('a') : 0)] as const;
      for (const row of used) {
        const u = r.packed.filter((p) => p.row === row).map(reach).sort((p, q) => p[0] - q[0]);
        for (let j = 1; j < u.length; j++) expect(u[j]![0]).toBeGreaterThanOrEqual(u[j - 1]![1] + DIM_LABEL_PAD - 1e-9);
      }
      expect(r.overhang).toBeCloseTo(Math.max(0, ...r.packed.filter((p) => p.label === 'past').map((p) => reach(p)[1] - hi)), 9);
    }
    expect(honoured).toBeGreaterThan(150);
  });
});

describe('noRoomNote (Amended ruling 2)', () => {
  const l = (label: string, axis: PlacedLine['axis']): PlacedLine => ({ id: label, from: 0, to: 1, a: [0, 0], b: [1, 0], label, axis });
  it('names each dropped dimension by axis and its own label', () => {
    expect(noRoomNote('Front', [])).toBeNull();
    expect(noRoomNote('Side', [l('3', 'z')])).toBe('Side: 1 placed dimension not drawn — no room (Z 3)');
    expect(noRoomNote('Front', [l('24', 'x'), l('30', 'y')]))
      .toBe('Front: 2 placed dimensions not drawn — no room (X 24, Y 30)');
  });
});
