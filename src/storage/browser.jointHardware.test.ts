import { afterEach, describe, expect, it, vi } from 'vitest';
import { BrowserStorageAdapter } from './browser';

const KEY = 'sloyd.jointHardware.v1';

class MemoryStorage implements Storage {
  private map = new Map<string, string>();
  get length() { return this.map.size; }
  clear() { this.map.clear(); }
  key(i: number) { return [...this.map.keys()][i] ?? null; }
  getItem(k: string) { return this.map.get(k) ?? null; }
  removeItem(k: string) { this.map.delete(k); }
  setItem(k: string, v: string) { this.map.set(k, v); }
}

const cam = { id: 'c1', name: 'Cam lock', packSize: 4, pricePerPack: 2.5, cam: true as const };

describe('the remembered joint-hardware prices (fu 1032)', () => {
  it('reads absent as empty, not failed', async () => {
    expect(await new BrowserStorageAdapter(new MemoryStorage()).getJointHardware()).toEqual({ types: [], readFailed: false });
  });
  it.each([['unparseable', '{'], ['not an object', '[]'], ['layout 2', JSON.stringify({ layout: 2, types: [] })], ['no types', JSON.stringify({ layout: 1 })]])(
    '%s reads as FAILED and is left byte-identical', async (_, raw) => {
      const store = new MemoryStorage();
      store.setItem(KEY, raw);
      expect(await new BrowserStorageAdapter(store).getJointHardware()).toEqual({ types: [], readFailed: true });
      expect(store.getItem(KEY)).toBe(raw);
    });
  it('round-trips, storing exactly {layout, types}', async () => {
    const store = new MemoryStorage();
    const a = new BrowserStorageAdapter(store);
    expect(await a.setJointHardware([cam])).toBe(true);
    expect(store.getItem(KEY)).toBe(JSON.stringify({ layout: 1, types: [cam] }));
    expect(await a.getJointHardware()).toEqual({ types: [cam], readFailed: false });
  });
});

describe('watchSettings (fu 1033)', () => {
  afterEach(() => vi.restoreAllMocks());
  const fire = (store: Storage | null, key: string | null) =>
    window.dispatchEvent(new StorageEvent('storage', { key, storageArea: store }));
  it('reports each key, clear() as all five in order, nothing for another key, and unsubscribes', () => {
    const store = window.localStorage;
    const cb = vi.fn();
    const off = new BrowserStorageAdapter(store).watchSettings(cb);
    for (const k of ['sloyd.materials.v1', 'sloyd.hardware.v1', 'sloyd.shop.v1', 'sloyd.jointHardware.v1']) fire(store, k);
    expect(cb.mock.calls.map((c) => c[0])).toEqual(['materials', 'hardware', 'shop', 'joint']);
    cb.mockClear();
    fire(store, null);
    expect(cb.mock.calls.map((c) => c[0])).toEqual(['materials', 'hardware', 'shop', 'joint', 'bands']);
    cb.mockClear();
    fire(store, 'sloyd.project.x');
    fire(window.sessionStorage, 'sloyd.shop.v1');
    expect(cb).not.toHaveBeenCalled();
    off();
    fire(store, 'sloyd.shop.v1');
    expect(cb).not.toHaveBeenCalled();
  });
});
