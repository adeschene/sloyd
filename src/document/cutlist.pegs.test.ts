import { describe, expect, it } from 'vitest';
import { buildCutList, createBoard, flatDocument } from './document';
import type { Board, SloydDocument } from './types';
import { ceilToGrid } from './splines';
import { drawbore, mortiseJoints } from './mortiseJoints';
import { drawborePlan, type DrawboreSpec } from './drawborePlan';
import { mortisesOf } from './mortises';
import { rectTenonsOf } from './rectTenons';
import { worldParts } from './tree';
import { applyApronPlan, linkedTableDocument, pairNamed } from './apronTenonsFixture';
import { placedTwiceTableDocument } from './apronLooseFixture';
import { apronPlan, defaultTenon, defaultTenonLength, defaultTenonOffset, defaultTop } from './aprons';
import { doorFrame } from './looseTenonFixtures';
import { isPegPiece, isWedgePiece } from './cutlist';

// Drawbore pegs as cut-list pieces (fu 1057, Task 1): the Pegs block, a row per exact blank, each peg a piece.

const METRIC = { display: 'metric-mm', precision: 16 } as const;
const SPEC: DrawboreSpec = { diameter: 1 / 4, at: 5 / 16, draw: 1 / 16, from: 'min', offset: 0 };

const addApron = (d: SloydDocument, a: string, b: string, ids = pairNamed(d, a, b)) => {
  const base = { joint: 'tenons' as const, top: defaultTop(d, ids), width: 3, thickness: 0.75, tenon: defaultTenon(0.75, d.units) };
  const offset = defaultTenonOffset(d, ids, base);
  const p = apronPlan(d, ids, { ...base, offset, tenonLength: defaultTenonLength(d, ids, { ...base, offset }) });
  if (typeof p === 'string') throw new Error(p);
  return applyApronPlan(d, p);
};
const frontTable = () => addApron(linkedTableDocument(false), 'Front left', 'Front right');
const pinFirst = (d: SloydDocument, spec: DrawboreSpec): SloydDocument => {
  const j = mortiseJoints(flatDocument(d))[0]!;
  const out = drawborePlan(d, flatDocument(d).boards[j.tenonPart]!.id, j.tenon, spec);
  if (out === null || typeof out === 'string') throw new Error(String(out));
  return out;
};
const pinned = (spec: DrawboreSpec = SPEC) => pinFirst(frontTable(), spec);
const listOf = (d: SloydDocument) => buildCutList(flatDocument(d));
/** `d` with `f` applied to the stored board named `name`. */
const edit = (d: SloydDocument, name: string, f: (b: Board) => Board): SloydDocument => ({ ...d, boards: d.boards.map((b) => (b.name === name ? f(b as Board) as unknown as typeof b : b)) });
/** The pinned doc's joint 0 halves. */
const halves = (d: SloydDocument) => {
  const f = flatDocument(d), j = mortiseJoints(f)[0]!;
  const a = f.boards[j.tenonPart]!, b = f.boards[j.mortisePart]!;
  return { a, b, t: rectTenonsOf(a).find((x) => x.id === j.tenon)!, m: mortisesOf(b).find((x) => x.id === j.mortise)! };
};

describe('the Pegs block (fu 1057)', () => {
  it('one drawbored joint: one row, qty 1, the line', () => {
    const rows = listOf(pinned()).pegs!.rows;
    expect(rows).toHaveLength(1);
    expect(rows[0]).toMatchObject({ qty: 1, length: 2.5, section: 0.3125, diameter: 0.25, material: 'pine' });
    expect(rows[0]!.line).toBe('1 × 2-1/2" × 5/16" × 5/16", Pine, drive through a 1/4" dowel plate, point one end');
  });

  it('the peg is the MORTISED part\'s wood (Front left oak, the apron pine)', () => {
    const d = edit(frontTable(), 'Front left', (b) => ({ ...b, material: 'oak' }));
    const row = listOf(pinFirst(d, SPEC)).pegs!.rows[0]!;
    expect(row.material).toBe('oak');
    expect(row.line).toContain('Oak');
    expect(row.line).not.toContain('Pine');
  });

  it('a pair gives two pegs; a staggered pair: two pegs, one row; a stopped pin: ceilToGrid(1.3125 + 1)', () => {
    const pair = listOf(pinFirst(frontTable(), { ...SPEC, spacing: 1 })).pegs!;
    expect(pair.rows.map((r) => r.qty)).toEqual([2]);
    expect(pair.pieces).toHaveLength(2);
    const stag = listOf(pinFirst(frontTable(), { ...SPEC, spacing: 1, stagger: 1 / 8, at: 3 / 8 })).pegs!;
    expect(stag.rows.map((r) => r.qty)).toEqual([2]);
    const stop = listOf(pinFirst(frontTable(), { ...SPEC, depth: 1.3125 })).pegs!.rows[0]!;
    expect(stop.length).toBe(ceilToGrid(2.3125, frontTable().units));
    expect(stop.length).toBe(2 + 5 / 16);
  });

  it('never short: length >= depth + 1, section >= 5/16 and square, imperial and metric', () => {
    for (const [units, depth] of [[undefined, 1.5], [METRIC, 1.5]] as const) {
      const base = frontTable();
      const d = pinFirst(units ? { ...base, units } : base, SPEC);
      const peg = listOf(d).pegs!;
      expect(peg.rows[0]!.length).toBe(ceilToGrid(depth + 1, d.units));
      expect(peg.rows[0]!.length).toBeGreaterThanOrEqual(depth + 1);
      for (const p of peg.pieces) {
        expect(p.length).toBeGreaterThanOrEqual(depth + 1);
        expect(p.width).toBeGreaterThanOrEqual(0.3125);
        expect(p.thickness).toBe(p.width);
      }
      if (units) expect(peg.rows[0]!.line).toMatch(/ mm/);
      // Independent literal: one through pin, bore 1.5" => blank >= 1.5 + 1 = 2.5" = 63.5 mm; the metric grid is 1 mm, so the
      // smallest whole-mm length >= 63.5 is 64 mm (= 2.5197" >= 2.5). Pinned by hand, not by ceilToGrid.
      if (units) {
        expect(peg.rows[0]!.line).toMatch(/^1 × 64 mm × /);
        expect(peg.rows[0]!.length).toBeGreaterThanOrEqual(2.5);
      }
    }
  });

  it('the pieces: one Board per peg, grain along the length, ids `#peg:N.i` unique, the row\'s pieceIds', () => {
    const peg = listOf(pinFirst(frontTable(), { ...SPEC, spacing: 1 })).pegs!;
    const n = peg.rows[0]!.number;
    expect(peg.pieces.map((p) => p.id)).toEqual([`#peg:${n}.1`, `#peg:${n}.2`]);
    expect(peg.rows[0]!.pieceIds).toEqual(peg.pieces.map((p) => p.id));
    expect(new Set(peg.pieces.map((p) => p.id)).size).toBe(2);
    for (const p of peg.pieces) { expect(p.grain).toBe('length'); expect(isPegPiece(p.id)).toBe(true); }
    expect(isPegPiece('#wedge:1.1')).toBe(false);
    expect(isWedgePiece('#peg:1.1')).toBe(false);
  });

  it('a Definition placed twice: one row, qty 2', () => {
    const ids = (d: SloydDocument, n: string) => worldParts(d).find((b) => b.name === n && b.id.startsWith('i1/'))!.id;
    const d0 = placedTwiceTableDocument();
    const d = pinFirst(addApron(d0, '', '', [ids(d0, 'Front left'), ids(d0, 'Front right')]), SPEC);
    expect(mortiseJoints(flatDocument(d)).length).toBeGreaterThanOrEqual(2);
    const rows = listOf(d).pegs!.rows;
    expect(rows).toHaveLength(1);
    expect(rows[0]!.qty).toBe(2);
  });

  it('numbered after the parts (last part row + 1), and after the Wedges block when there is one', () => {
    const d = pinned();
    const plain = listOf(d);
    const lastPart = Math.max(...plain.groups.flatMap((g) => g.rows.map((r) => r.number)));
    expect(plain.pegs!.rows[0]!.number).toBe(lastPart + 1);
    const f = flatDocument(d);
    const wedged = createBoard({
      id: 'wedger', material: 'oak', length: 20, width: 5, thickness: 1, position: [200, 0, 0],
      rectTenons: [{ id: 'w', end: 'max', length: 2, width: 3, widthFrom: 'min', widthInset: 1, thickness: 0.5, thicknessFrom: 'min', thicknessInset: 0.25, wedges: 2, wedgeDepth: 1.5, wedgeKerf: 1 / 16 }],
    });
    const list = buildCutList({ ...f, boards: [...f.boards, wedged] });
    const lastWedge = Math.max(...list.wedges!.rows.map((r) => r.number));
    expect(lastWedge).toBeGreaterThan(lastPart);
    expect(list.pegs!.rows[0]!.number).toBe(lastWedge + 1);
    expect(list.pegs!.pieces[0]!.id).toBe(`#peg:${lastWedge + 1}.1`);
  });

  it('rows sort by material label, then length descending (oak 2-5/16" before pine 2-1/2")', () => {
    // Front left oak pinned stopped (2-5/16"), Front right pine pinned through (2-1/2"): the label, not the length, decides first.
    const pinNth = (d: SloydDocument, k: number, spec: DrawboreSpec) => {
      const f = flatDocument(d), j = mortiseJoints(f)[k]!;
      const out = drawborePlan(d, f.boards[j.tenonPart]!.id, j.tenon, spec);
      if (out === null || typeof out === 'string') throw new Error(String(out));
      return out;
    };
    const base = edit(frontTable(), 'Front left', (b) => ({ ...b, material: 'oak' }));
    const two = pinNth(pinNth(base, 0, { ...SPEC, depth: 1.3125 }), 1, SPEC);
    const rows = listOf(two).pegs!.rows;
    expect(rows.map((r) => [r.material, r.length])).toEqual([['oak', 2 + 5 / 16], ['pine', 2.5]]);
    expect(rows.map((r) => r.number)).toEqual([rows[0]!.number, rows[0]!.number + 1]);
    // Same material, two lengths: longest first.
    const pine = pinNth(pinNth(frontTable(), 0, { ...SPEC, depth: 1.3125 }), 1, SPEC);
    expect(listOf(pine).pegs!.rows.map((r) => r.length)).toEqual([2.5, 2 + 5 / 16]);
  });

  it('numbered after the Loose tenons block (one series)', () => {
    const frame = doorFrame();
    const f = flatDocument(pinned());
    const list = buildCutList({ ...frame, boards: [...frame.boards, ...f.boards.map((b) => ({ ...b, position: [b.position[0] + 300, b.position[1], b.position[2]] as typeof b.position }))] });
    expect(list.looseTenons!.rows.length).toBeGreaterThan(0);
    const lastLoose = Math.max(...list.looseTenons!.rows.map((r) => r.number));
    expect(list.pegs!.rows[0]!.number).toBe(lastLoose + 1);
  });

  it('a half joint (tenon unpinned) and a misaligned one give no pegs, no key', () => {
    const d = pinned();
    const stripped = edit(d, halves(d).a.name, (b) => ({
      ...b, rectTenons: (b.rectTenons ?? []).map((t) => { const { pinDiameter: _a, pinAt: _b, pinOffset: _c, pinSpacing: _d, pinStagger: _e, ...rest } = t; return rest; }),
    }));
    const h = halves(stripped);
    expect(drawbore(h.a, h.t, h.b, h.m)).toEqual({ state: 'half' });
    expect('pegs' in listOf(stripped)).toBe(false);
    const mis = edit(d, halves(d).a.name, (b) => ({ ...b, rectTenons: (b.rectTenons ?? []).map((t) => ({ ...t, pinDiameter: 5 / 16 })) }));
    const k = halves(mis);
    expect(drawbore(k.a, k.t, k.b, k.m)).toEqual({ state: 'misaligned' });
    expect('pegs' in listOf(mis)).toBe(false);
  });

  it('no pins: no `pegs` key', () => {
    const list = listOf(frontTable());
    expect(list).not.toHaveProperty('pegs');
    expect('pegs' in listOf({ ...frontTable(), boards: [] })).toBe(false);
  });

  it('weight unchanged: pins never enter bodies (inv 50)', () => {
    expect(Math.abs(listOf(pinned()).pounds - listOf(frontTable()).pounds)).toBeLessThan(1e-12);
  });
});
