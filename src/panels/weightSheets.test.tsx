import { act, render, screen, within } from '@testing-library/react';
import { useStore } from '../store/store';
import { createBoard, createDocument } from '../document/document';
import { CutList } from './CutList';
import { PlansSheet } from './PlansSheet';
import { defaultShop, type ShopSettings } from '../document/purchase';
import type { CustomMaterial, SloydDocument } from '../document/types';

// fu 271: finished-thickness pricing, as these tests were written (the default shop buys board-foot materials rough).
const unrough = (s: ShopSettings = defaultShop()): ShopSettings => ({ ...s, materials: Object.fromEntries(Object.entries(s.materials).map(([k, v]) => [k, v.mode === 'board-foot' ? { ...v, rough: false as const } : v])) });
const SHOP = unrough();

/** fu 524: the piece's weight on the Plans sheet, and each Buying entry's weight in the finished piece. */
const ash: CustomMaterial = { id: 'm-s-ash00001', label: 'Ash', color: '#c0a080', kind: 'solid' };
// 24 × 12 × 1 oak = 288 in³ at 44 lb/ft³ = 7.33 lb; the ash leg has no density.
const table = (o: { metric?: boolean; ash?: boolean } = {}): SloydDocument => ({
  ...createDocument('Table'),
  ...(o.metric ? { units: { display: 'metric-mm' as const, precision: 16 } } : {}),
  materials: o.ash ? [ash] : [],
  boards: [
    createBoard({ id: 't', name: 'Top', material: 'oak', length: 24, width: 12, thickness: 1 }),
    ...(o.ash ? [createBoard({ id: 'l', name: 'Leg', material: ash.id, length: 12, width: 2, thickness: 2, position: [0, -12, 0] })] : []),
  ],
});
const entryOf = (label: string) => within(screen.getByRole('region', { name: 'Buying' })).getByRole('heading', { name: label }).parentElement!;
const buyingNote = (label: string) => entryOf(label).querySelector('.cutlist-buying-weight')?.textContent ?? null;
/** fu 995: the entry's stock weight, or null when none is shown. */
const boughtNote = (label: string) => entryOf(label).querySelector('.cutlist-buying-bought')?.textContent ?? null;

describe('weight on the Plans sheet and in Buying (fu 524)', () => {
  it('imperial: Plans prints the cut list\'s own line; the entry says what its wood weighs in the piece', () => {
    act(() => useStore.getState().replaceDocument(table()));
    const plans = render(<PlansSheet onClose={() => {}} />);
    expect(plans.container.querySelector('.plans-weight')!.textContent).toBe('Weight: about 7.3 lb');
    plans.unmount();
    const cut = render(<CutList onClose={() => {}} shop={SHOP} />);
    expect(cut.container.querySelector('.cutlist-weight-total')!.textContent).toBe('Weight: about 7.3 lb');
    expect(buyingNote('Oak')).toBe('In the finished piece: about 7.3 lb.');
  });

  it('metric: in kg', () => {
    act(() => useStore.getState().replaceDocument(table({ metric: true })));
    const plans = render(<PlansSheet onClose={() => {}} />);
    expect(plans.container.querySelector('.plans-weight')!.textContent).toBe('Weight: about 3.3 kg');
    plans.unmount();
    render(<CutList onClose={() => {}} shop={SHOP} />);
    expect(buyingNote('Oak')).toBe('In the finished piece: about 3.3 kg.');
  });

  it('a material with no density: Plans says the total is partial and names it; its entry says not known', () => {
    act(() => useStore.getState().replaceDocument(table({ ash: true })));
    const plans = render(<PlansSheet onClose={() => {}} />);
    expect(plans.container.querySelector('.plans-weight')!.textContent).toBe('Weight: about 7.3 lb, not counting Ash (no density)');
    plans.unmount();
    render(<CutList onClose={() => {}} shop={SHOP} />);
    expect(buyingNote('Oak')).toBe('In the finished piece: about 7.3 lb.');
    expect(buyingNote('Ash')).toBe('In the finished piece: weight not known (no density).');
  });

  it('an empty sheet prints no weight', () => {
    act(() => useStore.getState().replaceDocument(createDocument('Empty')));
    const { container } = render(<PlansSheet onClose={() => {}} />);
    expect(container.querySelector('.plans-weight')).toBeNull();
  });

  // fu 995. The oak top buys 24 × 12 × 1 × 1.3 = 374.4 in³ at 44 lb/ft³ = 9.53 lb.
  it('As bought: what the lines buy, beside the finished piece', () => {
    act(() => useStore.getState().replaceDocument(table()));
    render(<CutList onClose={() => {}} shop={SHOP} />);
    expect(boughtNote('Oak')).toBe('As bought: about 9.5 lb.');
  });

  it('metric: As bought in kg', () => {
    act(() => useStore.getState().replaceDocument(table({ metric: true })));
    render(<CutList onClose={() => {}} shop={SHOP} />);
    expect(boughtNote('Oak')).toBe('As bought: about 4.3 kg.');
  });

  it('no density: no As bought note (the finished-piece note says not known)', () => {
    act(() => useStore.getState().replaceDocument(table({ ash: true })));
    render(<CutList onClose={() => {}} shop={SHOP} />);
    expect(boughtNote('Ash')).toBeNull();
    expect(buyingNote('Ash')).toBe('In the finished piece: weight not known (no density).');
  });

  it('a part Buying could not place: the note says it is not counted', () => {
    // One 4 × 8 sheet of 3/4" plywood for the small panel (3456 in³ at 36 lb/ft³ = 72 lb); the 100" panel fits no sheet.
    act(() => useStore.getState().replaceDocument({ ...createDocument('Ply'), boards: [
      createBoard({ id: 'a', name: 'Small', material: 'plywood', length: 20, width: 10, thickness: 0.75 }),
      createBoard({ id: 'b', name: 'Huge', material: 'plywood', length: 100, width: 50, thickness: 0.75, position: [0, 1, 0] })] }));
    render(<CutList onClose={() => {}} shop={SHOP} />);
    expect(boughtNote('Plywood')).toBe('As bought: about 72 lb, not counting 1 part not placed.');
  });

  it('nothing bought (the only panel fits no sheet): no As bought note', () => {
    act(() => useStore.getState().replaceDocument({ ...createDocument('Ply'), boards: [
      createBoard({ id: 'b', name: 'Huge', material: 'plywood', length: 100, width: 50, thickness: 0.75 })] }));
    render(<CutList onClose={() => {}} shop={SHOP} />);
    expect(boughtNote('Plywood')).toBeNull();
  });

  // fu 996: the total stock weight under the money total.
  const totalLine = () => document.querySelector('.cutlist-buying-weight-total')?.textContent ?? null;
  const ply = (o: { small?: boolean; huge?: boolean; oak?: boolean } = {}) => ({ ...createDocument('Ply'), boards: [
    ...(o.small ? [createBoard({ id: 'a', name: 'Small', material: 'plywood', length: 20, width: 10, thickness: 0.75 })] : []),
    ...(o.huge ? [createBoard({ id: 'b', name: 'Huge', material: 'plywood', length: 100, width: 50, thickness: 0.75, position: [0, 1, 0] as [number, number, number] })] : []),
    ...(o.oak ? [createBoard({ id: 't', name: 'Top', material: 'oak', length: 24, width: 12, thickness: 1, position: [0, 2, 0] as [number, number, number] })] : []),
  ] });

  it('two materials: the sum of the As bought weights (72 lb of plywood + 9.53 lb of oak)', () => {
    act(() => useStore.getState().replaceDocument(ply({ small: true, oak: true })));
    render(<CutList onClose={() => {}} shop={SHOP} />);
    expect(totalLine()).toBe('Stock to buy: about 82 lb');
  });

  it('metric: in kg', () => {
    act(() => useStore.getState().replaceDocument(table({ metric: true })));
    render(<CutList onClose={() => {}} shop={SHOP} />);
    expect(totalLine()).toBe('Stock to buy: about 4.3 kg');
  });

  it('a material with no density is named; a part not placed is counted; both together', () => {
    act(() => useStore.getState().replaceDocument(table({ ash: true })));
    const a = render(<CutList onClose={() => {}} shop={SHOP} />);
    expect(totalLine()).toBe('Stock to buy: about 9.5 lb, not counting Ash (no density)');
    a.unmount();
    act(() => useStore.getState().replaceDocument(ply({ small: true, huge: true })));
    const b = render(<CutList onClose={() => {}} shop={SHOP} />);
    expect(totalLine()).toBe('Stock to buy: about 72 lb, not counting 1 part not placed');
    b.unmount();
    const t = table({ ash: true });
    act(() => useStore.getState().replaceDocument({ ...t, boards: [...t.boards,
      createBoard({ id: 'h1', name: 'Huge', material: 'plywood', length: 100, width: 50, thickness: 0.75, position: [0, 5, 0] }),
      createBoard({ id: 'h2', name: 'Huge 2', material: 'plywood', length: 100, width: 50, thickness: 0.75, position: [0, 6, 0] })] }));
    render(<CutList onClose={() => {}} shop={SHOP} />);
    expect(totalLine()).toBe('Stock to buy: about 9.5 lb, not counting Ash (no density) and 2 parts not placed');
  });

  it('nothing weighed: not known, naming the material; nothing bought: no line', () => {
    act(() => useStore.getState().replaceDocument({ ...createDocument('A'), materials: [ash],
      boards: [createBoard({ id: 'l', name: 'Leg', material: ash.id, length: 12, width: 2, thickness: 2 })] }));
    const a = render(<CutList onClose={() => {}} shop={SHOP} />);
    expect(totalLine()).toBe('Stock to buy: weight not known (Ash has no density)');
    a.unmount();
    act(() => useStore.getState().replaceDocument(ply({ huge: true })));
    render(<CutList onClose={() => {}} shop={SHOP} />);
    expect(totalLine()).toBeNull();
  });
});

// Fu 522: the hardware term — the cut list's project line and Plans add it, read off the STORED doc (an assembly's hardware too);
// Buying's notes never change.
describe('hardware weight on the sheets (fu 522)', () => {
  // The oak top (7.33 lb) plus a twice-placed drawer whose assembly carries 2 slides at 2.5 lb: 7.33 + 10 = 17.3 → `17 lb`.
  const withDrawers = (slideWeight?: number): SloydDocument => ({
    ...table(),
    hardwareTypes: [{ id: 'sl', name: 'Drawer slides (pair)', packSize: 1, pricePerPack: null, ...(slideWeight !== undefined ? { weight: slideWeight } : {}) }],
    definitions: [{ id: 'd', boards: [], instances: [], hardware: [{ type: 'sl', count: 2 }] }],
    instances: [{ id: 'i1', name: 'Drawer', definition: 'd', position: [0, 0, 0], rotation: 0 }, { id: 'i2', name: 'Drawer 2', definition: 'd', position: [0, 5, 0], rotation: 0 }],
  });
  it('both lines add every placement of an assembly\'s hardware; Buying\'s note is the wood alone', () => {
    act(() => useStore.getState().replaceDocument(withDrawers(2.5)));
    const plans = render(<PlansSheet onClose={() => {}} />);
    expect(plans.container.querySelector('.plans-weight')!.textContent).toBe('Weight: about 17 lb');
    plans.unmount();
    const cut = render(<CutList onClose={() => {}} shop={SHOP} />);
    expect(cut.container.querySelector('.cutlist-weight-total')!.textContent).toBe('Weight: about 17 lb');
    expect(buyingNote('Oak')).toBe('In the finished piece: about 7.3 lb.');
  });
  it('a type with no weight is named on both', () => {
    act(() => useStore.getState().replaceDocument(withDrawers()));
    const plans = render(<PlansSheet onClose={() => {}} />);
    expect(plans.container.querySelector('.plans-weight')!.textContent).toBe('Weight: about 7.3 lb, not counting Drawer slides (pair) (no weight)');
    plans.unmount();
    const cut = render(<CutList onClose={() => {}} shop={SHOP} />);
    expect(cut.container.querySelector('.cutlist-weight-total')!.textContent).toBe('Weight: about 7.3 lb, not counting Drawer slides (pair) (no weight)');
  });
});
