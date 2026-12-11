import { describe, expect, it, afterEach, vi } from 'vitest';
import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { MaterialsDialog } from './MaterialsDialog';
import { defaultShop, type ShopSettings } from '../document/purchase';
import { initialRows, rowNotes, fromDraft, rowRefusal, useLibraryVersion, planSave, type SavePlan } from './materialsDraft';
import { initialBandRows, newBandRow, planBandTypes, bandFieldValid } from './bandTypesDraft';
import { initialHardwareRows, planHardwareTypes, hardwareFieldValid } from './hardwareTypesDraft';
import { BUILT_IN_BAND } from '../document/banding';
import { IMPERIAL, type Units } from '../units/length';
import type { BandType, CustomMaterial, HardwareType } from '../document/types';
import { useStore } from '../store/store';
import { createBoard, createDocument, migrateDocument } from '../document/document';
import { CutList } from './CutList';

/**
 * Code review R13, reader C: the Materials & prices dialog's round trips. The rule every field follows (inv 5; the sibling
 * modules' `keep`/`lengthOf`): an UNTOUCHED field keeps its stored value EXACTLY; only an edited one is re-parsed.
 *  - P5: by-the-piece stock sizes were re-parsed at 1/64" on every Save (a 19 × 140 × 2400 mm size became 0.75 × 5.515625 ×
 *    94.484375 after a Save that only added a hardware type).
 *  - "Use library version" kept the project copy's sheet as the keep source, so the library's metric sheet was rounded AND
 *    written back to the library (which has no undo); its "Differs" note never cleared.
 *  - A stored price in exponent form (1e-7, 1e+21: `String(v)`) or a size under 1/128" (shown `0"`) failed its own field's
 *    check and disabled Save for everything.
 *  - P8: band types keyed names on raw text but stored `cleanName`: `A>B` and `A›B` saved as two band types with one name.
 *  - P11: the cut list's group sections were keyed by label; two materials with one label (the loader keeps them) collided.
 */
type SaveOut = { shop: ShopSettings; plan: SavePlan };
const METRIC = { display: 'metric-mm', precision: 1 } as unknown as Units;
const fixed = { project: [], library: [], libraryReadFailed: false, locked: false, newFor: null };
const saveBtn = () => screen.getByRole('button', { name: 'Save' }) as HTMLButtonElement;
afterEach(cleanup);

describe('P5: stock sizes survive a Save that does not touch them', () => {
  const run = async (stock: { thickness: number; width: number; length: number }, units: Units) => {
    const shop = defaultShop();
    shop.materials.oak = { mode: 'piece', stock: [{ id: 'x', ...stock, price: 12.5 }] };
    const onSave = vi.fn(async (_: SaveOut) => null);
    render(<MaterialsDialog shop={shop} readFailed={false} {...fixed} units={units} onSave={onSave} onClose={() => {}} />);
    fireEvent.click(screen.getByRole('button', { name: '+ Add hardware type ▾' }));
    fireEvent.click(screen.getByRole('button', { name: 'Hinge' }));
    fireEvent.click(saveBtn());
    await waitFor(() => expect(onSave).toHaveBeenCalled());
    return (onSave.mock.calls[0]![0].shop.materials.oak as { stock: unknown[] }).stock[0];
  };
  it('metric 19 × 140 × 2400 mm, exactly', async () => {
    const st = { thickness: 19 / 25.4, width: 140 / 25.4, length: 2400 / 25.4 };
    expect(await run(st, METRIC)).toEqual({ id: 'x', ...st, price: 12.5 });
  });
  it('imperial 0.7 × 5.55 × 95.3, exactly', async () => {
    const st = { thickness: 0.7, width: 5.55, length: 95.3 };
    expect(await run(st, IMPERIAL)).toEqual({ id: 'x', ...st, price: 12.5 });
  });
  it('an EDITED size is parsed as typed', async () => {
    const shop = defaultShop();
    shop.materials.oak = { mode: 'piece', stock: [{ id: 'x', thickness: 0.7, width: 5.55, length: 95.3, price: null }] };
    const onSave = vi.fn(async (_: SaveOut) => null);
    render(<MaterialsDialog shop={shop} readFailed={false} {...fixed} onSave={onSave} onClose={() => {}} />);
    fireEvent.change(screen.getByRole('textbox', { name: 'Oak size 1: width' }), { target: { value: '5-1/2' } });
    fireEvent.click(saveBtn());
    await waitFor(() => expect(onSave).toHaveBeenCalled());
    expect((onSave.mock.calls[0]![0].shop.materials.oak as { stock: { width: number; thickness: number }[] }).stock[0]).toMatchObject({ width: 5.5, thickness: 0.7 });
  });
});

describe('Use library version keeps the library sheet exactly', () => {
  const lib: CustomMaterial = { id: 'm-v-aaaaaaaa', kind: 'sheet-veneered', label: 'Birch ply', color: '#aabbcc', sheet: { length: 2440 / 25.4, width: 1220 / 25.4 } };
  const proj: CustomMaterial = { ...lib, sheet: { length: 96, width: 48 } };
  it('the parsed row IS the library entry; the note clears; the library is not rewritten', () => {
    const rows = initialRows([proj], [lib], METRIC);
    expect(rowNotes(rows[0]!, rows, [lib]).differs).toBe(true);
    const r2 = useLibraryVersion(rows[0]!, [lib]);
    expect(fromDraft(r2)!.sheet).toEqual(lib.sheet);
    expect(rowNotes(r2, [r2], [lib]).differs).toBe(false);
    const plan = planSave({ rows: [r2], library: [lib], libraryWritable: true, assignIds: null, locked: false });
    expect(plan).toEqual({ project: [lib], library: null, assign: null });
  });
});

describe('stored legal values never lock the dialog', () => {
  it.each([1e-7, 1e21])('a stored board-foot price of %s: field valid, Save enabled, kept exactly', async (p) => {
    const shop = defaultShop();
    shop.materials.oak = { mode: 'board-foot', pricePerBoardFoot: p, wasteFactor: 1.3 };
    const onSave = vi.fn(async (_: SaveOut) => null);
    render(<MaterialsDialog shop={shop} readFailed={false} {...fixed} onSave={onSave} onClose={() => {}} />);
    expect(screen.getByRole('textbox', { name: 'Oak: price per board foot' }).getAttribute('aria-invalid')).not.toBe('true');
    expect(saveBtn().disabled).toBe(false);
    fireEvent.click(saveBtn());
    await waitFor(() => expect(onSave).toHaveBeenCalled());
    expect(onSave.mock.calls[0]![0].shop.materials.oak).toEqual({ mode: 'board-foot', pricePerBoardFoot: p, wasteFactor: 1.3 });
  });
  it.each([[true], [false]])('fu 271: an untouched Save keeps rough lumber exactly (stored false: %s)', async (stored) => {
    const shop = defaultShop();
    const entry = stored ? { mode: 'board-foot' as const, pricePerBoardFoot: 7, wasteFactor: 1.3, rough: false as const } : { mode: 'board-foot' as const, pricePerBoardFoot: 7, wasteFactor: 1.3 };
    shop.materials.oak = entry;
    const onSave = vi.fn(async (_: SaveOut) => null);
    render(<MaterialsDialog shop={shop} readFailed={false} {...fixed} onSave={onSave} onClose={() => {}} />);
    fireEvent.click(saveBtn());
    await waitFor(() => expect(onSave).toHaveBeenCalled());
    const out = onSave.mock.calls[0]![0].shop.materials.oak!;
    expect(out).toEqual(entry);
    expect('rough' in out).toBe(stored);
  });
  it('a stored band or hardware price of 1e-7 is valid and kept', () => {
    const band = { ...BUILT_IN_BAND, pricePerFoot: 1e-7 } as BandType;
    const br = initialBandRows([band]);
    expect(bandFieldValid(br[0]!, 'price')).toBe(true);
    expect(planBandTypes(br, [band], { parts: [], solids: new Set() })).toBeNull();
    const hw: HardwareType = { id: 'h1', name: 'Screw', packSize: 100, pricePerPack: 1e-7 };
    const hr = initialHardwareRows([hw]);
    expect(hardwareFieldValid(hr[0]!, 'pricePerPack')).toBe(true);
    expect(planHardwareTypes(hr, [hw], { usedBy: () => 0 })).toBeNull();
  });
  it('a stored sheet of 0.005" (shown 0") is not refused and is kept', () => {
    const m: CustomMaterial = { id: 'm-p-aaaaaaaa', kind: 'sheet-plain', label: 'Shim', color: '#aabbcc', sheet: { length: 0.005, width: 48 } };
    const rows = initialRows([m], []);
    expect(rowRefusal(rows[0]!, rows)).toBeNull();
    expect(fromDraft(rows[0]!)!.sheet).toEqual(m.sheet);
  });
  it('a stored stock size of 0.005" is valid and Save stays enabled', () => {
    const shop = defaultShop();
    shop.materials.oak = { mode: 'piece', stock: [{ id: 'x', thickness: 0.005, width: 3, length: 3, price: null }] };
    render(<MaterialsDialog shop={shop} readFailed={false} {...fixed} onSave={async () => null} onClose={() => {}} />);
    expect(screen.getByRole('textbox', { name: 'Oak size 1: thickness' }).getAttribute('aria-invalid')).not.toBe('true');
    expect(saveBtn().disabled).toBe(false);
  });
});

describe('P8: band type names are keyed as stored', () => {
  it('A>B and A›B refuse, as hardware does', () => {
    let rows = initialBandRows([BUILT_IN_BAND]);
    const a = newBandRow('tape', rows); rows = [...rows, { ...a, draft: { ...a.draft, name: 'A>B' } }];
    const b = newBandRow('tape', rows); rows = [...rows, { ...b, id: `${b.id}x`, draft: { ...b.draft, name: 'A›B' } }];
    const plan = planBandTypes(rows, [BUILT_IN_BAND], { parts: [], solids: new Set() });
    expect(plan).toHaveProperty('refused');
  });
});

describe('P11: cut list groups are keyed by material, not label', () => {
  it('two materials the loader keeps with one label render without a key collision', () => {
    const raw = JSON.parse(JSON.stringify({
      ...createDocument('T'),
      materials: [
        { id: 'm-s-aaaaaaaa', kind: 'solid', label: 'Walnut', color: '#553311' },
        { id: 'm-s-bbbbbbbb', kind: 'solid', label: 'Walnut', color: '#664422' },
      ],
      boards: [createBoard({ name: 'A', material: 'm-s-aaaaaaaa' }), createBoard({ name: 'B', material: 'm-s-bbbbbbbb' })],
    }));
    useStore.getState().replaceDocument(migrateDocument(raw));
    const spy = vi.spyOn(console, 'error').mockImplementation(() => {});
    render(<CutList onClose={() => {}} />);
    const keyWarnings = spy.mock.calls.filter((c) => String(c[0]).includes('same key'));
    spy.mockRestore();
    expect(keyWarnings).toEqual([]);
  });
});
