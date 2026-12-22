import { describe, expect, it } from 'vitest';
import { buildCutList, createBoard, createDocument, flatDocument, migrateDocument, CURRENT_VERSION } from './document';
import { defaultCounterboredScrew, defaultCountersunkScrew, holeRowValues } from './holes';
import { holeLine } from './holeText';
import { plugsOf } from './plugs';
import { buildPurchase, defaultShop } from './purchase';
import { IMPERIAL } from '../units/length';
import type { Board, HoleRow, SloydDocument } from './types';

// fu 573, plugs spec. A 30 × 12 × 3/4 side, screws from the top under a 3/8" × 3/8" counterbore.
const ROW: HoleRow = { id: 'r1', face: 'thickness', from: 'max', diameter: 3 / 16, depth: 'through', along: 'length', alongFrom: 'min', station: 2, count: 6, pitch: 4, acrossFrom: 'min', inset: 1, head: 'counterbore', headDiameter: 3 / 8, headDepth: 3 / 8 };
const PLUGGED: HoleRow = { ...ROW, plug: true };
const side = (holes: HoleRow[], over: Partial<Board> = {}) => createBoard({ id: 's', name: 'Side', length: 30, width: 12, thickness: 0.75, holes, ...over });
const doc = (boards: Board[]): SloydDocument => ({ ...createDocument('Plugs'), boards });
const raw = (row: object, version = CURRENT_VERSION) => ({ ...doc([side([])]), version, boards: [{ ...side([]), holes: [row] }] });
const loaded = (row: object) => (migrateDocument(raw(row)).boards[0] as Board).holes;

describe('schema 64: the stored plug (spec §2)', () => {
  it('this build writes 66', () => expect(CURRENT_VERSION).toBe(89));
  it('a plug on a counterbore is kept', () => expect(loaded(PLUGGED)[0]!.plug).toBe(true));
  it('a stray plug (countersink, headless) is dropped, the row kept', () => {
    const cs = { ...ROW, head: 'countersink', headDepth: undefined, headAngle: 82, plug: true };
    expect(loaded(cs)).toHaveLength(1);
    expect('plug' in loaded(cs)[0]!).toBe(false);
    const bare = { ...ROW, head: undefined, headDiameter: undefined, headDepth: undefined, plug: true };
    expect(loaded(bare)).toHaveLength(1);
    expect('plug' in loaded(bare)[0]!).toBe(false);
  });
  it('a malformed plug drops the row', () => {
    expect(loaded({ ...ROW, plug: 1 })).toHaveLength(0);
    expect(loaded({ ...ROW, plug: false })).toHaveLength(0);
  });
  it('a v63 file loads unchanged (no plug key appears)', () => {
    const h = (migrateDocument(raw(ROW, 63)).boards[0] as Board).holes[0]!;
    expect('plug' in h).toBe(false);
  });
  it('a v65 file is refused', () => expect(() => migrateDocument(raw(PLUGGED, 90))).toThrow(/newer version/));
  it('a plugged row is not the same row as an unplugged one', () => expect(holeRowValues(PLUGGED)).not.toEqual(holeRowValues(ROW)));
});

describe('the preset (decision A)', () => {
  it('Counterbored screw is plugged; Countersunk screw is not', () => {
    expect(defaultCounterboredScrew(side([]), false).plug).toBe(true);
    expect(defaultCounterboredScrew(side([]), true).plug).toBe(true);
    expect('plug' in defaultCountersunkScrew(side([]), false)).toBe(false);
  });
});

describe('plugsOf (spec §3)', () => {
  it('one per hole of a plugged row: the counterbore\'s diameter, its depth + 1/8 rounded up to the grid, the part\'s wood', () => {
    const ps = plugsOf(flatDocument(doc([side([PLUGGED, { ...ROW, id: 'r2' }], { material: 'walnut' })])));
    expect(ps).toHaveLength(6);
    for (const p of ps) expect(p).toEqual({ diameter: 3 / 8, length: 0.5, material: 'walnut' });
  });
  it('rounds UP to the grid, never short', () => {
    const p = plugsOf(flatDocument(doc([side([{ ...PLUGGED, headDepth: 0.4 }])])))[0]!;
    expect(p.length).toBeGreaterThanOrEqual(0.4 + 1 / 8);
    expect(p.length).toBe(9 / 16);
  });
  it('a stray plug never stored (on a countersink, in memory) makes none', () => {
    const cs = { ...PLUGGED, head: 'countersink' as const, headDepth: undefined, headAngle: 82 as const };
    expect(plugsOf(flatDocument(doc([side([cs])])))).toEqual([]);
  });
  it('none without a plug; hidden and copied parts count', () => {
    expect(plugsOf(flatDocument(doc([side([ROW])])))).toEqual([]);
    expect(plugsOf(flatDocument(doc([side([PLUGGED]), side([PLUGGED], { id: 't', name: 'Other' })])))).toHaveLength(12);
  });
});

describe('the cut list (spec §4)', () => {
  it('a Plugs block after the part rows, collapsed by blank and wood; absent with no plug', () => {
    const list = buildCutList(flatDocument(doc([side([PLUGGED, { ...PLUGGED, id: 'r2', count: 2 }], { material: 'walnut' })])));
    const parts = list.groups.flatMap((g) => g.rows).length;
    expect(list.plugs!.rows).toHaveLength(1);
    const r = list.plugs!.rows[0]!;
    expect(r.number).toBe(parts + 1);
    expect(r.qty).toBe(8);
    expect(r.line).toBe('8 × 3/8" dia × 1/2" long, Walnut, cut with a 3/8" plug cutter; glue in with the grain matched, trim flush');
    expect('plugs' in buildCutList(flatDocument(doc([side([ROW])])))).toBe(false);
  });
  it('two sizes are two rows, the larger first', () => {
    const list = buildCutList(flatDocument(doc([side([PLUGGED, { ...PLUGGED, id: 'r2', headDiameter: 1 / 2, headDepth: 1 / 4 }])])));
    expect(list.plugs!.rows.map((r) => r.diameter)).toEqual([1 / 2, 3 / 8]);
  });
  it('not packed in Buying (decision C): the plan is the same plugged or not', () => {
    const d = (rows: HoleRow[]) => flatDocument(doc([side(rows)]));
    const buy = (rows: HoleRow[]) => JSON.stringify(buildPurchase(d(rows), buildCutList(d(rows)), defaultShop()));
    expect(buy([PLUGGED])).toBe(buy([ROW]));
  });
});

describe('the bench line (spec §5)', () => {
  it('a plugged counterbore says so', () => {
    expect(holeLine(side([PLUGGED]), PLUGGED, IMPERIAL)).toMatch(/3\/8" counterbore × 3\/8" deep, plugged/);
    expect(holeLine(side([ROW]), ROW, IMPERIAL)).not.toMatch(/plugged/);
  });
});
