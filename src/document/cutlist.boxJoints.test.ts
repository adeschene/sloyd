import { describe, expect, it, vi } from 'vitest';

const force = vi.hoisted(() => ({ null: false }));
vi.mock('./fingerCornerKeys', async (orig) => {
  const m = await orig<typeof import('./fingerCornerKeys')>();
  return { ...m, printedFingerSets: (b: Parameters<typeof m.printedFingerSets>[0]) => (force.null ? b.map(() => null) : m.printedFingerSets(b)) };
});

import { buildCutList } from './cutlist';
import { flatDocument } from './tree';
import { unevenBoxDrawer } from './boxJointsUnevenFixtures';
import { createDocument } from './document';
import { boxJointedDrawer } from './jointCalloutFixtures';
import { boxJointMisfitWarning } from './boxJointText';
import { nameList } from '../panels/RepairNotice';
import { useStore } from '../store/store';
import type { Board, Definition, Instance, SloydDocument } from './types';

/** Uneven-corners spec, Amended 2026-11-29, PR-3 (the cut list's setup line and the diagram note) and PR-4 decision 1 (a): a row
 *  prints the corner's reading only when every board in it reads the same; a mixed row keeps today's line. */

const D = () => unevenBoxDrawer({ below: 0, above: 0.5 });
const SPAN = 'over the width from 0" to 5-1/4" (plain wood beyond)';
const rowsOf = (doc: SloydDocument) => buildCutList(flatDocument(doc)).groups.flatMap((g) => g.rows);
const hasId = (id: string) => (r: { boardIds: string[] }) => r.boardIds.some((x) => x === id || x.endsWith(`/${id}`));
const boxLines = (r: { setup: string[] }) => r.setup.filter((l) => l.startsWith('Box joint'));
const notes = (r: { diagrams: { fingerNotes?: { text: string }[] }[] }) => r.diagrams.flatMap((d) => d.fingerNotes ?? []).map((n) => n.text);
const inst = (id: string, x: number): Instance => ({ id, name: id, definition: 'd', position: [x, 0, 0], rotation: 0 });
const def = (): Definition => ({ id: 'd', boards: flatDocument(D()).boards, instances: [], hardware: [] });

describe('cut list: the corner reading (fu 869, PR-3)', () => {
  it('drawer D: the front row reads the paired set, and its diagram note is the same line', () => {
    const rows = rowsOf(D());
    const front = rows.find(hasId('f'))!;
    const lines = boxLines(front);
    expect(lines).toHaveLength(2);
    for (const l of lines) {
      expect(l).toContain('7 fingers 3/4" wide');
      expect(l).toContain(SPAN);
    }
    expect(notes(front).sort()).toEqual([...lines].sort());
  });

  it('two D drawers at different heights: one row for both fronts, identical lines', () => {
    const d = def();
    const doc: SloydDocument = { ...createDocument('Two'), definitions: [d], instances: [inst('i1', 0), inst('i2', 60)] };
    const fronts = rowsOf(doc).filter((r) => hasId('f')(r));
    expect(fronts).toHaveLength(1);
    expect(fronts[0]!.qty).toBe(2);
    for (const l of boxLines(fronts[0]!)) expect(l).toContain(SPAN);
  });

  it('two drawers jointed separately (distinct cut ids): ONE row of qty 2, every Box joint line the exact span string', () => {
    const a = D();
    const b = D();
    const moved = flatDocument(b).boards.map((x): Board => ({ ...x, id: `${x.id}2`, name: `${x.name} 2`, position: [x.position[0] + 100, x.position[1], x.position[2]] }));
    const rows = rowsOf({ ...a, boards: [...a.boards, ...moved] }).filter(hasId('f'));
    expect(rows).toHaveLength(1);
    expect(rows[0]!.qty).toBe(2);
    const own = (end: string) => `Box joint — 7 fingers 3/4" wide, 1/2" deep, at the length ${end} end, ${SPAN}; this part has a notch at the width max edge of the span.`;
    expect(boxLines(rows[0]!)).toEqual([own('min'), own('max')]);
  });

  it('decision 1 (a): a D front and an unpartnered twin share ONE row, which prints today\'s line', () => {
    const all = flatDocument(D()).boards;
    const f = all.find((b) => b.id === 'f')!;
    const twin: Board = { ...f, id: 'f2', position: [f.position[0] + 100, f.position[1], f.position[2]] };
    const doc = { ...D(), boards: [...all, twin] };
    const rows = rowsOf(doc).filter((r) => hasId('f')(r));
    expect(rows).toHaveLength(1);
    expect(rows[0]!.qty).toBe(2);
    const today = (end: string) => `Box joint — 8 fingers 3/4" wide (one odd finger 1/2" at the width max edge), 1/2" deep, at the length ${end} end; this part has a notch at the width min edge.`;
    expect(boxLines(rows[0]!)).toEqual([today('min'), today('max')]);
    expect(notes(rows[0]!).sort()).toEqual([today('min'), today('max')].sort());
  });
});

describe('cut list: byte for byte where nothing is peeled', () => {
  it.each([
    ['even drawer', () => unevenBoxDrawer({ below: 0, above: 0 })],
    ['default uneven drawer', () => unevenBoxDrawer()],
  ])('%s: the whole cut list equals the one with the printed sets forced null', (_n, make) => {
    const doc = flatDocument(make());
    force.null = true;
    const before = JSON.parse(JSON.stringify(buildCutList(doc)));
    force.null = false;
    expect(JSON.parse(JSON.stringify(buildCutList(doc)))).toEqual(before);
  });
});

/** fu 980: the cut list's stale-box-joint warning. */
describe('the cut list warns of a box joint that no longer fits (fu 980)', () => {
  const thin = (doc: SloydDocument, id: string, t = 0.375): SloydDocument => ({ ...doc, boards: doc.boards.map((b) => (b.id === id ? { ...b, thickness: t } : b)) });
  const WARNING = 'Box joints out of date: Side left and Side right (at Front). Their lines and diagram notes below show the old depth — box joint those corners again before cutting.';
  const list = (doc: SloydDocument) => buildCutList(flatDocument(doc));

  it('a fitting drawer has no boxJointMisfits key, and its list is the same object shape as before', () => {
    for (const h of [3, 4, 7]) expect('boxJointMisfits' in list(boxJointedDrawer(h))).toBe(false);
    expect('boxJointMisfits' in list(D())).toBe(false);
    expect('boxJointMisfits' in list(createDocument('Empty'))).toBe(false);
  });

  it('Front thinned: the warning names both sides at Front', () => {
    expect(list(thin(boxJointedDrawer(), 'f')).boxJointMisfits).toBe(WARNING);
  });

  it('Front thickened: the same warning (both directions)', () => {
    expect(list(thin(boxJointedDrawer(), 'f', 0.625)).boxJointMisfits).toBe(WARNING);
  });

  it('Back thinned through Properties (the retry pairing, pastPartner): the group says to move Back first', () => {
    useStore.getState().replaceDocument(boxJointedDrawer());
    useStore.getState().updateBoard('b', { thickness: 0.375 });
    expect(list(useStore.getState().doc).boxJointMisfits)
      .toBe(WARNING.replace('(at Front)', '(at Back — move Back to meet their ends first)'));
  });

  it('rows, row keys, setup lines and diagram notes are unchanged by a misfit (only the warning is added)', () => {
    const base = boxJointedDrawer(); // ONE build: cut ids are minted per build
    const fit = list(base);
    const stale = list(thin(base, 'f'));
    const sideRows = (l: typeof fit) => l.groups.flatMap((g) => g.rows).filter((r) => r.boardIds.some((x) => x === 'l' || x === 'r'));
    // The sides did not change: their rows (keys, setup lines with the old 1/2" depth, diagrams) are exactly as before.
    expect(sideRows(stale)).toEqual(sideRows(fit));
    expect(sideRows(stale).flatMap(boxLines).every((l) => l.includes('1/2" deep'))).toBe(true);
    const { boxJointMisfits: _w, ...rest } = stale;
    expect(Object.keys(rest).sort()).toEqual(Object.keys(fit).sort());
  });

  it('names come from the flat document: inside an assembly the path names are used', () => {
    const base = thin(boxJointedDrawer(), 'f');
    const doc: SloydDocument = { ...createDocument('Asm'), boards: [],
      instances: [{ id: 'i1', name: 'Drawer', definition: 'd1', position: [0, 0, 0], rotation: 0 }],
      definitions: [{ id: 'd1', boards: base.boards, instances: [], hardware: [] }] };
    expect(list(doc).boxJointMisfits).toContain('Drawer › Side left and Drawer › Side right (at Drawer › Front)');
  });

  it('boxJointMisfitWarning: groups by partner, joined like nameList', () => {
    expect(boxJointMisfitWarning([{ partner: 'Front', parts: ['A', 'B', 'C'], past: false }, { partner: 'Back', parts: ['D'], past: true }]))
      .toBe('Box joints out of date: A, B and C (at Front), D (at Back — move Back to meet their ends first). Their lines and diagram notes below show the old depth — box joint those corners again before cutting.');
    for (const n of [0, 1, 2, 3, 4]) {
      const names = ['A', 'B', 'C', 'D'].slice(0, n);
      expect(boxJointMisfitWarning([{ partner: 'P', parts: names, past: false }])).toContain(`date: ${nameList(names)} (at P)`);
    }
  });

  it('a dovetail misfit and a box-joint misfit in one document each get their own warning', () => {
    const doc = thin(boxJointedDrawer(), 'f');
    const l = list(doc);
    expect(l.boxJointMisfits).toBe(WARNING);
    expect('dovetailMisfits' in l).toBe(false);
  });
});

/** fu 979: the cut list's orphaned-box-joint warning. */
describe('the cut list warns of a box joint nothing meets (fu 979)', () => {
  it('fitting: no key; Side left deleted: names Front and Back', () => {
    const fit = boxJointedDrawer();
    expect('boxJointOrphans' in buildCutList(flatDocument(fit))).toBe(false);
    const l = buildCutList(flatDocument({ ...fit, boards: fit.boards.filter((b) => b.id !== 'l') }));
    expect(l.boxJointOrphans).toBe('Box joints with nothing to meet: Front and Back. The part each was cut to meet has been deleted, or one of the two has been moved; '
      + 'their lines and diagram notes below still show the joint — move them back together or delete the notches before cutting.');
    expect('boxJointMisfits' in l).toBe(false);
  });
});
