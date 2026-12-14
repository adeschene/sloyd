import { describe, expect, it } from 'vitest';
import { buildCutList, flatDocument, migrateDocument } from './document';
import type { Board, Shape, SloydDocument, StoredBoard } from './types';
import { SHARED_KEYS } from './links';
import { mortiseJoints } from './mortiseJoints';
import { drawborePlan, type DrawboreSpec } from './drawborePlan';
import { mortisesOf } from './mortises';
import { rectTenonsOf } from './rectTenons';
import { worldParts } from './tree';
import { applyApronPlan, linkedTableDocument, pairNamed } from './apronTenonsFixture';
import { apronPlan, defaultTenon, defaultTenonLength, defaultTenonOffset, defaultTop } from './aprons';
import { PEG_WOOD_NOT_SOLID } from './rectTenonText';
import { pegsOf } from './pegs';

// A picked peg wood (fu 1067, Task 2): setDrawbore writes it on the MORTISE, pegsOf reads it.

const SPEC: DrawboreSpec = { diameter: 1 / 4, at: 5 / 16, draw: 1 / 16, from: 'min', offset: 0 };

const addApron = (d: SloydDocument, a: string, b: string) => {
  const ids = pairNamed(d, a, b);
  const base = { joint: 'tenons' as const, top: defaultTop(d, ids), width: 3, thickness: 0.75, tenon: defaultTenon(0.75, d.units) };
  const offset = defaultTenonOffset(d, ids, base);
  const p = apronPlan(d, ids, { ...base, offset, tenonLength: defaultTenonLength(d, ids, { ...base, offset }) });
  if (typeof p === 'string') throw new Error(p);
  return applyApronPlan(d, p);
};
const frontTable = (linked = false) => addApron(linkedTableDocument(linked), 'Front left', 'Front right');
/** Front and back aprons on LINKED legs: the legs' ONE Shape mortise serves both aprons, so a pin on one joint is a closure of two. */
/** Front and back aprons made ONE Shape (the back a mirrored user turned 180°), the legs unlinked: a SHARED TENON, so one pin's
 *  closure spans TWO distinct stored mortises (Front left's and Back left's). As store.drawbore.test.ts' `linkedAprons`. */
const sharedTenonTable = (): SloydDocument => {
  let d = addApron(addApron(linkedTableDocument(false), 'Front left', 'Front right'), 'Back left', 'Back right');
  const front = d.boards.find((b) => b.name === 'Apron') as Board;
  const back = d.boards.find((b) => b.name === 'Apron (1)') as Board;
  const shape = { id: 'S', ...Object.fromEntries([...SHARED_KEYS].filter((k) => k in front).map((k) => [k, (front as unknown as Record<string, unknown>)[k]])) };
  const user = (b: Board, over: object) => ({ id: b.id, name: b.name, position: b.position, rotation: b.rotation, shape: 'S', ...over }) as unknown as StoredBoard;
  d = migrateDocument({ ...d, shapes: [shape as unknown as Shape],
    boards: d.boards.map((b) => (b === front ? user(front, {}) : b === back ? user(back, { rotation: 180, mirrored: true }) : b)) });
  return d;
};
const bothTable = () => addApron(frontTable(true), 'Back left', 'Back right');
const pinJoint = (d: SloydDocument, k: number, spec: DrawboreSpec | null) => {
  const f = flatDocument(d), j = mortiseJoints(f)[k]!;
  return drawborePlan(d, f.boards[j.tenonPart]!.id, j.tenon, spec);
};
const pinFirst = (d: SloydDocument, spec: DrawboreSpec, k = 0): SloydDocument => {
  const out = pinJoint(d, k, spec);
  if (out === null || typeof out === 'string') throw new Error(String(out));
  return out;
};
const allMortises = (d: SloydDocument) => worldParts(d).flatMap((b) => mortisesOf(b));
const allTenons = (d: SloydDocument) => worldParts(d).flatMap((b) => rectTenonsOf(b));

describe('a picked peg wood (fu 1067)', () => {
  it('a pick writes pegMaterial onto the mortise, never the tenon', () => {
    const d = pinFirst(frontTable(), { ...SPEC, pegMaterial: 'walnut' });
    const pinned = allMortises(d).filter((m) => m.pinDiameter !== undefined);
    expect(pinned.length).toBeGreaterThan(0);
    for (const m of pinned) expect(m.pegMaterial).toBe('walnut');
    for (const t of allTenons(d)) expect('pegMaterial' in t).toBe(false);
  });

  it('a pick reaches every member mortise of the closure (distinct stored mortises, a shared tenon)', () => {
    const d = pinFirst(sharedTenonTable(), { ...SPEC, pegMaterial: 'walnut' });
    const stored = d.boards.filter((b) => b.name.startsWith('Front left') || b.name.startsWith('Back left')) as Board[];
    const pinned = stored.flatMap((b) => mortisesOf(b)).filter((m) => m.pinDiameter !== undefined);
    // Front left's and Back left's mortises: two DISTINCT stored mortises, both on the pin's closure.
    expect(pinned).toHaveLength(2);
    expect(new Set(pinned.map((m) => m.id)).size).toBe(2);
    expect(pinned.map((m) => m.pegMaterial)).toEqual(['walnut', 'walnut']);
    expect(pegsOf(flatDocument(d)).map((p) => p.material)).toEqual(['walnut', 'walnut']);
  });

  it('a re-pin without pegMaterial removes it; a clear (null) removes it', () => {
    const d = pinFirst(frontTable(), { ...SPEC, pegMaterial: 'walnut' });
    const re = pinFirst(d, SPEC);
    expect(allMortises(re).some((m) => m.pegMaterial !== undefined)).toBe(false);
    expect(allMortises(re).some((m) => m.pinDiameter !== undefined)).toBe(true);
    const cleared = pinJoint(d, 0, null) as SloydDocument;
    expect(allMortises(cleared).some((m) => m.pegMaterial !== undefined || m.pinDiameter !== undefined)).toBe(false);
  });

  it('a sheet or unknown id is refused with PEG_WOOD_NOT_SOLID, the document untouched', () => {
    const d = frontTable();
    for (const id of ['plywood', 'mdf', 'no-such-wood']) {
      expect(pinJoint(d, 0, { ...SPEC, pegMaterial: id })).toBe(PEG_WOOD_NOT_SOLID);
    }
    expect(PEG_WOOD_NOT_SOLID).toBe('Pegs are split or ripped from solid wood: pick a solid wood or Same as the mortised part.');
  });

  it('pegsOf takes the pick; an unpicked joint keeps the mortised part\'s wood', () => {
    const base = frontTable();
    expect(pegsOf(flatDocument(pinFirst(base, SPEC))).map((p) => p.material)).toEqual(['pine']);
    expect(pegsOf(flatDocument(pinFirst(base, { ...SPEC, pegMaterial: 'walnut' }))).map((p) => p.material)).toEqual(['walnut']);
  });

  it('buildCutList\'s Pegs rows split by wood (one picked, one not)', () => {
    const one = pinFirst(frontTable(), { ...SPEC, pegMaterial: 'walnut' });
    const both = pinFirst(one, SPEC, 1);
    const rows = buildCutList(flatDocument(both)).pegs!.rows;
    expect(rows).toHaveLength(2);
    expect(rows.map((r) => r.material).sort()).toEqual(['pine', 'walnut']);
    expect(rows.map((r) => r.number)).toEqual([rows[0]!.number, rows[0]!.number + 1]);
  });

  it('a linked (Shape) mortise\'s pick reaches every user\'s pegs', () => {
    const d = pinFirst(bothTable(), { ...SPEC, pegMaterial: 'walnut' });
    const pegs = pegsOf(flatDocument(d));
    expect(pegs).toHaveLength(2);
    expect(pegs.every((p) => p.material === 'walnut')).toBe(true);
  });
});
