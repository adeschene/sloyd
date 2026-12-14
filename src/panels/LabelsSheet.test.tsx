import { act, fireEvent, render, screen } from '@testing-library/react';
import { useStore } from '../store/store';
import { createBoard, createDocument } from '../document/document';
import { LabelsSheet } from './LabelsSheet';
import { storage } from '../storage';
import { defaultShop, type ShopSettings, type StockBoard } from '../document/purchase';
/** The stored key (fu 529), spelled out: a panel test never imports storage/browser (seam.test.ts). */
const LABELS_KEY = 'sloyd.labels.v1';

/** Part labels spec §4: the Labels sheet. */
const four = () => ({
  ...createDocument('Bookcase'),
  boards: [
    ...[0, 1, 2].map((i) => createBoard({ id: `s${i}`, name: `Side ${i + 1}`, material: 'oak', length: 30, width: 11.25, thickness: 0.75 })),
    createBoard({ id: 't', name: 'Top', material: 'oak', length: 32, width: 12, thickness: 0.75 }),
  ],
});
const cells = (c: HTMLElement) => c.querySelectorAll('.labels-cell');
const count = () => screen.getByText(/labels? on \d+ sheets?/).textContent;

describe('LabelsSheet', () => {
  // jsdom's own storage (never a real profile): each test starts with no remembered stock (fu 529).
  beforeEach(() => { localStorage.clear(); act(() => useStore.getState().replaceDocument(four())); });

  it('draws one page of 5160 with four labels, numbered from the cut list', () => {
    const { container } = render(<LabelsSheet onClose={() => {}} />);
    expect(screen.getByRole('heading', { name: 'Labels — Bookcase' })).toBeInTheDocument();
    expect(count()).toBe('4 labels on 1 sheet');
    expect(container.querySelectorAll('.labels-page')).toHaveLength(1);
    expect(cells(container)).toHaveLength(30);
    const first = container.querySelector('.labels-cell:not(.labels-empty):not(.labels-skip)')!;
    expect(first.querySelector('.labels-num')!.textContent).toBe('1');
    expect(first.textContent).toContain('Top');
    expect(first.textContent).toContain('32" × 12" × 3/4"');
    expect(first.textContent).toContain('Oak · grain along length');
  });

  it('the grain is its own element, so a long material name can never truncate it away (final review)', () => {
    act(() => useStore.getState().replaceDocument({ ...four(), materials: [{ id: 'm-s-long0001', label: 'Quartersawn white oak, air-dried, select and better', color: '#c8a878', kind: 'solid' }],
      boards: [createBoard({ id: 'q', name: 'Rail', material: 'm-s-long0001', length: 20, width: 3, thickness: 0.75 })] }));
    const { container } = render(<LabelsSheet onClose={() => {}} />);
    const cell = container.querySelector('.labels-cell:not(.labels-empty):not(.labels-skip)')!;
    expect(cell.querySelector('.labels-grain')!.textContent).toBe('grain along length');
    expect(cell.querySelector('.labels-matname')!.textContent).toBe('Quartersawn white oak, air-dried, select and better');
  });

  it('another stock, and a start part-way down the sheet', () => {
    const { container } = render(<LabelsSheet onClose={() => {}} />);
    fireEvent.change(screen.getByRole('combobox', { name: 'Stock' }), { target: { value: 'avery-5163' } });
    expect(cells(container)).toHaveLength(10);
    const start = screen.getByRole('textbox', { name: 'Start at' });
    fireEvent.change(start, { target: { value: '9' } });
    fireEvent.blur(start);
    expect(count()).toBe('4 labels on 2 sheets');
    expect(container.querySelectorAll('.labels-skip')).toHaveLength(8);
  });

  it('refuses a start past the sheet, keeping the last good one', () => {
    const { container } = render(<LabelsSheet onClose={() => {}} />);
    const start = screen.getByRole('textbox', { name: 'Start at' });
    fireEvent.change(start, { target: { value: '31' } });
    fireEvent.blur(start);
    expect(screen.getByText('Enter a label number from 1 to 30')).toBeInTheDocument();
    expect(container.querySelectorAll('.labels-page')).toHaveLength(1);
    expect(container.querySelectorAll('.labels-skip')).toHaveLength(0);
  });

  it('a metric project starts on L7160', () => {
    act(() => useStore.getState().setUnitsDisplay('metric-mm'));
    render(<LabelsSheet onClose={() => {}} />);
    expect(screen.getByRole('combobox', { name: 'Stock' })).toHaveValue('l7160');
  });

  it('an empty project: 0 labels on 0 sheets, no page', () => {
    act(() => useStore.getState().replaceDocument(createDocument('Empty')));
    const { container } = render(<LabelsSheet onClose={() => {}} />);
    expect(count()).toBe('0 labels on 0 sheets');
    expect(container.querySelector('.labels-page')).toBeNull();
  });

  it('closes on Escape and on its ✕', () => {
    const onClose = vi.fn();
    render(<LabelsSheet onClose={onClose} />);
    fireEvent.keyDown(window, { key: 'Escape' });
    fireEvent.click(screen.getByRole('button', { name: 'Close labels' }));
    expect(onClose).toHaveBeenCalledTimes(2);
  });
});

describe('LabelsSheet remembers the chosen stock (fu 529)', () => {
  beforeEach(() => { localStorage.clear(); vi.restoreAllMocks(); act(() => useStore.getState().replaceDocument(four())); });
  const select = () => screen.getByRole('combobox', { name: 'Stock' }) as HTMLSelectElement;
  const settle = () => act(async () => { await Promise.resolve(); await Promise.resolve(); });

  it('opening writes nothing; choosing a stock writes it; the next opening adopts it', async () => {
    const first = render(<LabelsSheet onClose={() => {}} />);
    await settle();
    expect(select().value).toBe('avery-5160');
    expect(localStorage.getItem(LABELS_KEY)).toBeNull();
    fireEvent.change(select(), { target: { value: 'avery-5163' } });
    await settle();
    expect(JSON.parse(localStorage.getItem(LABELS_KEY)!)).toEqual({ layout: 1, stock: 'avery-5163' });
    first.unmount();
    render(<LabelsSheet onClose={() => {}} />);
    await settle();
    expect(select().value).toBe('avery-5163');
  });

  it('a remembered id this build does not know keeps the units\' default', async () => {
    localStorage.setItem(LABELS_KEY, JSON.stringify({ layout: 1, stock: 'avery-99999' }));
    render(<LabelsSheet onClose={() => {}} />);
    await settle();
    expect(select().value).toBe('avery-5160');
  });

  it('a choice made before the read resolves is kept: the late read never undoes it', async () => {
    let resolve!: (id: string | null) => void;
    vi.spyOn(storage, 'getLabelStock').mockReturnValue(new Promise((r) => { resolve = r; }));
    render(<LabelsSheet onClose={() => {}} />);
    fireEvent.change(select(), { target: { value: 'l7163' } });
    await act(async () => { resolve('avery-5163'); await Promise.resolve(); });
    expect(select().value).toBe('l7163');
  });

  it('adopting a smaller sheet starts it again when Start at is past its cells', async () => {
    let resolve!: (id: string | null) => void;
    vi.spyOn(storage, 'getLabelStock').mockReturnValue(new Promise((r) => { resolve = r; }));
    render(<LabelsSheet onClose={() => {}} />);
    const start = screen.getByRole('textbox', { name: 'Start at' }) as HTMLInputElement;
    fireEvent.change(start, { target: { value: '25' } });
    fireEvent.blur(start);
    expect(start.value).toBe('25');
    await act(async () => { resolve('avery-5163'); await Promise.resolve(); });
    expect(select().value).toBe('avery-5163');
    expect((screen.getByRole('textbox', { name: 'Start at' }) as HTMLInputElement).value).toBe('1');
  });

  describe('a typed stock (fu 528)', () => {
    const settleAll = () => act(async () => { for (let i = 0; i < 5; i += 1) await Promise.resolve(); });
    const typeIn = (name: string, text: string) => {
      const f = screen.getByRole('textbox', { name });
      fireEvent.focus(f);
      fireEvent.change(f, { target: { value: text } });
      fireEvent.blur(f);
    };

    it('Custom starts from the stock showing (5160) and is remembered, id and sizes', async () => {
      const { container } = render(<LabelsSheet onClose={() => {}} />);
      await settleAll();
      fireEvent.change(select(), { target: { value: 'custom' } });
      expect((screen.getByRole('textbox', { name: 'Columns' }) as HTMLInputElement).value).toBe('3');
      expect((screen.getByRole('textbox', { name: 'Label width' }) as HTMLInputElement).value).toBe('2-5/8"');
      expect(cells(container)).toHaveLength(30);
      expect(JSON.parse(localStorage.getItem(LABELS_KEY)!)).toMatchObject({ stock: 'custom', custom: { cols: 3, width: 2.625 } });
    });

    it('an edit that fits is drawn (2 columns: 20 cells, the type size by height); one that runs off the page is refused in its field', async () => {
      const { container } = render(<LabelsSheet onClose={() => {}} />);
      await settleAll();
      fireEvent.change(select(), { target: { value: 'custom' } });
      typeIn('Columns', '2');
      expect(cells(container)).toHaveLength(20);
      expect((cells(container)[0] as HTMLElement).style.fontSize).toBe('7pt');
      typeIn('Label width', '0');
      expect(screen.getByText('Must be at least 1/16"')).toBeInTheDocument();
      expect(JSON.parse(localStorage.getItem(LABELS_KEY)!).custom.width).toBe(2.625);
      fireEvent.focus(screen.getByRole('textbox', { name: 'Label width' }));
      fireEvent.keyDown(screen.getByRole('textbox', { name: 'Label width' }), { key: 'Escape' });
      typeIn('Columns', '4');
      expect(screen.getByText('The labels run 2-9/16" past the right edge of the page.')).toBeInTheDocument();
      expect(cells(container)).toHaveLength(20);
      expect(JSON.parse(localStorage.getItem(LABELS_KEY)!).custom).toEqual({ page: 'letter', cols: 2, rows: 10, width: 2.625, height: 1,
        top: 0.5, left: 0.1875, colPitch: 2.75, rowPitch: 1 });
      // The fields' own class is not the sheet's stock class (the sheet wears `labels-custom`): never the same element rule.
      expect(container.querySelector('.labels-sheet')!.classList.contains('labels-custom-fields')).toBe(false);
      expect(container.querySelector('fieldset')!.classList.contains('labels-custom')).toBe(false);
    });

    it('a remembered typed stock opens as Custom; one that no longer fits keeps the default', async () => {
      const g = { page: 'letter', cols: 2, rows: 5, width: 4, height: 2, top: 0.5, left: 0.15625, colPitch: 4.1875, rowPitch: 2 };
      localStorage.setItem(LABELS_KEY, JSON.stringify({ layout: 1, stock: 'custom', custom: g }));
      const first = render(<LabelsSheet onClose={() => {}} />);
      await settleAll();
      expect(select().value).toBe('custom');
      expect(cells(first.container)).toHaveLength(10);
      first.unmount();
      localStorage.setItem(LABELS_KEY, JSON.stringify({ layout: 1, stock: 'custom', custom: { ...g, cols: 3 } }));
      render(<LabelsSheet onClose={() => {}} />);
      await settleAll();
      expect(select().value).toBe('avery-5160');
    });

    it('the page: A4 refused for a grid wider than A4, with the sentence', async () => {
      render(<LabelsSheet onClose={() => {}} />);
      await settleAll();
      fireEvent.change(select(), { target: { value: 'custom' } });
      fireEvent.change(screen.getByRole('combobox', { name: 'Page' }), { target: { value: 'a4' } });
      expect(screen.getByRole('status')).toHaveTextContent('The labels run 1/16" past the right edge of the page.');
      expect((screen.getByRole('combobox', { name: 'Page' }) as HTMLSelectElement).value).toBe('letter');
    });
  });

  describe('hardware labels and the finished line (fu 531)', () => {
    const withHw = () => ({ ...four(), hardwareTypes: [{ id: 'hw-s', name: 'Shelf pin', packSize: 20, pricePerPack: null }],
      boards: four().boards.map((b) => (b.id === 't' ? { ...b, hardware: [{ type: 'hw-s', count: 4 }] } : b)) });

    it('no hardware: no toggle', () => {
      render(<LabelsSheet onClose={() => {}} />);
      expect(screen.queryByRole('checkbox', { name: 'Hardware labels' })).toBeNull();
    });

    it('off by default; ticked, one label per type after the parts, counted', () => {
      act(() => useStore.getState().replaceDocument(withHw()));
      const { container } = render(<LabelsSheet onClose={() => {}} />);
      expect(count()).toBe('4 labels on 1 sheet');
      fireEvent.click(screen.getByRole('checkbox', { name: 'Hardware labels' }));
      expect(count()).toBe('5 labels on 1 sheet');
      const filled = [...cells(container)].filter((c) => c.textContent !== '');
      expect(filled[4]!.textContent).toBe('Shelf pin4 in allTop: 4Bookcase');
      expect(filled[4]!.querySelector('.labels-num')).toBeNull();
    });

    it('a banded part prints Finished under its cut size', () => {
      act(() => useStore.getState().replaceDocument({ ...four(),
        bandTypes: [{ id: 'm', name: 'Maple edging', kind: 'solid', thickness: 0.25, lengthAllowance: 0.5, material: 'maple', widthAllowance: 0.0625 }],
        boards: four().boards.map((b) => (b.id === 't' ? { ...b, bands: [{ side: { across: 'width', from: 'max' }, type: 'm' }] } : b)) }));
      const { container } = render(<LabelsSheet onClose={() => {}} />);
      const top = [...cells(container)].find((c) => c.querySelector('.labels-name')?.textContent === 'Top')!;
      expect(top.querySelector('.labels-finished')!.textContent).toBe('Finished 32" × 12"');
      expect([...cells(container)].filter((c) => c.querySelector('.labels-finished'))).toHaveLength(1);
    });
  });
});


describe('LabelsSheet prints a sticker per glue-up piece (fu 563)', () => {
  beforeEach(() => { localStorage.clear(); });
  const names = (c: HTMLElement) => [...c.querySelectorAll('.labels-cell:not(.labels-empty):not(.labels-skip) .labels-name')].map((e) => e.textContent);
  const pine = (id: string, name: string, length: number, width: number) =>
    createBoard({ id, name, material: 'pine', length, width, thickness: 0.75 });
  it('the sheet prints piece stickers after their part, and counts them', () => {
    // Default pine: a 22"-wide Top is glued from 2 strips (the widest 3/4" is 11-1/4").
    act(() => useStore.getState().replaceDocument({ ...createDocument('Bench'), boards: [pine('t', 'Top', 40, 22)] }));
    const { container } = render(<LabelsSheet onClose={() => {}} />);
    expect(count()).toBe('3 labels on 1 sheet');
    expect(names(container)).toEqual(['Top', 'Top strip 1 of 2', 'Top strip 2 of 2']);
  });
  it('the sheet follows the shop prop (fu 558: price can decide a glue-up)', () => {
    // fu 558's Shelf 3/4 × 10 × 36: S 3/4 × 7-1/4 $20 vs B 1 × 11-1/4 $30 → glued (2 strips); swapped prices → the board.
    const size = (id: string, t: number, w: number, price: number): StockBoard => ({ id, thickness: t, width: w, length: 96, price });
    const shop = (s: number, b: number): ShopSettings => {
      const d = defaultShop();
      return { ...d, materials: { ...d.materials, pine: { mode: 'piece', stock: [size('S', 0.75, 7.25, s), size('B', 1, 11.25, b)] } } };
    };
    act(() => useStore.getState().replaceDocument({ ...createDocument('Bench'), boards: [pine('s', 'Shelf', 36, 10)] }));
    const { container, rerender } = render(<LabelsSheet onClose={() => {}} shop={shop(20, 30)} />);
    expect(names(container)).toEqual(['Shelf', 'Shelf strip 1 of 2', 'Shelf strip 2 of 2']);
    rerender(<LabelsSheet onClose={() => {}} shop={shop(30, 20)} />);
    expect(names(container)).toEqual(['Shelf']);
  });
});
