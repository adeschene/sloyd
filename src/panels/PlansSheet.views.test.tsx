import { act, fireEvent, render, screen } from '@testing-library/react';
import { useStore } from '../store/store';
import { createDocument } from '../document/document';
import type { SavedViewCamera } from '../document/types';
import type { ViewCapture } from './captureViews';
import { PlansSheet } from './PlansSheet';

/** Views out (fu 541, spec C3): the Plans sheet's Saved views checkbox and section. */
const st = () => useStore.getState();
const cam: SavedViewCamera = { ortho: false, position: [10, 20, 30], target: [0, 0, 0] };
const box = () => screen.getByRole('checkbox', { name: 'Saved views' });
let urls: string[];
let revoked: string[];
beforeEach(() => {
  st().replaceDocument(createDocument('Test'));
  st().addBoard();
  urls = [];
  revoked = [];
  URL.createObjectURL = vi.fn(() => { const u = `blob:${urls.length}`; urls.push(u); return u; });
  URL.revokeObjectURL = vi.fn((u: string) => { revoked.push(u); });
});
const shots = (): ViewCapture[] => [{ id: 'a', name: 'Front', png: new Blob(['1']) }, { id: 'b', name: 'Back, sectioned', png: new Blob(['2']) }];

describe('PlansSheet saved views (fu 541)', () => {
  it('disabled with no saved views; off by default and nothing captured', () => {
    const capture = vi.fn(async () => shots());
    render(<PlansSheet onClose={() => {}} captureViews={capture} />);
    expect(box()).toBeDisabled();
    act(() => { st().saveView(cam); });
    expect(box()).toBeEnabled();
    expect(box()).not.toBeChecked();
    expect(capture).not.toHaveBeenCalled();
    expect(screen.queryByRole('heading', { name: 'Saved views' })).toBeNull();
  });

  it('checked: captures once and shows one figure per picture, captioned, after the exploded view', async () => {
    act(() => { st().saveView(cam); });
    const capture = vi.fn(async () => shots());
    render(<PlansSheet onClose={() => {}} captureViews={capture} />);
    await act(async () => { fireEvent.click(box()); });
    expect(capture).toHaveBeenCalledTimes(1);
    const imgs = screen.getAllByRole('img', { name: /Front|Back, sectioned/ });
    expect(imgs.map((i) => i.getAttribute('src'))).toEqual(['blob:0', 'blob:1']);
    expect(screen.getByText('Back, sectioned', { selector: 'figcaption' })).toBeInTheDocument();
    const headings = screen.getAllByRole('heading', { level: 3 }).map((h) => h.textContent);
    expect(headings.indexOf('Saved views')).toBe(headings.indexOf('Exploded view') + 1);
  });

  it('unchecking and unmounting revoke the URLs', async () => {
    act(() => { st().saveView(cam); });
    const { unmount } = render(<PlansSheet onClose={() => {}} captureViews={async () => shots()} />);
    await act(async () => { fireEvent.click(box()); });
    fireEvent.click(box());
    expect(revoked).toEqual(['blob:0', 'blob:1']);
    expect(screen.queryByRole('heading', { name: 'Saved views' })).toBeNull();
    await act(async () => { fireEvent.click(box()); });
    unmount();
    expect(revoked).toEqual(['blob:0', 'blob:1', 'blob:2', 'blob:3']);
  });

  it('unchecked before the pictures arrive: they are dropped, never shown, no URLs made', async () => {
    act(() => { st().saveView(cam); });
    let finish!: (v: ViewCapture[]) => void;
    render(<PlansSheet onClose={() => {}} captureViews={() => new Promise((r) => { finish = r; })} />);
    fireEvent.click(box());
    expect(screen.getByText('Taking the pictures…')).toBeInTheDocument();
    fireEvent.click(box());
    await act(async () => { finish(shots()); });
    expect(urls).toEqual([]);
    expect(screen.queryByRole('heading', { name: 'Saved views' })).toBeNull();
  });
});
