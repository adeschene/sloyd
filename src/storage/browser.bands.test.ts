import { afterEach, describe, expect, it, vi } from 'vitest';
import { BrowserStorageAdapter } from './browser';

const BANDS_KEY = 'sloyd.bandTypes.v1';

class MemoryStorage implements Storage {
  private map = new Map<string, string>();
  get length() { return this.map.size; }
  clear() { this.map.clear(); }
  key(i: number) { return [...this.map.keys()][i] ?? null; }
  getItem(k: string) { return this.map.get(k) ?? null; }
  removeItem(k: string) { this.map.delete(k); }
  setItem(k: string, v: string) { this.map.set(k, v); }
}

const tape = { id: 't1', name: 'Maple tape', kind: 'tape' as const, thickness: 0.02, lengthAllowance: 0.5, tapeWidth: 0.875, pricePerFoot: 0.4 };
const stored = (types: unknown[]) => JSON.stringify({ layout: 1, types });

describe('the band library (fu 399)', () => {
  it('reads absent as empty, not failed, and writes nothing', async () => {
    const store = new MemoryStorage();
    expect(await new BrowserStorageAdapter(store).getBandLibrary()).toEqual({ types: [], readFailed: false });
    expect(store.getItem(BANDS_KEY)).toBeNull();
  });
  it.each([['unparseable', '{'], ['not an object', '[]'], ['another layout', JSON.stringify({ layout: 2, types: [] })],
    ['layout 1 with no types', JSON.stringify({ layout: 1 })], ['types not an array', JSON.stringify({ layout: 1, types: {} })]])(
    '%s reads as empty and FAILED, and the stored value is left byte-identical', async (_, raw) => {
      const store = new MemoryStorage();
      store.setItem(BANDS_KEY, raw);
      expect(await new BrowserStorageAdapter(store).getBandLibrary()).toEqual({ types: [], readFailed: true });
      expect(store.getItem(BANDS_KEY)).toBe(raw);
    });
  it('a good read leaves the stored string byte-identical', async () => {
    const store = new MemoryStorage();
    const raw = stored([tape, { ...tape, kind: 'weird', id: 'x', name: 'Bad' }]);
    store.setItem(BANDS_KEY, raw);
    await new BrowserStorageAdapter(store).getBandLibrary();
    expect(store.getItem(BANDS_KEY)).toBe(raw);
  });
  it('round-trips', async () => {
    const a = new BrowserStorageAdapter(new MemoryStorage());
    expect(await a.setBandLibrary([tape])).toBe(true);
    expect(await a.getBandLibrary()).toEqual({ types: [tape], readFailed: false });
  });
  it('drops an invalid stored entry without failing the read', async () => {
    const store = new MemoryStorage();
    store.setItem(BANDS_KEY, stored([{ ...tape, tapeWidth: 0 }, tape]));
    expect(await new BrowserStorageAdapter(store).getBandLibrary()).toEqual({ types: [tape], readFailed: false });
  });
  it('reports a failed write', async () => {
    const store = new MemoryStorage();
    store.setItem = () => { throw new Error('quota'); };
    expect(await new BrowserStorageAdapter(store).setBandLibrary([tape])).toBe(false);
  });
});

describe('watchSettings reports the band library (fu 399)', () => {
  afterEach(() => vi.restoreAllMocks());
  const fire = (store: Storage | null, key: string | null) =>
    window.dispatchEvent(new StorageEvent('storage', { key, storageArea: store }));
  it('reports the bands key as bands, and clear() as all five', () => {
    const store = window.localStorage;
    const cb = vi.fn();
    const off = new BrowserStorageAdapter(store).watchSettings(cb);
    fire(store, BANDS_KEY);
    expect(cb.mock.calls.map((c) => c[0])).toEqual(['bands']);
    cb.mockClear();
    fire(store, null);
    expect(cb.mock.calls.map((c) => c[0])).toEqual(['materials', 'hardware', 'shop', 'joint', 'bands']);
    off();
  });
});
