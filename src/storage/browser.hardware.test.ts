import { describe, expect, it } from 'vitest';
import { BrowserStorageAdapter } from './browser';

const HARDWARE_KEY = 'sloyd.hardware.v1';

class MemoryStorage implements Storage {
  private map = new Map<string, string>();
  get length() { return this.map.size; }
  clear() { this.map.clear(); }
  key(i: number) { return [...this.map.keys()][i] ?? null; }
  getItem(k: string) { return this.map.get(k) ?? null; }
  removeItem(k: string) { this.map.delete(k); }
  setItem(k: string, v: string) { this.map.set(k, v); }
}

const hinge = { id: 'h1', name: 'Hinge', packSize: 2, pricePerPack: 4.5, weight: 0.1 };
const stored = (types: unknown[]) => JSON.stringify({ layout: 1, types });
const read = async (types: unknown[]) => {
  const store = new MemoryStorage();
  store.setItem(HARDWARE_KEY, stored(types));
  return new BrowserStorageAdapter(store).getHardwareLibrary();
};

describe('the hardware library (fu 405)', () => {
  it('reads absent as empty, not failed, and writes nothing', async () => {
    const store = new MemoryStorage();
    expect(await new BrowserStorageAdapter(store).getHardwareLibrary()).toEqual({ types: [], readFailed: false });
    expect(store.getItem(HARDWARE_KEY)).toBeNull();
  });
  it('round-trips', async () => {
    const a = new BrowserStorageAdapter(new MemoryStorage());
    expect(await a.setHardwareLibrary([hinge])).toBe(true);
    expect(await a.getHardwareLibrary()).toEqual({ types: [hinge], readFailed: false });
  });
  it.each([['unparseable', '{'], ['another layout', JSON.stringify({ layout: 2, types: [] })], ['not an object', '[]'],
    ['types not an array', JSON.stringify({ layout: 1, types: {} })], ['layout 1 with no types', JSON.stringify({ layout: 1 })]])(
    '%s reads as empty and FAILED, and the stored value is left byte-identical', async (_, raw) => {
      const store = new MemoryStorage();
      store.setItem(HARDWARE_KEY, raw);
      expect(await new BrowserStorageAdapter(store).getHardwareLibrary()).toEqual({ types: [], readFailed: true });
      expect(store.getItem(HARDWARE_KEY)).toBe(raw);
    });
  it('a good read leaves the stored string byte-identical', async () => {
    const store = new MemoryStorage();
    const raw = stored([hinge, { ...hinge, id: 'h2', name: 'Hinge' }]);
    store.setItem(HARDWARE_KEY, raw);
    await new BrowserStorageAdapter(store).getHardwareLibrary();
    expect(store.getItem(HARDWARE_KEY)).toBe(raw);
  });
  it.each([['biscuit', { biscuit: '20' }], ['domino', { domino: '5x30' }], ['dowel', { dowel: 0.375 }], ['cam', { cam: true }]])(
    'drops an entry carrying a %s marker', async (_, m) => {
      expect(await read([{ ...hinge, id: 'x', name: 'Marked', ...m }, hinge])).toEqual({ types: [hinge], readFailed: false });
    });
  it('drops an invalid entry (packSize 0) without failing the read', async () => {
    expect(await read([{ ...hinge, packSize: 0 }, hinge])).toEqual({ types: [hinge], readFailed: false });
  });
  it('dedupes names as a document does: the first keeps its name, the later is renamed, never two alike', async () => {
    expect((await read([hinge, { ...hinge, id: 'h2' }])).types).toEqual([hinge, { ...hinge, id: 'h2', name: 'Hinge (1)' }]);
  });
  it('reports a failed write', async () => {
    const store = new MemoryStorage();
    store.setItem = () => { throw new Error('quota'); };
    expect(await new BrowserStorageAdapter(store).setHardwareLibrary([hinge])).toBe(false);
  });
});
