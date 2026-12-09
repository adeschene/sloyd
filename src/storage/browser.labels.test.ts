import { BrowserStorageAdapter } from './browser';

/** The key, spelled out: a test reads what is stored, never the module's own constant. */
const LABELS_KEY = 'sloyd.labels.v1';

class MemoryStorage implements Storage {
  private map = new Map<string, string>();
  full = false;
  broken = false;
  get length() { return this.map.size; }
  clear() { this.map.clear(); }
  key(i: number) { return [...this.map.keys()][i] ?? null; }
  getItem(k: string) { if (this.broken) throw new Error('SecurityError'); return this.map.get(k) ?? null; }
  removeItem(k: string) { this.map.delete(k); }
  setItem(k: string, v: string) {
    if (this.full) throw Object.assign(new Error('QuotaExceededError'), { name: 'QuotaExceededError' });
    this.map.set(k, v);
  }
}

describe('label stock storage (fu 529)', () => {
  it('reads null when nothing is stored, and writes nothing on a read', async () => {
    const store = new MemoryStorage();
    expect(await new BrowserStorageAdapter(store).getLabelStock()).toBeNull();
    expect(store.length).toBe(0);
  });

  it('round-trips the id under its own key', async () => {
    const store = new MemoryStorage();
    const a = new BrowserStorageAdapter(store);
    expect(await a.setLabelStock('avery-5163')).toBe(true);
    expect(JSON.parse(store.getItem(LABELS_KEY)!)).toEqual({ layout: 1, stock: 'avery-5163' });
    expect(await a.getLabelStock()).toBe('avery-5163');
  });

  it.each([
    ['not JSON', '{'],
    ['an array', '[]'],
    ['another layout', JSON.stringify({ layout: 2, stock: 'avery-5160' })],
    ['a non-string stock', JSON.stringify({ layout: 1, stock: 5160 })],
    ['an empty stock', JSON.stringify({ layout: 1, stock: '' })],
  ])('an unusable value (%s) reads as null, never throws', async (_n, raw) => {
    const store = new MemoryStorage();
    store.setItem(LABELS_KEY, raw);
    expect(await new BrowserStorageAdapter(store).getLabelStock()).toBeNull();
  });

  it('a full or unreadable store: the write says false, the read says null, neither throws', async () => {
    const store = new MemoryStorage();
    const a = new BrowserStorageAdapter(store);
    store.full = true;
    expect(await a.setLabelStock('l7160')).toBe(false);
    store.full = false;
    await a.setLabelStock('l7160');
    store.broken = true;
    expect(await a.getLabelStock()).toBeNull();
  });
});
