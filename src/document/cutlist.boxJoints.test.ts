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

  it('decision 1 (a): a D front and an unpartnered twin share ONE row, which prints today\'s line', () => {
    const all = flatDocument(D()).boards;
    const f = all.find((b) => b.id === 'f')!;
    const twin: Board = { ...f, id: 'f2', position: [f.position[0] + 100, f.position[1], f.position[2]] };
    const doc = { ...D(), boards: [...all, twin] };
    const rows = rowsOf(doc).filter((r) => hasId('f')(r));
    expect(rows).toHaveLength(1);
    expect(rows[0]!.qty).toBe(2);
    const lines = boxLines(rows[0]!);
    expect(lines.length).toBeGreaterThan(0);
    for (const l of lines) { expect(l).toContain('8 fingers'); expect(l).not.toContain('plain wood beyond'); }
    expect(notes(rows[0]!).every((t) => !t.includes('plain wood beyond'))).toBe(true);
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
