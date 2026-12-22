import { describe, expect, it } from 'vitest';
import { CURRENT_VERSION, createDocument, migrateDocument } from './document';
import type { Board } from './types';

/** Schema 44 (face-frame biscuits spec §3, §4): the `'H9'` and `'FF'` sizes. No step: absent means none, so a project with neither is unchanged but for `version`. */
describe('schema 44: BiscuitSize H9 and FF (face-frame biscuits spec §4)', () => {
  const base = { id: 'b1', name: 'Side', length: 20, width: 6, thickness: 0.75, position: [0, 0, 0], rotation: 0, posture: 'flat', grain: 'length', material: 'oak', cuts: [], angleCuts: [], holes: [] };
  const miter = (biscuit: unknown) => ({ id: 's1', end: 'min', stationFrom: 'min', station: 0.5, long: 1.4, insetFrom: 'min', inset: 0.25, short: 0.16, depth: 0.27, biscuit });
  const face = (biscuit: unknown) => ({ id: 'e', face: 'length', from: 'min', along: 'width', alongFrom: 'min', station: 1, long: 1.4, acrossFrom: 'min', inset: 0.296875, short: 0.16, depth: 0.27, biscuit });
  const at = (version: number, boardExtra: Record<string, unknown> = {}, extra: Record<string, unknown> = {}) =>
    migrateDocument({ ...createDocument('T'), version, ...extra, boards: [{ ...base, ...boardExtra }] });
  const board = (d: { boards: unknown[] }) => d.boards[0] as Board;

  it('this build writes 45', () => expect(CURRENT_VERSION).toBe(90));

  it('a v43 file with a "0" miter slot and a "20" face slot migrates to exactly the same boards', () => {
    const extra = { miterSlots: [miter('0')], biscuitSlots: [face('20')] };
    const a = at(43, extra), b = at(44, extra);
    expect(a.version).toBe(90);
    expect(a.boards).toEqual(b.boards);
    expect(JSON.stringify(a.boards)).toBe(JSON.stringify(b.boards));
    expect(board(a).miterSlots).toEqual([miter('0')]);
    expect(board(a).biscuitSlots).toEqual([face('20')]);
  });

  it.each(['FF', 'H9'])('%s miter slots, face slots and markers round-trip at 44', (z) => {
    const marker = { id: 'h1', name: `${z} biscuit`, packSize: 100, pricePerPack: null, biscuit: z };
    const d = at(44, { miterSlots: [miter(z)], biscuitSlots: [face(z)] }, { hardwareTypes: [marker] });
    expect(board(d).miterSlots).toEqual([miter(z)]);
    expect(board(d).biscuitSlots).toEqual([face(z)]);
    expect(JSON.stringify(board(d).miterSlots![0])).toBe(JSON.stringify(miter(z)));
    expect(d.hardwareTypes.map((t) => t.biscuit)).toEqual([z]);
  });

  it.each(['ff', 'h9', 'H 9', 'F', '', 'FF '])('the size %j still drops', (z) => {
    const m = at(44, { miterSlots: [miter(z), { ...miter('FF'), id: 'ok' }] });
    expect(board(m).miterSlots!.map((s) => s.id)).toEqual(['ok']);
    const f = at(44, { biscuitSlots: [face(z)] });
    expect(board(f)).not.toHaveProperty('biscuitSlots');
    const h = at(44, {}, { hardwareTypes: [{ id: 'h1', name: 'x', packSize: 100, pricePerPack: null, biscuit: z }] });
    expect(h.hardwareTypes[0]!.biscuit).toBeUndefined();
  });

  it('a project with no FF or H9 changes only in its version (G5)', () => {
    const extra = { miterSlots: [miter('10')], biscuitSlots: [face('20')] };
    const a = JSON.parse(JSON.stringify(at(43, extra)));
    const b = JSON.parse(JSON.stringify(at(44, extra)));
    expect(a).toEqual(b);
  });
});
